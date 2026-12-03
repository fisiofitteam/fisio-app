import type Stripe from "stripe";
import { prisma } from "@/lib/prisma";
import { stripe } from "@/lib/stripe";
import { WOD_PRICE_CENTS, WOD_PRODUCT } from "./access";
export const WOD_ORIGIN = "https://app.fisiofitteam.com";
export function isPaidWodSession(session: Stripe.Checkout.Session, profileId: string) {
  return session.metadata?.productType === WOD_PRODUCT && session.metadata.profileId === profileId && session.client_reference_id === profileId && session.mode === "payment" && session.status === "complete" && session.payment_status === "paid" && session.currency === "eur" && session.amount_total === WOD_PRICE_CENTS && !!session.payment_intent;
}
export async function fulfillWodPayment(session: Stripe.Checkout.Session) {
  const profileId = session.metadata?.profileId;
  if (!profileId || !isPaidWodSession(session, profileId) || !stripe) return false;
  const row = await prisma.publicWodProfile.findUnique({ where: { id: profileId } });
  // Only a Checkout Session created by our authenticated endpoint can grant this profile access.
  if (!row || (row.checkoutSessionId !== session.id && row.paidSessionId !== session.id)) return false;
  const paymentId = typeof session.payment_intent === "string" ? session.payment_intent : session.payment_intent!.id;
  if (row.paymentIntentId === paymentId && row.paymentRevokedAt) return false;
  const payment = await stripe.paymentIntents.retrieve(paymentId, { expand: ["latest_charge"] });
  const charge = typeof payment.latest_charge === "object" ? payment.latest_charge : null;
  if (payment.status !== "succeeded" || !charge || charge.refunded || charge.disputed) return false;
  const changed = await prisma.publicWodProfile.updateMany({
    where: { id: profileId, OR: [{ paymentIntentId: null }, { paymentIntentId: { not: paymentId } }, { paymentRevokedAt: null }] },
    data: { paidAccessAt: row.paidAccessAt || new Date(), paidSessionId: session.id, paymentIntentId: paymentId, paymentRevokedAt: null,
      accessEmail: session.customer_details?.email?.trim().toLowerCase() || row.accessEmail },
  });
  return changed.count > 0;
}
export async function revokeWodPayment(paymentId: string) {
  await prisma.publicWodProfile.updateMany({ where: { paymentIntentId: paymentId }, data: { paidAccessAt: null, paymentRevokedAt: new Date() } });
}

// A free activation or profile deletion must not leave a payable Checkout open.
export async function closeOpenWodCheckout(row: { checkoutSessionId?: string | null }) {
  if (!row.checkoutSessionId) return;
  if (!stripe) throw new Error("Stripe unavailable while closing Checkout");
  const session = await stripe.checkout.sessions.retrieve(row.checkoutSessionId);
  if (session.status === "open") await stripe.checkout.sessions.expire(session.id);
}
