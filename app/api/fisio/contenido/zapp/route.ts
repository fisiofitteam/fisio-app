import { NextResponse } from "next/server";
import { getActiveProfessional } from "@/lib/session";
import { getRealProfessional } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { readFeed } from "@/lib/zapp-feed";
import { collectChecks, recordSchema } from "@/lib/zapp-board";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
const conflict = () =>
  reply({ error: "La ficha ha cambiado. Actualiza la página y comprueba la regla antes de guardar." }, 409);
export async function POST(req: Request) {
  const actor = await getActiveProfessional();
  if (actor?.role !== "ceo" || (await getRealProfessional())?.id !== actor.id)
    return reply({ error: "Usa tu propia sesión de dirección." }, 403);
  if (
    req.headers.get("origin") !== new URL(req.url).origin ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
  )
    return reply({ error: "Abre FisioFit desde su dirección habitual." }, 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 5000
  )
    return reply({ error: "Petición no válida." }, 400);
  const parsed = recordSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success)
    return reply({ error: "Revisa el nombre, el enlace específico de la regla de Zapp y la nota." }, 400);
  const { id: item, signature, revision, state, ruleName, ruleUrl, note } = parsed.data;
  const owner = actor.id;
  try {
    const feed = await readFeed();
    const saved = await prisma.$transaction(
      async (tx) => {
        const live = (await collectChecks(owner, new Date(), tx, feed.entries)).find((t) => t.id === item);
        if (!live || live.signature !== signature || live.revision !== revision) return false;
        const data = { signature, state, ruleName, ruleUrl, note, checkedAt: new Date() };
        if (!revision) {
          await tx.instagramCommentCheck.create({ data: { owner, item, ...data } });
          return true;
        }
        const result = await tx.instagramCommentCheck.updateMany({
          where: { owner, item, revision },
          data: { ...data, revision: { increment: 1 } },
        });
        return result.count === 1;
      },
      { isolationLevel: "Serializable", timeout: 12000 },
    );
    return saved ? reply({ ok: true }) : conflict();
  } catch (e) {
    if (["P2034", "P2002"].includes((e as { code?: string })?.code || "")) return conflict();
    return reply(
      { error: "No se ha podido guardar la comprobación. Actualiza el panel para revisar el estado." },
      503,
    );
  }
}
