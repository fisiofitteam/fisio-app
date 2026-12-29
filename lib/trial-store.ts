import { z } from "zod";
import type { TrialReel } from "@prisma/client";
import {
  igKey,
  localDay,
  metrics,
  trialDecisions,
  trialFormats,
  trialKinds,
  trialSteps,
  type Trial,
  type Variant,
  type Measure,
  windows,
} from "./trial-reels";

const measure = z.number().finite().min(0).max(1e10).nullable();
const link = z
  .string()
  .trim()
  .max(800)
  .refine((v) => {
    if (!v) return true;
    try {
      const u = new URL(v);
      return u.protocol === "https:" && !u.username && !u.password;
    } catch {
      return false;
    }
  }, "El enlace de recursos debe empezar por https://");
export const trialInput = z
  .object({
    theme: z.string().trim().min(1, "Ponle un título a la prueba.").max(140),
    problem: z.string().trim().max(500),
    angle: z.string().trim().max(220),
    hook: z.string().trim().max(220),
    body: z.string().trim().max(3000),
    cta: z.string().trim().max(300),
    visual: z.string().trim().max(1200),
    scenes: z
      .array(z.string().trim().max(180))
      .max(6)
      .transform((v) => v.filter(Boolean)),
    format: z.enum(trialFormats),
    kind: z.enum(trialKinds),
    status: z.enum(trialSteps),
    decision: z.enum(trialDecisions),
    planned: z.union([z.iso.date(), z.literal("")]),
    published: z.union([z.iso.datetime(), z.literal("")]),
    instagram: z
      .string()
      .trim()
      .max(500)
      .refine((x) => !x || !!igKey(x), "Usa el enlace del reel en Instagram o el ID numérico de Meta."),
    asset: link,
    minutes: z.number().min(0).max(100000).nullable(),
    m: z.partialRecord(z.enum(Object.keys(metrics) as [Measure, ...Measure[]]), measure),
    notes: z.string().trim().max(3000),
    originalId: z.string().max(100),
    repeat: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const issue = (message: string) => ctx.addIssue({ code: "custom", message });
    if (v.status === "Publicado" && !v.published) issue("Indica cuándo se publicó el reel.");
    if (v.published && !["Publicado", "Archivado"].includes(v.status))
      issue("Si vuelves a borrador, quita primero la fecha real de publicación.");
    if (v.published && Date.parse(v.published) > Date.now() + 60000)
      issue("La fecha real no puede estar en el futuro. Usa la fecha prevista.");
    if (v.status === "Publicado" && !v.hook) issue("Guarda el gancho publicado.");
    if (v.status === "Publicado" && v.repeat && !v.originalId)
      issue("Selecciona la prueba original para poder comparar.");
    if ((v.m.retention ?? 0) > 100) issue("La retención va de 0 a 100 %.");
    for (const [k, n] of Object.entries(v.m))
      if (n != null && !["retention", "seconds"].includes(k) && !Number.isInteger(n))
        issue("Usa números enteros para las cantidades.");
    if (v.m.cold != null && v.m.reach != null && v.m.cold > v.m.reach)
      issue("Los no seguidores superan el alcance.");
    if (v.m.qualified != null && v.m.dms != null && v.m.qualified > v.m.dms)
      issue("Las consultas cualificadas superan los mensajes únicos.");
    if (v.m.calls != null && v.m.booked != null && v.m.calls > v.m.booked)
      issue("Las llamadas realizadas superan las reservas.");
    for (const w of windows)
      if (
        w.fields.some((k) => v.m[k] !== undefined) &&
        (!v.published || Date.parse(v.published) + w.h * 3600000 > Date.now())
      )
        issue("Aún no ha llegado el corte de " + w.label + ". Revisa la hora de publicación.");
  });
export function storeVariant(v: Variant) {
  const mediaKey = igKey(v.instagram) || null;
  return {
    payload: JSON.stringify(v),
    planned: v.published ? localDay(new Date(v.published)) : v.planned || null,
    status: v.status,
    published: v.published ? new Date(v.published) : null,
    mediaKey,
    mediaId: mediaKey?.startsWith("id:") ? mediaKey.slice(3) : null,
  };
}
export function unpack(row: TrialReel): Trial {
  return {
    ...JSON.parse(row.payload),
    id: row.id,
    version: row.version,
    batch: row.batch,
    code: row.code,
    mediaId: row.mediaId,
    captures: JSON.parse(row.captures),
  };
}
