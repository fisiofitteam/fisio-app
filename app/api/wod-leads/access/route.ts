import { randomBytes } from "crypto";
import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hasRole } from "@/lib/auth";
import { stripe } from "@/lib/stripe";
import { WOD_PRICE_CENTS, WOD_PRODUCT } from "@/lib/public-wod/access";
import { getWodAccessConfig } from "@/lib/public-wod/access-server";
import { WOD_ORIGIN } from "@/lib/public-wod/payments";
import { failure, json, newToken, PublicWodError, readJson, requireOrigin, requireWodStaff } from "@/lib/public-wod/server";
export const dynamic = "force-dynamic";
async function requireOwner() { const user = await requireWodStaff(); if (!hasRole(user, "ceo")) throw new PublicWodError(403, "Solo dirección puede configurar el acceso."); return user; }
export async function GET() { try { await requireOwner(); const config = await getWodAccessConfig(); return json({ enabled: config.enabled, trialDays: config.trialDays, communityCode: config.communityCode || "", communityUrl: config.communityUrl, communityLink: config.communityKey ? `${WOD_ORIGIN}/adaptador-wod#comunidad=${config.communityKey}` : "", paymentReady: !!(config.stripePriceId && stripe && process.env.STRIPE_WEBHOOK_SECRET), emailReady: !!process.env.RESEND_API_KEY }); } catch (e) { return failure(e); } }
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); const actor = await requireOwner();
    const input = z.object({ enabled: z.boolean(), trialDays: z.union([z.literal(0), z.literal(7)]).default(0), communityUrl: z.string().url().max(500).refine(value => { const url = new URL(value); return url.protocol === "https:" && url.hostname === "chat.whatsapp.com" && !url.username && !url.password; }) }).strict().parse(await readJson(req));
    const current = await getWodAccessConfig();
    if (!stripe || !process.env.STRIPE_WEBHOOK_SECRET || !process.env.RESEND_API_KEY) throw new PublicWodError(503, "Falta configurar Stripe, su webhook o el envío de emails.");
    let productId = current.stripeProductId, priceId = current.stripePriceId;
    if (!productId) productId = (await stripe.products.create({ name: "Adaptador de WODs · Hombro", description: "Acceso de por vida al adaptador de WODs de hombro de FisioFitCross. Un único pago, sin suscripción.", metadata: { productType: WOD_PRODUCT } }, { idempotencyKey: `${WOD_PRODUCT}:product-v1` })).id;
    if (!priceId) priceId = (await stripe.prices.create({ product: productId, currency: "eur", unit_amount: WOD_PRICE_CENTS, tax_behavior: "inclusive" }, { idempotencyKey: `${WOD_PRODUCT}:price-eur-2700-v1` })).id;
    const price = await stripe.prices.retrieve(priceId);
    if (!price.active || price.currency !== "eur" || price.unit_amount !== WOD_PRICE_CENTS || price.recurring) throw new PublicWodError(409, "El precio de Stripe no coincide con el pago único de 27 €.");
    // Reuse the already configured, signed webhook; keep all existing subscriptions intact.
    const endpoints = await stripe.webhookEndpoints.list({ limit: 100 });
    const endpoint = endpoints.data.find(e => e.url === `${WOD_ORIGIN}/api/webhooks/stripe` && e.status === "enabled");
    if (!endpoint) throw new PublicWodError(503, "No se encuentra el webhook activo de FisioFit en Stripe.");
    if (!endpoint.enabled_events.includes("*")) {
      const events = Array.from(new Set([...endpoint.enabled_events, "checkout.session.completed", "checkout.session.async_payment_succeeded", "charge.refunded", "charge.dispute.created"]));
      await stripe.webhookEndpoints.update(endpoint.id, { enabled_events: events as any });
    }
    const config = { enabled: input.enabled, trialDays: input.trialDays, communityCode: current.communityCode || `HOMBRO-${randomBytes(6).toString("hex").toUpperCase()}`, communityUrl: input.communityUrl, communityKey: current.communityKey || newToken(), stripeProductId: productId, stripePriceId: priceId };
    await prisma.landingConfig.upsert({ where: { id: "public-wod-access" }, create: { id: "public-wod-access", content: JSON.stringify(config), updatedById: actor.id }, update: { content: JSON.stringify(config), updatedById: actor.id } });
    return json({ ok: true });
  } catch (e) { return failure(e); }
}
