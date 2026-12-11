import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasRole } from "@/lib/auth";
import { guidanceConfigSchema } from "@/lib/public-wod/guidance";
import { getGuidanceConfig, GUIDANCE_CONFIG_ID } from "@/lib/public-wod/guidance-server";
import { failure, json, PublicWodError, readJson, requireOrigin, requireWodStaff } from "@/lib/public-wod/server";
export const dynamic = "force-dynamic";
async function requireOwner() { const user = await requireWodStaff(); if (!hasRole(user, "ceo")) throw new PublicWodError(403, "Solo dirección puede editar estos vídeos y avisos."); return user; }
export async function GET() { try { await requireOwner(); return json(await getGuidanceConfig()); } catch (e) { return failure(e); } }
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); const actor = await requireOwner();
    const input = guidanceConfigSchema.parse(await readJson(req, 24000));
    await prisma.landingConfig.upsert({ where: { id: GUIDANCE_CONFIG_ID }, create: { id: GUIDANCE_CONFIG_ID, content: JSON.stringify(input), updatedById: actor.id }, update: { content: JSON.stringify(input), updatedById: actor.id } });
    return json(input);
  } catch (e) { return failure(e); }
}
