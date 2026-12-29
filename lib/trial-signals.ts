import { prisma } from "@/lib/prisma";
import type { TrialsMetrics, Variant } from "./trial-reels";

const day = 86400000;
const normalize = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

// Vocabulario cerrado. Nunca pasar texto de una conversación al generador.
const topics: Record<string, RegExp> = {
  hombro: /\b(?:hombros?|manguito rotador|supraespinoso)\b/,
  lumbar: /\b(?:lumbares?|lumbar|lumbalgia|espalda baja|zona baja de la espalda)\b/,
  rodilla: /\brodillas?\b/,
  tobillo: /\btobillos?\b/,
  miedo: /\b(?:miedos?|temor|teme|inseguridad)\b/,
  precio: /\b(?:precios?|coste|presupuesto|caro|cuanto cuesta)\b/,
  tiempo: /\b(?:tiempo|horarios?|disponibilidad)\b/,
  confianza: /\b(?:confianza|desconfianza|desconfia)\b/,
  online: /\b(?:online|on line|a distancia|remoto)\b/,
  recaida: /\b(?:recaidas?|recaer|recaido|volver a lesionarse|lesionarse de nuevo)\b/,
  adaptar: /\b(?:adaptar\w*|adaptaciones?|adaptacion|adaptado|escalar|modificar)\b/,
  dominadas: /\b(?:dominadas?|pull ups?|kipping)\b/,
  snatch: /\b(?:snatch(?:es)?|arrancadas?)\b/,
  "peso muerto": /\b(?:pesos? muertos?|dead ?lifts?)\b/,
  remo: /\b(?:remo|rowing|ergometro)\b/,
  handstand: /\b(?:handstands?|pino|hspu)\b/,
  swing: /\b(?:swings?|kettlebells?|pesa rusa)\b/,
  cajon: /\b(?:cajon|box jumps?)\b/,
  butterfly: /\bbutterfly\b/,
  "toes to bar": /\b(?:toes to bar|t2b|pies a barra)\b/,
  "wall ball": /\bwall ?balls?\b/,
  clean: /\b(?:cleans?|cargadas?)\b/,
  zancadas: /\b(?:zancadas?|lunges?)\b/,
  "push press": /\b(?:push press|press overhead)\b/,
  burpees: /\bburpees?\b/,
  fondos: /\b(?:fondos|ring dips?)\b/,
  sentadilla: /\b(?:sentadillas?|squats?)\b/,
  comba: /\b(?:comba|double unders?)\b/,
  thruster: /\bthrusters?\b/,
};

export async function trialSignals(): Promise<Record<string, number>> {
  const now = Date.now();
  const recent = { gte: new Date(now - 30 * day), lte: new Date(now) };
  const rows = await prisma.skalexConversation.findMany({
    where: {
      aiAnalysis: { not: null },
      OR: [{ aiUpdatedAt: recent }, { aiUpdatedAt: null, lastMessageAt: recent }],
    },
    select: { aiAnalysis: true },
  });
  const counts = new Map<string, number>();
  for (const { aiAnalysis } of rows) {
    if (!aiAnalysis) continue;
    const words = normalize(aiAnalysis.replace(/https?:\/\/\S+|\S*@\S+/gi, " "));
    for (const [topic, pattern] of Object.entries(topics)) {
      if (pattern.test(words)) counts.set(topic, (counts.get(topic) ?? 0) + 1);
    }
  }
  return Object.fromEntries([...counts].filter(([, n]) => n >= 3));
}

type Contact = {
  igUserId: string | null;
  leadId: string | null;
  externalCreatedAt: Date;
  lastMessageAt: Date;
  labels: { name: string; addedAt: Date }[];
};
type Evidence = { id: string; qualified: boolean; leadId: string | null; origin: number; end: number };
type Count = { dms: number; qualified: number; booked: number; calls: number; sales: number };

