import { NextRequest, NextResponse } from "next/server";
import { founderSession } from "@/lib/grok-ceo-exchange";
import { DEFAULT_FOUNDER_INTRO, INTRO_LIMIT } from "@/lib/founder-intro-template";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";
const json = (body: object, status = 200) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });

const select = { founderGroupIntroTemplate: true } as const;

export async function GET() {
  const user = await founderSession();
  if (!user) return json({ error: "Sin acceso" }, 403);
  try {
    const row = await prisma.ceoPreferences.findUnique({ where: { professionalId: user.id }, select });
    return json({ template: row?.founderGroupIntroTemplate ?? DEFAULT_FOUNDER_INTRO });
  } catch {
    return json({ error: "No se pudo leer la plantilla." }, 503);
  }
}

export async function PUT(req: NextRequest) {
  const user = await founderSession();
  if (!user) return json({ error: "Sin acceso" }, 403);
  const origin = req.headers.get("origin");
  if (origin && origin !== req.nextUrl.origin) return json({ error: "Sin acceso" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json")) {
    return json({ error: "Formato no válido." }, 415);
  }
  const input = await req.json().catch(() => null);
  const text = typeof input?.template === "string" ? input.template.trim() : "";
  if (!text || text.length > INTRO_LIMIT) return json({ error: "Revisa el texto de la plantilla." }, 400);
  const founderGroupIntroTemplate = text === DEFAULT_FOUNDER_INTRO ? null : text;
  try {
    const row = await prisma.ceoPreferences.upsert({
      where: { professionalId: user.id },
      create: { professionalId: user.id, founderGroupIntroTemplate },
      update: { founderGroupIntroTemplate },
      select,
    });
    return json({ template: row.founderGroupIntroTemplate ?? DEFAULT_FOUNDER_INTRO });
  } catch {
    return json({ error: "No se pudo guardar la plantilla." }, 503);
  }
}
