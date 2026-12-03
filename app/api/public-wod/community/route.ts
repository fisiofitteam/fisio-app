import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getWodAccessConfig, validCommunityKey } from "@/lib/public-wod/access-server";
import { failure, json, PublicWodError, profileDTO, rateLimit, readJson, requireOrigin, requireProfile, touchProfile } from "@/lib/public-wod/server";
import { closeOpenWodCheckout } from "@/lib/public-wod/payments";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); const row = await requireProfile();
    await rateLimit(req, "community-profile", 10, 3600, row.id); await rateLimit(req, "community-ip", 30, 3600);
    const input = z.object({ key: z.string().max(100), email: z.string().trim().email().max(254) }).strict().parse(await readJson(req));
    const config = await getWodAccessConfig();
    if (!config.enabled || !(validCommunityKey(input.key, config.communityKey) || (config.communityCode && validCommunityKey(input.key.trim().toUpperCase(), config.communityCode)))) throw new PublicWodError(400, "Este enlace no es válido. Abre el enlace de acceso gratuito que aparece en la descripción de la comunidad.");
    await closeOpenWodCheckout(row);
    // Redemption grants a permanent tool licence; it does not assert WhatsApp membership.
    const updated = await prisma.publicWodProfile.update({ where: { id: row.id }, data: { communityAccessAt: row.communityAccessAt || new Date(), ...(!row.accessEmail ? { accessEmail: input.email.toLowerCase() } : {}) } });
    await touchProfile(row.id); return json(await profileDTO(updated));
  } catch (e) { return failure(e); }
}
