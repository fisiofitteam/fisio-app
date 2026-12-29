import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { trialInput, storeVariant, unpack } from "@/lib/trial-store";
import { syncTrial } from "@/lib/trial-sync";
import type { Measure } from "@/lib/trial-reels";

export const runtime = "nodejs";
export const maxDuration = 60;
const id = z.string().min(1).max(100);
const version = z.number().int().positive();
const request = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add"), values: z.array(trialInput).min(1).max(10), parent: id.optional() }),
  z.object({ op: z.literal("save"), id, version, value: trialInput }),
  z.object({ op: z.literal("sync"), id, version }),
  z.object({ op: z.literal("adHook"), id, version }),
]);
function fail(error: string, status = 400) {
  return NextResponse.json({ error }, { status });
}
const conflict = () =>
  fail("El equipo ha actualizado esta prueba. Copia tus cambios y recarga para ver la última versión.", 409);
export async function POST(req: Request) {
  const user = await getActiveProfessional();
  if (!user || !["ceo", "setter"].includes(user.role))
    return fail("Sin permiso para gestionar el contenido.", 403);
  if (
    !req.headers.get("content-type")?.toLowerCase().startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 500000
  )
    return fail("Petición no válida.");
  const parsed = request.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? "Comprueba los campos.");
  const p = parsed.data;
  try {
    if (p.op === "add") {
      const parent = p.parent ? await prisma.trialReel.findUnique({ where: { id: p.parent } }) : null;
      if (p.parent && !parent) return fail("No se encontró la prueba de partida.");
      if (p.values.some((v) => v.originalId && v.originalId !== parent?.id)) return fail("Origen no válido.");
      const batch = parent?.batch ?? randomUUID();
      const rows = await prisma.$transaction(
        p.values.map((v) =>
          prisma.trialReel.create({
            data: {
              batch,
              code: "T-" + randomUUID().slice(0, 8).toUpperCase(),
              ...storeVariant(v),
            },
          }),
        ),
      );
      return NextResponse.json({ rows: rows.map(unpack) });
    }
    const current = await prisma.trialReel.findUnique({ where: { id: p.id } });
    if (!current) return fail("No se encontró esta prueba.", 404);
    if (current.version !== p.version) return conflict();
    if (p.op === "sync") {
      if (current.status !== "Publicado" || !current.mediaKey)
        return fail("Primero publica en modo prueba y guarda el enlace o ID de Instagram.");
      try {
        const result = await syncTrial(current);
        return NextResponse.json({ rows: [unpack(result.row)], message: result.message });
      } catch (e) {
        if ((e as { code?: string })?.code === "P2025") return conflict();
        if ((e as { code?: string })?.code === "P2002") throw e;
        return fail(
          "No hemos podido comprobar el reel en Meta. Revisa el enlace, la cuenta conectada y los permisos. Puedes anotar las métricas a mano.",
          502,
        );
      }
    }
    if (p.op === "adHook") {
      if (user.role !== "ceo") return fail("Solo el CEO puede enviar ganchos al banco de anuncios.", 403);
      const v = unpack(current);
      if (!v.hook || v.status !== "Publicado" || v.decision !== "Candidato a anuncio")
        return fail("Guarda la decisión de proponer este reel para anuncios antes de enviarlo.");
      const ref = "trial-hook-" + current.id;
      await prisma.adHook.upsert({
        where: { id: ref },
        update: {},
        create: {
          id: ref,
          text: v.hook,
          notes: ["Trial " + v.code + " · " + v.theme, v.instagram, v.asset, v.cta]
            .filter(Boolean)
            .join("\n"),
        },
      });
      return NextResponse.json({
        rows: [v],
        message: "Gancho en el banco de anuncios. No se ha activado ninguna campaña.",
      });
    }
    const value = p.value;
    const prev = unpack(current);
    if (
      value.originalId &&
      (value.originalId === p.id ||
        !(await prisma.trialReel.findUnique({ where: { id: value.originalId }, select: { id: true } })))
    )
      return fail("Elige otro reel como original.");
    const job=await prisma.trialJob.findUnique({where:{trialId:p.id}})
    if(job && job.phase!=="posted")return fail("Esta pieza forma parte del piloto automático. Edita el guion, el horario o la aprobación en el lote semanal.",409)
    if(job&&(value.instagram!==prev.instagram||value.published!==prev.published))return fail("La publicación ya está vinculada al lote semanal.")
    const data = storeVariant(value);
    if (
      ((data.mediaKey !== current.mediaKey && current.mediaKey) || value.published !== prev.published) &&
      Object.keys(prev.m).length &&
      Object.keys(value.m).length
    )
      return fail(
        "Para cambiar la fecha real o sustituir el reel vinculado, borra primero las lecturas anteriores o crea otra versión.",
      );
    if (data.mediaKey === current.mediaKey) data.mediaId = current.mediaId;
    const captures = Object.fromEntries(
      Object.entries(prev.captures).filter(
        ([k]) => value.m[k as Measure] !== undefined && value.m[k as Measure] === prev.m[k as Measure],
      ),
    );
    const row = await prisma.$transaction(async (tx) => {
      const saved = await tx.trialReel.updateMany({
        where: { id: p.id, version: p.version },
        data: { ...data, version: { increment: 1 }, captures: JSON.stringify(captures) },
      });
      return saved.count ? tx.trialReel.findUnique({ where: { id: p.id } }) : null;
    });
    if (!row) return conflict();
    return NextResponse.json({ rows: [unpack(row)] });
  } catch (e) {
    if ((e as { code?: string })?.code === "P2002")
      return fail("Ya existe una prueba vinculada a esa publicación de Instagram.", 409);
    return fail("No se pudo guardar la prueba. Los datos anteriores se conservan.", 500);
  }
}
