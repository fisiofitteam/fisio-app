import { createHash } from "node:crypto";
import { z } from "zod";
import type { SocialSetter, SocialReply } from "@prisma/client";
import { prisma as db } from "./prisma";
import { encrypt, decrypt } from "./encryption";
import { BufferError, type Channel, type Network } from "./buffer-transport";
import { comments, registrationAvailable } from "./buffer-comments";
import { classify, compose } from "./setter-claude";
import { youtubeNew, youtubeReply, type YComment } from "./setter-youtube";
import { youtubeAccess, youtubeRevoke, YouTubeRevoked } from "./setter-oauth";

const minute = 60000,
  day = 1440 * minute;
const networks = ["tiktok", "youtube"] as const;
const rev = z.number().int().nonnegative();
const oauthId = z.string().regex(/^\d{6,22}-[\w-]{8,160}\.apps\.googleusercontent\.com$/);
const clientInput = z.object({
  client_id: oauthId,
  client_secret: z.string().regex(/^[A-Za-z0-9_-]{16,256}$/),
  redirect_uris: z.array(z.string().max(512)).max(8),
});
const command = z.discriminatedUnion("op", [
  z.object({ op: z.literal("setter") }).strict(),
  z
    .object({
      op: z.literal("toggleSetter"),
      network: z.enum(networks),
      channel: z.string().max(128),
      enabled: z.boolean(),
      revision: rev,
    })
    .strict(),
  z
    .object({
      op: z.literal("youtubeClient"),
      channel: z.string().min(1).max(128),
      revision: rev,
      web: clientInput,
    })
    .strict(),
  z.object({ op: z.literal("disconnectYoutube"), revision: rev }).strict(),
]);
const conflict = () =>
  new BufferError("El canal o los permisos han cambiado. Actualiza el estado antes de continuar.");
