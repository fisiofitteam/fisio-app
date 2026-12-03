export const WOD_PRICE_CENTS = 2700;
export const WOD_TRIAL_DAYS = 7;
export const WOD_PRODUCT = "public-wod-lifetime";
export type WodAccessConfig = { enabled: boolean; trialDays: 0 | 7; communityCode?: string; communityUrl: string; communityKey: string; stripePriceId?: string; stripeProductId?: string };
export type PublicAccessConfig = Pick<WodAccessConfig, "enabled" | "trialDays" | "communityUrl">;
export type AccessProfile = { createdAt: Date; trialStartedAt?: Date | null; communityAccessAt?: Date | null; paidAccessAt?: Date | null };
export function hasPermanentAccess(row: AccessProfile) { return !!(row.communityAccessAt || row.paidAccessAt); }
export function accessState(row: AccessProfile, enabled: boolean, now = new Date(), trialDays: 0 | 7 = 0) {
  const trialEndsAt = new Date((row.trialStartedAt || row.createdAt).getTime() + trialDays * 86400000);
  return { allowed: !enabled || hasPermanentAccess(row) || now < trialEndsAt, permanent: hasPermanentAccess(row), source: row.paidAccessAt ? "purchase" : row.communityAccessAt ? "community" : "trial", trialEndsAt: trialEndsAt.toISOString(), trialDays, enabled };
}
