import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { getWodAccessConfig } from "@/lib/public-wod/access-server";
import { hasPermanentAccess, WOD_PRODUCT } from "@/lib/public-wod/access";
import { WOD_ORIGIN } from "@/lib/public-wod/payments";
import { clinicalGate } from "@/lib/public-wod/engine";
import { profileSchema } from "@/lib/public-wod/contracts";
import { failure, json, PublicWodError, rateLimit, requireOrigin, requireProfile } from "@/lib/public-wod/server";
export const dynamic = "force-dynamic";
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); const row = await requireProfile(); await rateLimit(req, "checkout", 10, 3600, row.id);
    if (hasPermanentAccess(row)) return json({ active: true });
    if (clinicalGate(profileSchema.parse(JSON.parse(row.profileJson)), "none").gate !== "none") throw new PublicWodError(409, "Revisa la pausa de entrenamiento o las señales de alarma indicadas en tu perfil antes de comprar.");
    const config = await getWodAccessConfig();
    if (!config.enabled || !config.stripePriceId || !stripe || !process.env.STRIPE_WEBHOOK_SECRET) throw new PublicWodError(503, "La compra todavía no está disponible. Inténtalo más tarde.");
    if (row.checkoutSessionId) {
      const existing = await stripe.checkout.sessions.retrieve(row.checkoutSessionId);
      if (existing.status === "open" && existing.url) return json({ url: existing.url });
      if (existing.payment_status === "paid" && !row.paymentRevokedAt) return json({ confirmSession: existing.id });
    }
    const session = await stripe.checkout.sessions.create({
      mode: "payment", adaptive_pricing: { enabled: false }, locale: "es", payment_method_types: ["card"], line_items: [{ price: config.stripePriceId, quantity: 1 }],
      client_reference_id: row.id, metadata: { productType: WOD_PRODUCT, profileId: row.id },
      payment_intent_data: { metadata: { productType: WOD_PRODUCT, profileId: row.id } },
      success_url: `${WOD_ORIGIN}/adaptador-wod?pago={CHECKOUT_SESSION_ID}`, cancel_url: `${WOD_ORIGIN}/adaptador-wod?compra=cancelada`,
      custom_text: { submit: { message: "Pago único de 27 €. Acceso permanente al adaptador de WODs de hombro. Sin suscripción. Condiciones: https://app.fisiofitteam.com/adaptador-wod/condiciones" } },
      ...(row.accessEmail ? { customer_email: row.accessEmail } : {}),
    }, { idempotencyKey: `public-wod:${row.id}:${row.checkoutSessionId || "first"}:${Math.floor(Date.now() / 1800000)}` });
    await prisma.publicWodProfile.update({ where: { id: row.id }, data: { checkoutSessionId: session.id } });
    return json({ url: session.url });
  } catch (e) { return failure(e); }
}