async function active(owner: string) {
  return !!(await db.professional.findFirst({
    where: { id: owner, active: true, deletedAt: null, role: "ceo" },
    select: { id: true },
  }));
}
async function connection(owner: string) {
  const row = await db.bufferConnection.findUnique({ where: { owner } });
  if (!row?.secret) return null;
  const data: { channels: Channel[]; selected: Record<Network, string> } = JSON.parse(row.channels);
  return {
    secret: row.secret,
    get: (n: Network) =>
      data.channels.find((c) => c.id === data.selected[n] && c.service === n && !c.blocked),
  };
}
function linked(n: Network, c: Channel | undefined, s: SocialSetter | undefined | null) {
  return !!(
    c &&
    (n === "tiktok" || (s?.channel === c.id && s.clientSecret && s.youtubeId && s.refreshSecret))
  );
}
const keyOf = (owner: string, network: string) => ({ owner_network: { owner, network } });
async function snapshot(owner: string) {
  const [conn, rows, history] = await Promise.all([
    connection(owner),
    db.socialSetter.findMany({ where: { owner } }),
    db.socialReply.findMany({
      where: { owner },
      orderBy: { createdAt: "desc" },
      take: 80,
      select: {
        id: true,
        network: true,
        kind: true,
        phase: true,
        source: true,
        answer: true,
        link: true,
        createdAt: true,
      },
    }),
  ]);
  const accounts = networks.map((network) => {
    const c = conn?.get(network),
      s = rows.find((x) => x.network === network);
    return {
      network,
      channel: c?.id || "",
      name: c?.name || "",
      connected: linked(network, c, s),
      enabled: !!s?.enabled,
      revision: s?.revision || 0,
      lastCheck: s?.lastCheck || null,
      since: s?.since || null,
      issue: s?.issue || null,
    };
  });
  const config = rows.find((x) => x.network === "youtube")?.clientSecret;
  let projectNumber: string | null = null;
  if (config)
    try {
      projectNumber = oauthId.parse(JSON.parse(decrypt(config)).client_id).split("-")[0];
    } catch {}
  return { accounts, history, projectNumber };
}
async function unlink(s: SocialSetter, revoked = false) {
  if (s.network !== "youtube" || !s.clientSecret || !s.refreshSecret) throw conflict();
  const where = { owner: s.owner, network: s.network, revision: s.revision };
  if (!revoked) {
    if (
      !(
        await db.socialSetter.updateMany({
          where,
          data: { enabled: false, nextCheck: null, revision: { increment: 1 } },
        })
      ).count
    )
      throw conflict();
    where.revision++;
    try {
      await youtubeRevoke(s.refreshSecret);
    } catch {
      throw new BufferError(
        "YouTube está en pausa. Google no ha confirmado la revocación. Vuelve a desvincular el canal.",
      );
    }
  }
  await db.$transaction(async (tx) => {
    if (
      !(
        await tx.socialSetter.updateMany({
          where,
          data: {
            enabled: false,
            refreshSecret: null,
            youtubeId: null,
            nextCheck: null,
            lastCheck: null,
            issue: revoked ? "Google ha retirado el acceso. Vuelve a conectar YouTube." : null,
            revision: { increment: 1 },
          },
        })
      ).count
    )
      throw conflict();
    await tx.socialReply.deleteMany({ where: { owner: s.owner, network: s.network } });
  });
}
export async function handleSetter(owner: string, body: unknown) {
  const parsed = command.safeParse(body);
  if (!parsed.success || !(await active(owner))) throw conflict();
  const op = parsed.data;
  if (op.op === "setter") return snapshot(owner);
  const network = op.op === "disconnectYoutube" || op.op === "youtubeClient" ? "youtube" : op.network;
  const s = await db.socialSetter.findUnique({ where: keyOf(owner, network) });
  if ((s?.revision || 0) !== op.revision) throw conflict();
  const where = { owner, network, revision: op.revision };
  if (op.op === "youtubeClient") {
    const c = (await connection(owner))?.get("youtube");
    if (s?.enabled || s?.refreshSecret || !c || c.id !== op.channel) throw conflict();
    const { client_id, client_secret, redirect_uris } = op.web;
    if (
      !process.env.GOOGLE_REDIRECT_URI ||
      !redirect_uris.includes(process.env.GOOGLE_REDIRECT_URI) ||
      client_id.split("-")[0] === process.env.GOOGLE_CLIENT_ID?.split("-")[0]
    )
      throw new BufferError(
        "Elige el archivo del cliente web dedicado a YouTube. Comprueba la dirección de retorno.",
      );
    const data = {
      clientSecret: encrypt(JSON.stringify({ client_id, client_secret })),
      channel: c.id,
      enabled: false,
      issue: null,
    };
    if (!s) await db.socialSetter.create({ data: { owner, network, since: new Date(), ...data } });
    else if (
      !(await db.socialSetter.updateMany({ where, data: { ...data, revision: { increment: 1 } } })).count
    )
      throw conflict();
  } else if (op.op === "disconnectYoutube") {
    if (!s) throw conflict();
    await unlink(s);
  } else if (op.enabled) {
    const c = (await connection(owner))?.get(network);
    if (!c || op.channel !== c.id || !linked(network, c, s) || s?.enabled) throw conflict();
    const now = new Date();
    const data = { enabled: true, channel: c.id, since: now, lastCheck: null, nextCheck: now, issue: null };
    if (!s) await db.socialSetter.create({ data: { owner, network, ...data } });
    else if (
      !(await db.socialSetter.updateMany({ where, data: { ...data, revision: { increment: 1 } } })).count
    )
      throw conflict();
  } else if (
    !s ||
    !(
      await db.socialSetter.updateMany({
        where,
        data: { enabled: false, nextCheck: null, revision: { increment: 1 } },
      })
    ).count
  )
    throw conflict();
  return snapshot(owner);
}