// Si dos conversaciones comparten identificador, estudia todos sus orígenes
// juntos. Ninguna unión por nombre, texto libre, teléfono o alias de Instagram.
function people(rows: Contact[]) {
  const groups = new Map<string, Set<Contact>>();
  for (const row of rows) {
    const keys = [row.igUserId && "ig:" + row.igUserId, row.leadId && "crm:" + row.leadId].filter(
      (x): x is string => !!x,
    );
    const group = new Set<Contact>([row]);
    for (const key of keys) for (const other of groups.get(key) ?? []) group.add(other);
    for (const item of group) {
      if (item.igUserId) groups.set("ig:" + item.igUserId, group);
      if (item.leadId) groups.set("crm:" + item.leadId, group);
    }
  }
  return new Set(groups.values());
}

const qualifiedLabel = new Set(["consulta cualificada", "interesado", "agendó llamada", "agendo llamada"]);
function evidence(
  group: Set<Contact>,
  lookup: Map<string, string | null>,
  dates: Map<string, number>,
): Evidence | undefined {
  const targets = new Set<string>();
  const igs = new Set<string>(),
    leads = new Set<string>();
  let origin = Infinity,
    linkedAt = Infinity,
    qualified = false;
  for (const row of group) {
    if (row.igUserId) igs.add(row.igUserId);
    if (row.leadId) leads.add(row.leadId);
    if (igs.size > 1 || leads.size > 1) return;
    for (const label of row.labels) {
      const match = /^TRIAL:(.*)$/i.exec(label.name.trim());
      if (!match) continue;
      const id = lookup.get(match[1].toUpperCase());
      if (!id) return;
      targets.add(id);
      if (targets.size > 1) return;
      const start = dates.get(id)!;
      const end = start + 7 * day;
      const at = label.addedAt.getTime();
      const first = row.externalCreatedAt.getTime(),
        last = row.lastMessageAt.getTime();
      // Skalex no ofrece la dirección de cada mensaje. Exigir tanto la etiqueta
      // explícita como actividad comprobable de esa conversación dentro del corte.
      if (
        !(
          at >= start &&
          at <= end &&
          first <= at &&
          last >= first &&
          (first >= start || (last >= start && last <= end))
        )
      )
        continue;
      origin = Math.min(origin, at);
      if (row.leadId) linkedAt = Math.min(linkedAt, at);
      if (
        row.labels.some(
          (l) =>
            l.addedAt.getTime() > at &&
            l.addedAt.getTime() <= end &&
            qualifiedLabel.has(l.name.trim().toLowerCase()),
        )
      )
        qualified = true;
    }
  }
  if (!Number.isFinite(origin)) return;
  const [id] = targets;
  const leadId = Number.isFinite(linkedAt) ? [...leads][0] : null;
  return { id, qualified, leadId, origin: leadId ? linkedAt : origin, end: dates.get(id)! + 21 * day };
}

async function crmCounts(events: Evidence[], counts: Map<string, Count>, now: number) {
  const linked = new Map<string, Evidence>();
  for (const item of events) if (item.leadId && item.end <= now) linked.set(item.leadId, item);
  if (!linked.size) return;
  const leads = await prisma.lead.findMany({
    where: { id: { in: [...linked.keys()] } },
    select: {
      id: true,
      bookedAt: true,
      createdAt: true,
      callScheduledAt: true,
      status: true,
      decidedAt: true,
      sales: {
        where: { status: "paid", isReservation: false, refundedAt: null, paidAt: { not: null } },
        select: { createdAt: true, paidAt: true },
      },
    },
  });
  for (const lead of leads) {
    const item = linked.get(lead.id);
    if (!item) continue;
    const { id, origin, end } = item;
    const n = counts.get(id)!;
    // En agenda manual no existe bookedAt. La ficha CRM se crea al reservar.
    const booking = (lead.bookedAt ?? lead.createdAt).getTime();
    const call = lead.callScheduledAt.getTime();
    // Un alta manual de pago puede tener la misma hora de llamada y de creación.
    if (origin < booking && booking <= end && call > booking) {
      n.booked++;
      if (
        (lead.status === "won" || lead.status === "lost") &&
        call <= end &&
        (!lead.decidedAt || (lead.decidedAt.getTime() >= call && lead.decidedAt.getTime() <= now))
      )
        n.calls++;
    }
    // Un pago de programa por persona. Se excluyen depósitos y devoluciones.
    if (
      lead.sales.some(
        (s) =>
          s.paidAt && s.createdAt.getTime() > origin && s.paidAt >= s.createdAt && s.paidAt.getTime() <= end,
      )
    )
      n.sales++;
  }
}

