import type { InstagramCommentCheck, Prisma } from "@prisma/client";
import { createHash } from "node:crypto";
import { z } from "zod";
import { prisma } from "./prisma";
import { detectCommentCta, normalizeKeyword, type CtaMatch } from "./zapp-cta";
import { currentPiece, type Experiment } from "./organic-trials";
import { dateTime, directFields, invalidPost, payloadSchema } from "./instagram-direct";
import type { FeedItem } from "./zapp-feed";
import { igKey } from "./trial-reels";

export type ZappItem = {
  id: string;
  signature: string;
  revision: number;
  state: "verified" | "draft" | "review" | "pending";
  title: string;
  kind: CtaMatch["kind"];
  keyword: string;
  caption: string;
  evidence: string;
  reason: string;
  date: string;
  time: string;
  publication: string;
  version: string;
  pieceUrl: string;
  instagramUrl: string;
  mediaId: string;
  resourceUrl: string;
  publicReply: string;
  dm: string;
  ruleName: string;
  ruleUrl: string;
  note: string;
  checkedAt: string;
};
export const zappLink = /^https:\/\/zapp\.skalex\.pro\/business\/ig-automations\/[a-zA-Z0-9_-]{6,80}\/?$/;
export const recordSchema = z
  .object({
    id: z.string().regex(/^[a-zA-Z0-9_-]{1,125}$/),
    signature: z.string().regex(/^[0-9a-f]{64}$/),
    revision: z.number().int().min(0),
    state: z.enum(["verified", "review", "draft", "pending"]),
    ruleName: z.string().trim().max(100),
    ruleUrl: z.string().trim().max(190),
    note: z.string().trim().max(360),
  })
  .strict()
  .refine(
    (v) =>
      (!v.ruleUrl || zappLink.test(v.ruleUrl)) &&
      (v.state !== "verified" || (!!v.ruleUrl && !!v.ruleName)) &&
      (v.state !== "draft" || !!v.ruleName) &&
      (v.state !== "review" || !!v.note),
  );
