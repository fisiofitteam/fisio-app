import type { InstagramPost, Prisma } from "@prisma/client";
import { z } from "zod";
import { calendarDate } from "./organic-trials";
import { keyPattern } from "./organic-storage";
import { fromMadrid, madridMinute } from "./trial-reels";
import { instagramKind, type InstagramKind } from "./instagram-format";
import { createHash } from "node:crypto";

export const directFields = {
  id: true,
  week: { select: { startDate: true } },
  dayOfWeek: true,
  title: true,
  format: true,
  caption: true,
  status: true,
  igMediaId: true,
  assignedCaseId: true,
  consentSigned: true,
  finalFileUrl: true,
  dmKeyword: true,
} as const;
export type Piece = Prisma.ContentPieceGetPayload<{ select: typeof directFields }>;
export const minute = 60_000;
export const cancellable = ["queued", "preparing", "processing", "stopped"];
export const pieceKey = z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/);
const filesSchema = z.object({
  files: z.array(z.string().regex(keyPattern)).max(10),
  cover: z.union([z.literal(""), z.string().regex(keyPattern).endsWith(".jpg")]),
  caption: z.string().trim().max(2200),
  ai: z.boolean(),
});
export const payloadSchema = filesSchema.extend({ snapshot: z.string().length(64), rights: z.boolean() });
export type PostData = z.infer<typeof payloadSchema>;
export const operation = z.union([
  filesSchema.extend({
    op: z.enum(["schedule", "save"]),
    pieceId: pieceKey,
    revision: z.number().int().nonnegative(),
    date: z.string().regex(/^\d{4}-\d\d-\d\d$/),
    time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    rights: z.boolean().default(false),
  }),
  z.object({ op: z.enum(["cancel", "delete"]), pieceId: pieceKey, revision: z.number().int().positive() }),
]);
export function dateTime(d: Date) {
  const [date, time] = madridMinute(d.toISOString()).split("T");
  return { date, time };
}
export function localDue(date: string, time: string) {
  const local = date + "T" + time;
  const stamp = Date.parse(fromMadrid(local));
  if (!Number.isFinite(stamp)) return null;
  // Una misma hora puede ocurrir dos veces la noche del cambio de octubre.
  if ([-1, 1].some((h) => madridMinute(new Date(stamp + h * 3600000).toISOString()) === local)) return null;
  return new Date(stamp);
}
export function fingerprint(p: Piece) {
  return createHash("sha256")
    .update(
      JSON.stringify([
        p.id,
        calendarDate(p),
        p.title,
        p.format,
        p.caption,
        p.finalFileUrl,
        p.assignedCaseId,
        p.dmKeyword,
      ]),
    )
    .digest("hex");
}
export function blocked(p: Piece | null, trial: boolean) {
  if (!p) return "La pieza ya no está en el calendario.";
  if (trial) return "Esta pieza ya tiene una prueba de versiones en Instagram.";
  if (p.igMediaId || p.status === "published") return "La pieza ya figura como publicada.";
  if (!instagramKind(p.format)) return "No se puede programar este formato.";
  if (!["idea", "script", "recorded", "edited", "scheduled"].includes(p.status))
    return "Revisa el estado de la pieza.";
  if (p.assignedCaseId && !p.consentSigned) return "Falta el consentimiento para compartir este caso.";
  return "";
}
export function invalidFiles(kind: InstagramKind, data: z.infer<typeof filesSchema>, complete: boolean) {
  const { files, cover, caption } = data;
  if ((kind !== "reel" && cover) || (kind === "story" && caption))
    return "Revisa la portada o el texto para este formato.";
  if (kind !== "carousel" && files.length > 1) return "Selecciona un solo archivo.";
  if (complete && files.length < (kind === "carousel" ? 2 : 1)) return "Faltan archivos para publicar.";
  if (new Set(files).size !== files.length) return "Hay archivos repetidos.";
  if (kind !== "story" && files.some((f) => !f.endsWith(kind === "reel" ? ".mp4" : ".jpg")))
    return "El formato de archivo no corresponde a esta pieza.";
  return "";
}
export function invalidPost(row: InstagramPost, data: PostData, p: Piece | null, trial: boolean) {
  const reason = blocked(p, trial);
  if (reason || !p) return reason || "Pieza no disponible.";
  const kind = instagramKind(p.format);
  if (
    !kind ||
    row.pieceId !== p.id ||
    kind !== row.kind ||
    dateTime(row.due).date !== calendarDate(p) ||
    data.snapshot !== fingerprint(p)
  )
    return "La fecha, el contenido o el formato de la pieza cambió. Revisa y vuelve a programar.";
  if (!row.approvedAt || !row.owner || !data.rights) return "Falta la autorización para publicar.";
  return invalidFiles(kind, data, true);
}
export function directFile(row: InstagramPost | null, gate: string, index: string | null, now = Date.now()) {
  if (
    !row?.approvedAt ||
    !row.owner ||
    !row.gate ||
    row.gate !== gate ||
    !["preparing", "processing", "sending"].includes(row.phase) ||
    Math.abs(+row.due - now) > 30 * minute
  )
    return null;
  const data = payloadSchema.parse(JSON.parse(row.payload));
  if (!data.rights) return null;
  if (index === "cover" && row.kind === "reel") return data.cover || null;
  return index && /^[0-9]$/.test(index) ? data.files[Number(index)] || null : null;
}
