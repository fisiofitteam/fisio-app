import { prisma } from "@/lib/prisma";
import { cardEligible, completedFeedback, DEFAULT_GUIDANCE, guidanceConfigSchema, parseGuidanceState, REVIEW_WORKOUTS, type GuidanceData, type GuidanceState } from "./guidance";

export const GUIDANCE_CONFIG_ID = "public-wod-guidance";
export async function getGuidanceConfig() {
  const row = await prisma.landingConfig.findUnique({ where: { id: GUIDANCE_CONFIG_ID } });
  if (!row) return guidanceConfigSchema.parse(DEFAULT_GUIDANCE);
  return guidanceConfigSchema.parse(JSON.parse(row.content));
}
export async function getGuidanceProgress(profileId: string) {
  const progress = { hasAdaptation: false, hasFeedback: false, completeWorkouts: 0 };
  let cursor: string | undefined;
  // Count distinct saved workouts, across all history pages; edits never add a workout.
  // Stop as soon as the single six-workout checkpoint is satisfied.
  while (true) {
    const rows = await prisma.publicWodEntry.findMany({ where: { profileId }, select: { id: true, completedAt: true, feedbackJson: true, resultJson: true }, orderBy: { id: "asc" }, take: 100, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}) });
    for (const row of rows) {
      let gate: string | undefined;
      try { gate = JSON.parse(row.resultJson).gate; } catch { continue; }
      if (gate !== "none") continue;
      progress.hasAdaptation = true;
      const status = completedFeedback(row.feedbackJson, row.completedAt);
      progress.hasFeedback ||= status.hasFeedback;
      if (status.complete) progress.completeWorkouts++;
      if (progress.completeWorkouts >= REVIEW_WORKOUTS) return progress;
    }
    if (rows.length < 100) return progress;
    cursor = rows[rows.length - 1].id;
  }
}
export async function guidanceData(profileId: string, stateJson: string): Promise<GuidanceData> {
  const [config, progress] = await Promise.all([getGuidanceConfig(), getGuidanceProgress(profileId)]);
  const cards = config.cards.filter(card => card.enabled);
  return { cards, progress, state: parseGuidanceState(stateJson), reviewEnabled: cards.some(card => card.trigger === "review") };
}
export async function updateGuidanceState(profileId: string, change: (state: GuidanceState) => GuidanceState) {
  // Optimistic comparison preserves simultaneous dismissals/answers on two devices.
  for (let attempt = 0; attempt < 4; attempt++) {
    const row = await prisma.publicWodProfile.findUnique({ where: { id: profileId }, select: { guidanceJson: true } });
    if (!row) throw new Error("Missing public profile");
    const next = change(parseGuidanceState(row.guidanceJson));
    const result = await prisma.publicWodProfile.updateMany({ where: { id: profileId, guidanceJson: row.guidanceJson }, data: { guidanceJson: JSON.stringify(next) } });
    if (result.count) return JSON.stringify(next);
  }
  throw new Error("Concurrent guidance update");
}
export { cardEligible };