export type ZappRecord = z.infer<typeof recordSchema>;
type Input = {
  id: string;
  title: string;
  caption: string;
  explicit?: string;
  due: Date;
  dayOnly?: boolean;
  publication: string;
  version?: string;
  pieceUrl: string;
  media?: string | null;
  link?: string | null;
  source: string;
};
type Resource = { name: string; keyword: string | null; url: string | null };
const digest = (parts: unknown[]) => createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
const same = (a: string, b: string) => fold(a) === fold(b);
function validResource(link: string) {
  try {
    const url = new URL(link);
    if (
      url.protocol !== "https:" ||
      !url.hostname.includes(".") ||
      url.username ||
      url.password ||
      url.hash ||
      /(?:token|secret|signature|key|auth|code)=/i.test(url.search) ||
      /\.(?:localhost|local|internal|\d+)$/.test(url.hostname)
    )
      return "";
    return url.href;
  } catch {
    return "";
  }
}
export function prepareCheck(v: Input, resources: Resource[], last?: InstagramCommentCheck): ZappItem | null {
  const cta = detectCommentCta(v.caption, v.explicit || "");
  if (!cta) return null;
  let { kind, keyword } = cta;
  const { date, time } = dateTime(v.due);
  const challenge =
    keyword === "RECUPERA" &&
    date <= "2027-01-14" &&
    date >= "2026-12-29" &&
    /\b(?:reto|semana|apuntarte|registro|inscripcion)\b/.test(fold(v.caption + " " + v.title)) &&
    kind !== "conversation" &&
    !cta.conflict;
  let resourceUrl = "",
    reason = "";
  const scoped = !!v.media && igKey(v.media).startsWith("id:");
  if (cta.conflict || !keyword) reason = cta.evidence;
  else if (challenge) {
    kind = "signup";
    resourceUrl = "https://app.fisiofitteam.com/reto-recupera/registro";
    reason =
      "Comprueba que «Reto RECUPERA ENERO» sigue publicada y encendida para cualquier publicación y mantiene el enlace del reto.";
  } else if (keyword === "RECUPERA") {
    reason =
      "Hay una regla general de inscripción de enero. Comprueba el destino antes de reutilizar esta palabra.";
    kind = "review";
  } else if (kind === "resource" || kind === "signup") {
    const matches = resources.filter((r) => same(normalizeKeyword(r.keyword || ""), keyword));
    if (matches.length === 1) resourceUrl = validResource(matches[0].url || "");
    reason =
      matches.length > 1
        ? "Hay varios recursos con esta palabra. Identifica el que se ha prometido."
        : resourceUrl
          ? "Confirma que el enlace del recurso activo corresponde a la promesa del texto."
          : "Busca el recurso exacto en Zapp o en la ficha. Comprueba su enlace antes de activar la regla.";
  } else if (kind === "review") reason = "Comprueba qué se ofrece en la pieza y qué debe recibir la persona.";
  else reason = "Abre conversación con una pregunta breve y deja que continúe el setter al responder.";
  if (!scoped && !challenge) reason += " Una regla específica necesita la publicación de Instagram.";
  const signature = digest([
    v.id,
    v.source,
    v.caption,
    keyword,
    kind,
    resourceUrl,
    date,
    time,
    v.title,
    v.explicit || "",
  ]);
  const current = last?.signature === signature ? last : null;
  if (last && !current) reason = "La pieza cambió desde la última comprobación. Revisa la regla. " + reason;
  const ask =
    keyword === "AYUDA" && kind === "conversation"
      ? date === "2027-01-17" && v.caption.includes("te preocupa")
        ? "¡Buenas! 😄 He visto tu comentario. ¿Qué es lo que más te preocupa de volver a intentarlo?"
        : date === "2027-01-19" && v.caption.includes("tu semana")
          ? "¡Buenas! 😄 He visto tu comentario. ¿Cuántos días sueles ir al box y dónde te cuesta encajar la recuperación?"
          : ""
      : "";
  const publicReply = kind === "review" ? "" : "¡Te he escrito por privado! ⚡️";
  const dm =
    kind === "conversation"
      ? ask || "¡Buenas! 😄 Acabo de ver tu comentario. ¿Qué movimiento te está dando más guerra en el box?"
      : kind === "signup" && challenge
        ? "¡Hola! 😄 Aquí tienes el enlace para apuntarte gratis al reto RECUPERA. ¿Qué movimiento echas de menos en el box?"
        : kind === "resource" && resourceUrl
          ? "¡Buenas! 😄 Aquí tienes lo que me pedías. ¿Qué movimiento te gustaría volver a hacer en el box?"
          : "";
  return {
    id: v.id,
    signature,
    revision: last?.revision || 0,
    state: (current?.state as ZappItem["state"]) || "pending",
    caption: v.caption,
    title: v.title,
    publication: v.publication,
    version: v.version || "",
    keyword,
    kind,
    evidence: cta.evidence,
    reason,
    date,
    time: v.dayOnly ? "" : time,
    pieceUrl: v.pieceUrl,
    instagramUrl: v.link && igKey(v.link).startsWith("slug:") ? v.link.split(/[?#]/)[0] : "",
    mediaId: scoped ? v.media! : "",
    resourceUrl,
    publicReply,
    dm,
    ruleName: current?.ruleName || "",
    ruleUrl: current && zappLink.test(current.ruleUrl) ? current.ruleUrl : "",
    note: current?.note || "",
    checkedAt: current?.checkedAt.toISOString() || "",
  };
}
const days = 86400000;
export async function collectChecks(
  owner: string,
  now = new Date(),
  db: Prisma.TransactionClient = prisma,
  feed: FeedItem[] = [],
) {
  // La fuente sigue siendo la publicación aprobada. Los borradores, cancelaciones y envíos dudosos no crean trabajo.
  const due = { gte: new Date(+now - 14 * days), lte: new Date(+now + 60 * days) };
  const [direct, ab, pilot, resources, checked] = await Promise.all([
    db.instagramPost.findMany({
      where: {
        owner,
        approvedAt: { not: null },
        kind: { not: "story" },
        phase: { in: ["queued", "preparing", "processing", "sending", "posted"] },
        due,
      },
    }),
    db.organicTrial.findMany({
      where: {
        approvedBy: owner,
        approvedAt: { not: null },
        status: { in: ["active", "review", "shared"] },
        shareAt: { gte: due.gte, lte: new Date(+due.lte + 2 * days) },
      },
      select: { id: true, pieceId: true, title: true, shareAt: true, payload: true, status: true },
    }),
    db.trialJob.findMany({
      where: {
        approvedBy: owner,
        approvedAt: { not: null },
        phase: { in: ["approved", "creating", "processing", "sending", "posted"] },
        due,
      },
      select: {
        trialId: true,
        caption: true,
        due: true,
        phase: true,
        media: true,
        video: true,
        trialVersion: true,
      },
    }),
    db.leadMagnet.findMany({
      where: { active: true, keyword: { not: null } },
      select: { name: true, keyword: true, url: true },
    }),
    db.instagramCommentCheck.findMany({ where: { owner } }),
  ]);
  const [pieces, pilotTitles] = await Promise.all([
    db.contentPiece.findMany({
      where: { id: { in: [...direct, ...ab].map((x) => x.pieceId) } },
      select: directFields,
    }),
    db.trialReel.findMany({
      where: { id: { in: pilot.map((j) => j.trialId) } },
      select: { id: true, code: true, payload: true, version: true, mediaId: true },
    }),
  ]);
  const byId = new Map(pieces.map((p) => [p.id, p]));
  const last = new Map(checked.map((p) => [p.item, p]));
  const items: ZappItem[] = [],
    seen = new Set<string>();
  const live = new Map(feed.map((p) => [p.media, p]));
  const add = (input: Input) => {
    // Si hay cambios en el pie de foto ya publicado, deben volver a revisarse.
    const actual = input.media ? live.get(input.media) : undefined;
    if (actual) {
      input = { ...input, link: actual.link };
      if (actual.caption.replace(/\s+/gu, " ").trim() !== input.caption.replace(/\s+/gu, " ").trim())
        input.caption = actual.caption;
    }
    if (
      !Number.isFinite(+input.due) ||
      input.due < due.gte ||
      input.due > due.lte ||
      (!input.caption && !input.explicit) ||
      (input.media && seen.has(input.media))
    )
      return;
    const item = prepareCheck(input, resources, last.get(input.id));
    if (!item) return;
    if (input.media) seen.add(input.media);
    items.push(item);
  };
  const publication = (posted: boolean, trial = false) =>
    posted ? (trial ? "Prueba publicada" : "Publicada") : trial ? "Prueba programada" : "Programada";
  for (const row of direct) {
    const piece = byId.get(row.pieceId);
    if (row.mediaId && row.phase !== "posted") seen.add(row.mediaId);
    if (!piece || (piece.assignedCaseId && !piece.consentSigned)) {
      if (row.mediaId) seen.add(row.mediaId);
      continue;
    }
    const payload = payloadSchema.safeParse(parseJson(row.payload));
    if (!payload.success || !payload.data.rights) continue;
    const posted = row.phase === "posted";
    if (
      posted
        ? !row.mediaId || piece.igMediaId !== row.mediaId
        : !!invalidPost(
            row,
            payload.data,
            piece,
            ab.some((x) => x.pieceId === piece.id),
          )
    )
      continue;
    add({
      id: "ig-" + row.id,
      title: piece.title || "Publicación",
      due: row.due,
      caption: payload.data.caption,
      publication: publication(posted),
      pieceUrl: "/fisio/contenido/calendario?instagram=" + encodeURIComponent(row.pieceId),
      media: row.mediaId,
      link: row.link,
      source: digest([row.payload, row.approvedAt]),
    });
  }
  for (const row of ab) {
    const piece = byId.get(row.pieceId);
    const data = parseJson(row.payload) as Experiment | null;
    if (!Array.isArray(data?.cuts) || typeof data?.caption !== "string") continue;
    if (!piece || (piece.assignedCaseId && !piece.consentSigned)) {
      for (const c of data.cuts) if (c.media) seen.add(c.media);
      continue;
    }
    for (const c of data.cuts) {
      const posted = c.phase === "posted" && !!c.media;
      if (
        !posted &&
        (data.issue ||
          row.status !== "active" ||
          !currentPiece(piece, row.shareAt) ||
          !["queued", "preparing", "processing", "sending"].includes(c.phase))
      )
        continue;
      add({
        id: "ab-" + row.id + "-" + c.name,
        title: row.title,
        version: c.name,
        caption: data.caption,
        due: new Date(c.due),
        explicit: data.goal === "leads" ? data.keyword : "",
        publication: publication(posted, true),
        pieceUrl: "/fisio/contenido/calendario?organic=" + encodeURIComponent(row.id),
        source: digest([c.video, c.cover, row.shareAt]),
        media: c.media,
        link: c.url,
      });
    }
  }
  for (const j of pilot) {
    const reel = pilotTitles.find((r) => r.id === j.trialId);
    const posted = j.phase === "posted";
    if (
      !reel ||
      (!posted && j.trialVersion !== reel.version) ||
      (posted && (!j.media || j.media !== reel.mediaId))
    )
      continue;
    const data = parseJson(reel.payload) as { instagram?: string; hook?: string } | null;
    add({
      id: "pilot-" + j.trialId,
      title: data?.hook || reel.code,
      caption: j.caption,
      due: j.due,
      publication: publication(posted, true),
      pieceUrl: "/fisio/contenido/trial-reels/piloto",
      source: digest([j.video, j.due]),
      media: j.media,
      link: posted ? data?.instagram : "",
    });
  }
  for (const v of feed) {
    if (seen.has(v.media) || !v.caption) continue;
    add({
      ...v,
      id: "feed-" + v.media,
      title:
        v.caption
          .split(/[.!?\n]/u)
          .find((s) => s.trim())
          ?.trim()
          .slice(0, 95) || "Publicación de Instagram",
      pieceUrl: "",
      publication: "Publicada en Instagram",
      source: v.media,
    });
  }
  return items.sort(
    (a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time) || a.id.localeCompare(b.id),
  );
}
function parseJson(raw: string): unknown {
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}
