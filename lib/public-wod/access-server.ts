import { timingSafeEqual } from "crypto";
import { prisma } from "@/lib/prisma";
import { accessState, type WodAccessConfig } from "./access";
// The private community key is never included in the public configuration or page HTML.
export async function getWodAccessConfig(): Promise<WodAccessConfig> {
  const row = await prisma.landingConfig.findUnique({ where: { id: "public-wod-access" } });
  if (!row) return { enabled: false, trialDays: 0, communityUrl: "", communityKey: "" };
  const config = JSON.parse(row.content);
  if (typeof config.enabled !== "boolean" || typeof config.communityKey !== "string" || typeof config.communityUrl !== "string") throw new Error("Invalid WOD access configuration");
  return { ...config, trialDays: config.trialDays === 7 ? 7 : 0 };
}
export function validCommunityKey(input: string, key: string) {
  const a = Buffer.from(input), b = Buffer.from(key);
  return b.length >= 12 && a.length === b.length && timingSafeEqual(a, b);
}
export async function canAdaptWod(row: Parameters<typeof accessState>[0]) { const config = await getWodAccessConfig(); return accessState(row, config.enabled, new Date(), config.trialDays).allowed; }