function digest(...parts: string[]) {
  return createHash("sha256").update(JSON.stringify(parts)).digest("hex");
}
async function notify(r: Pick<SocialReply, "id" | "owner" | "network" | "phase">) {
  const id = "setter-" + r.id;
  const review = r.phase === "review",
    problem = r.phase === "issue";
  await db.teamNotification.createMany({
    skipDuplicates: true,
    data: [
      {
        id,
        refKey: id,
        type: "ceo_buffer",
        targetProfessionalId: r.owner,
        targetRole: null,
        title:
          (r.network === "youtube" ? "YouTube" : "TikTok") +
          (problem ? " · Revisa la conexión" : review ? " · Comentario para ti" : " · Comprueba el envío"),
        body: problem
          ? "No hemos podido comprobar los comentarios. Revisa el canal en Contenido."
          : review
            ? "Un comentario necesita tu criterio. Lo encontrarás en el historial de respuestas."
            : "Comprueba en la red si se publicó la respuesta. No repetiremos el envío automáticamente.",
        actionUrl: "/fisio/contenido/buffer#comentarios",
      },
    ],
  });
}
type Tik = {
  id: string;
  text: string;
  url: string | null;
  publishedAt: string | null;
  version: string;
  topLevel: boolean;
  locked: boolean;
};
type Item = YComment | Tik;
async function tiktokNew(key: string, c: Channel, since: Date) {
  const result: Tik[] = [];
  let after: string | undefined;
  for (let i = 0; i < 3; i++) {
    const page = (await comments(key, c, { op: "comments", after })) as {
      items: Tik[];
      after: string | null;
    };
    result.push(...page.items.filter((v) => v.topLevel && !v.locked));
    if (
      !page.after ||
      page.after === after ||
      (page.items.length && page.items.every((v) => Date.parse(v.publishedAt || "") <= +since))
    )
      break;
    after = page.after;
  }
  return result;
}
function same(s: SocialSetter) {
  return { owner: s.owner, network: s.network, channel: s.channel, enabled: true, revision: s.revision };
}
async function current(s: SocialSetter, n: Network) {
  const [setter, conn, ceo] = await Promise.all([
    db.socialSetter.findFirst({ where: same(s), select: { owner: true } }),
    connection(s.owner),
    active(s.owner),
  ]);
  return !!(setter && ceo && conn?.get(n)?.id === s.channel);
}
async function poll(s: SocialSetter, until: number) {
  const owner = s.owner,
    n = s.network;
  if (n !== "tiktok" && n !== "youtube") throw conflict();
  const conn = await connection(owner),
    c = conn?.get(n);
  if (!conn || !c || c.id !== s.channel || !linked(n, c, s) || !(await active(owner))) throw conflict();
  const since = new Date(Math.max(+s.since, Date.now() - day));
  const token =
    n === "youtube" ? await youtubeAccess(s.refreshSecret!, s.clientSecret) : decrypt(conn.secret);
  const list: Item[] =
    n === "youtube" ? await youtubeNew(token, s.youtubeId!, since) : await tiktokNew(token, c, since);
  const candidates = new Map<string, Item>();
  for (const item of list) {
    const time = Date.parse(item.publishedAt || "");
    if (item.id && time > +since && time <= Date.now())
      candidates.set(digest(n, n === "youtube" ? s.youtubeId! : s.channel, item.id), item);
  }
  if (!candidates.size) return;
  const seen = await db.socialReply.findMany({
    where: { id: { in: Array.from(candidates.keys()) } },
    select: { id: true },
  });
  for (const entry of seen) candidates.delete(entry.id);
  let sends = 0,
    reviews = 0;
  for (const [id, item] of candidates) {
    if (Date.now() > until) break;
    const kind = classify(item.text);
    if (kind ? sends >= 8 : reviews >= 25) continue;
    if (!(await current(s, n))) break;
    const open = kind === "reto" && (await registrationAvailable());
    const reply = kind ? await compose(kind, n, open) : null;
    const record = {
      owner,
      network: n,
      channel: s.channel,
      id,
      kind: kind || "manual",
      link: item.url,
      phase: reply ? "sending" : "review",
      source: reply?.source || null,
      answer: reply?.text || null,
    };
    // Reserva duradera antes de contactar con el servicio. Nunca se reenvía un resultado incierto.
    const saved = await db.socialReply.createMany({ skipDuplicates: true, data: [record] });
    if (!saved.count) continue;
    if (!reply) {
      reviews++;
      await notify(record);
      continue;
    }
    sends++;
    let authorized = false;
    const beforeSend = async () => {
      if (
        Date.now() > until ||
        !(await current(s, n)) ||
        (kind === "reto" && (await registrationAvailable()) !== open)
      )
        return false;
      authorized = true;
      return true;
    };
    let phase = "sent";
    try {
      if (n === "youtube" && "videoId" in item)
        await youtubeReply(token, s.youtubeId!, item, reply.text, beforeSend);
      else if (n === "tiktok" && "topLevel" in item)
        await comments(
          token,
          c,
          { op: "reply", id: item.id, version: item.version, text: reply.text, confirmed: true },
          beforeSend,
        );
      else throw conflict();
    } catch {
      phase = authorized ? "uncertain" : "review";
    }
    await db.socialReply.update({
      where: { id },
      data: { phase, ...(phase === "review" ? { answer: null, source: null } : {}) },
    });
    if (phase !== "sent") await notify({ ...record, phase });
  }
}
export async function checkSetters() {
  const now = new Date(),
    until = +now + 185000;
  const stalled = await db.socialReply.findMany({
    where: { phase: "sending", createdAt: { lt: new Date(+now - 10 * minute) } },
    take: 30,
  });
  for (const r of stalled) {
    await notify({ ...r, phase: "uncertain" });
    await db.socialReply.updateMany({ where: { id: r.id, phase: "sending" }, data: { phase: "uncertain" } });
  }
  await db.socialReply.deleteMany({ where: { createdAt: { lt: new Date(+now - 30 * day) } } });
  // Una autorización retirada desde Google también debe borrar el historial cuando el envío está en pausa.
  if (now.getUTCHours() === 3 && now.getUTCMinutes() < 10) {
    const paused = await db.socialSetter.findMany({
      where: { network: "youtube", enabled: false, refreshSecret: { not: null } },
      take: 6,
    });
    for (const s of paused)
      try {
        await youtubeAccess(s.refreshSecret!, s.clientSecret);
      } catch (e) {
        if (e instanceof YouTubeRevoked) await unlink(s, true);
      }
  }
  const due = await db.socialSetter.findMany({
    where: { enabled: true, nextCheck: { lte: now } },
    orderBy: { nextCheck: "asc" },
    take: 6,
  });
  let checked = 0,
    errors = 0;
  for (const s of due) {
    if (Date.now() > until) break;
    const where = same(s);
    // El plan de Buffer tiene cupo mensual. Una consulta cada 40 minutos consume ~1116 al mes.
    const nextCheck = new Date(+now + (s.network === "tiktok" ? 39 : 9) * minute);
    if (
      !(
        await db.socialSetter.updateMany({
          where: { ...where, nextCheck: { lte: now } },
          data: { nextCheck },
        })
      ).count
    )
      continue;
    try {
      await poll(s, until);
      await db.socialSetter.updateMany({ where, data: { lastCheck: new Date(), issue: null } });
      checked++;
    } catch (e) {
      errors++;
      if (s.network === "youtube" && e instanceof YouTubeRevoked) {
        await unlink(s, true);
        if (await active(s.owner))
          await notify({
            id: digest(s.owner, "youtube", String(s.revision)),
            owner: s.owner,
            network: s.network,
            phase: "issue",
          });
        continue;
      }
      const issue =
        s.network === "youtube"
          ? "Comprueba el canal y el permiso de comentarios de YouTube."
          : "Comprueba la conexión, los permisos y el cupo de Buffer.";
      if (
        (await db.socialSetter.updateMany({ where, data: { issue } })).count &&
        !s.issue &&
        (await active(s.owner))
      )
        await notify({
          id: digest(s.owner, s.network, now.toISOString().slice(0, 10)),
          owner: s.owner,
          network: s.network,
          phase: "issue",
        });
    }
  }
  return { checked, errors };
}
