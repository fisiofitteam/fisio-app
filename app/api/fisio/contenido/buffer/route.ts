import { NextResponse } from "next/server";
import { getActiveProfessional } from "@/lib/session";
import { getRealProfessional } from "@/lib/auth";
import { handleSetter } from "@/lib/social-setter";
import { handleBuffer } from "@/lib/buffer-publishing";
import { BufferError } from "@/lib/buffer-transport";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
export async function POST(req: Request) {
  const actor = await getActiveProfessional();
  if (actor?.role !== "ceo") return json({ error: "Solo dirección." }, 403);
  const origin = req.headers.get("origin");
  if (
    !origin ||
    origin !== new URL(req.url).origin ||
    (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")
  )
    return json({ error: "Abre FisioFit desde su dirección habitual." }, 403);
  if (
    !req.headers.get("content-type")?.startsWith("application/json") ||
    Number(req.headers.get("content-length")) > 48000
  )
    return json({ error: "Petición no válida." }, 400);
  const text = await req.text();
  if (text.length > 48000) return json({ error: "Petición demasiado grande." }, 413);
  try {
    const body = JSON.parse(text);
    if (["setter", "toggleSetter", "disconnectYoutube", "youtubeClient"].includes(body?.op)) {
      const real = await getRealProfessional();
      if (real?.role !== "ceo" || real.id !== actor.id)
        return json({ error: "Usa tu propia sesión de dirección." }, 403);
      return json(await handleSetter(real.id, body));
    }
    return json(await handleBuffer(actor.id, body));
  } catch (e) {
    if (e instanceof BufferError) return json({ error: e.message }, 400);
    if (e instanceof SyntaxError) return json({ error: "Petición no válida." }, 400);
    if ((e as { code?: string })?.code === "P2002")
      return json({ error: "La ficha ya existe. Actualiza la página antes de continuar." }, 409);
    return json(
      {
        error: "No se pudo completar la operación. Actualiza la ficha y revisa el estado antes de repetirla.",
      },
      500,
    );
  }
}
