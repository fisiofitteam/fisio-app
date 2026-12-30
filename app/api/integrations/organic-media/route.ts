import { directFile } from "@/lib/instagram-direct";
import { prisma } from "@/lib/prisma";
import { deliverFile } from "@/lib/organic-storage";
import { mediaFailure } from "@/lib/assessment-media";
import type { Experiment } from "@/lib/organic-trials";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
// Solo el contenedor de Meta recibe el enlace aleatorio de cada versión aprobada.
// Caduca tras el procesamiento. No se exponen ni el token del almacén ni otros ficheros.
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const id = q.get("id"),
    gate = q.get("gate");
  if (!id || !gate || id.length > 80 || gate.length !== 36 || process.env.VERCEL_ENV !== "production")
    return mediaFailure(404);
  if (q.get("direct") === "1") {
    const post = await prisma.instagramPost.findUnique({ where: { id } });
    const file = directFile(post, gate, q.get("index"));
    return file ? deliverFile(req, file) : mediaFailure(404);
  }
  const row = await prisma.organicTrial.findUnique({ where: { id } });
  if (!row?.approvedAt || !row.approvedBy || row.status !== "active") return mediaFailure(404);
  const data: Experiment = JSON.parse(row.payload);
  const cut = data.cuts.find(
    (c) =>
      c.gate === gate &&
      ["preparing", "processing", "sending"].includes(c.phase) &&
      Math.abs(Date.parse(c.due) - Date.now()) <= 30 * 60000,
  );
  if (!cut) return mediaFailure(404);
  return deliverFile(req, q.get("cover") === "1" ? cut.cover : cut.video);
}
export const HEAD = GET;