// Devuelve el número de fichas modificadas, sin exponer conversaciones ni IDs.
export async function attributeTrials(): Promise<number> {
  const now = Date.now();
  const trials = await prisma.trialReel.findMany({
    where: { status: "Publicado", published: { lte: new Date(now - 7 * day) } },
    select: {
      id: true,
      code: true,
      mediaId: true,
      published: true,
      version: true,
      payload: true,
      captures: true,
    },
  });
  if (!trials.length) return 0;
  const dates = new Map<string, number>(),
    lookup = new Map<string, string | null>();
  for (const row of trials) {
    if (!row.published) continue;
    dates.set(row.id, row.published.getTime());
    for (const raw of [row.code, row.mediaId]) {
      if (!raw) continue;
      const key = raw.toUpperCase();
      lookup.set(key, lookup.has(key) && lookup.get(key) !== row.id ? null : row.id);
    }
  }
  const conversations = await prisma.skalexConversation.findMany({
    where: {
      platform: { in: ["instagram", "Instagram", "INSTAGRAM"] },
      labels: { some: { OR: [{ name: { startsWith: "TRIAL:" } }, { name: { startsWith: "trial:" } }] } },
    },
    select: {
      igUserId: true,
      leadId: true,
      externalCreatedAt: true,
      lastMessageAt: true,
      labels: { select: { name: true, addedAt: true } },
    },
  });
  const counts = new Map<string, Count>();
  const events: Evidence[] = [];
  for (const group of people(conversations)) {
    const item = evidence(group, lookup, dates);
    if (!item) continue;
    events.push(item);
    const n = counts.get(item.id) ?? { dms: 0, qualified: 0, booked: 0, calls: 0, sales: 0 };
    n.dms++;
    if (item.qualified) n.qualified++;
    counts.set(item.id, n);
  }
  await crmCounts(events, counts, now);

  let updated = 0;
  for (const row of trials) {
    const n = counts.get(row.id);
    if (!n || !row.published) continue;
    let v: Variant, captures: Record<string, string>;
    try {
      v = JSON.parse(row.payload);
      captures = JSON.parse(row.captures);
    } catch {
      continue;
    }
    if (
      !v?.m ||
      typeof v.m !== "object" ||
      Array.isArray(v.m) ||
      v.status !== "Publicado" ||
      Date.parse(v.published) !== row.published.getTime() ||
      !captures ||
      typeof captures !== "object" ||
      Array.isArray(captures)
    )
      continue;
    const m: TrialsMetrics = v.m;
    let changed = false;
    for (const k of ["dms", "qualified", "booked", "calls", "sales"] as const) {
      // Un cero o N/D explícito es una lectura. Nunca reemplazarla ni inventar ceros.
      if (!n[k] || m[k] !== undefined) continue;
      if (k === "dms" && n[k] < (m.qualified ?? 0)) continue;
      if (k === "qualified" && m.dms != null && n[k] > m.dms) continue;
      if (k === "booked" && n[k] < (m.calls ?? 0)) continue;
      if (k === "calls" && m.booked != null && n[k] > m.booked) continue;
      m[k] = n[k];
      captures[k] = new Date(now).toISOString();
      changed = true;
    }
    if (!changed) continue;
    const result = await prisma.trialReel.updateMany({
      where: { id: row.id, status: "Publicado", version: row.version },
      data: { payload: JSON.stringify(v), captures: JSON.stringify(captures), version: { increment: 1 } },
    });
    updated += result.count;
  }
  return updated;
}
