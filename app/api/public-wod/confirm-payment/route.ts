import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { fulfillWodPayment } from "@/lib/public-wod/payments";
import { failure, json, PublicWodError, profileDTO, rateLimit, readJson, requireOrigin, requireProfile } from "@/lib/public-wod/server";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); const row = await requireProfile(); await rateLimit(req, "confirm-payment", 20, 3600, row.id);
    const input = z.object({ sessionId: z.string().regex(/^cs_[A-Za-z0-9_]+$/).max(200).optional() }).strict().parse(await readJson(req));
    const sessionId = input.sessionId || row.checkoutSessionId;
    if (!stripe || !sessionId || ![row.checkoutSessionId, row.paidSessionId].includes(sessionId)) throw new PublicWodError(400, "No encontramos un pago asociado a este perfil.");
    const session = await stripe.checkout.sessions.retrieve(sessionId);
    if (session.metadata?.profileId !== row.id) throw new PublicWodError(403, "Este pago corresponde a otro perfil.");
    const paid = await fulfillWodPayment(session);
    return json({ paid, profile: await profileDTO((await prisma.publicWodProfile.findUnique({ where: { id: row.id } }))!) });
  } catch (e) { return failure(e); }
}
