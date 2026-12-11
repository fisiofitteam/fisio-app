import { NextRequest } from "next/server";
import { z } from "zod";
import { guidanceData, updateGuidanceState, cardEligible } from "@/lib/public-wod/guidance-server";
import { REVIEW_PROMPT_ID, REVIEW_WORKOUTS } from "@/lib/public-wod/guidance";
import { failure, json, PublicWodError, rateLimit, readJson, requireOrigin, requireProfile } from "@/lib/public-wod/server";
export const dynamic = "force-dynamic";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("seen"), id: z.enum(["welcome", "adaptation", "feedback", "review", REVIEW_PROMPT_ID]) }).strict(),
  z.object({ action: z.literal("review"), answer: z.enum(["better", "same", "worse"]) }).strict(),
]);
export async function GET() {
  try { const row = await requireProfile(); return json(await guidanceData(row.id, row.guidanceJson)); }
  catch (e) { return failure(e); }
}
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req); const row = await requireProfile(); await rateLimit(req, "guidance", 60, 3600, row.id);
    const input = schema.parse(await readJson(req, 2000));
    const current = await guidanceData(row.id, row.guidanceJson);
    const reviewAvailable = current.reviewEnabled && current.progress.completeWorkouts >= REVIEW_WORKOUTS;
    if (input.action === "review") {
      if (!reviewAvailable) throw new PublicWodError(409, "La revisión estará disponible tras seis entrenamientos con el registro del día siguiente completo.");
    } else if (input.id === REVIEW_PROMPT_ID ? !reviewAvailable : !current.cards.some(card => card.id === input.id && cardEligible(card, current.progress, current.state))) {
      throw new PublicWodError(409, "Esta ayuda todavía no está disponible en este momento.");
    }
    const updated = await updateGuidanceState(row.id, state => input.action === "seen"
      ? { ...state, seen: Array.from(new Set([...state.seen, input.id])) }
      : { ...state, seen: Array.from(new Set([...state.seen, REVIEW_PROMPT_ID])), review: { answer: input.answer, answeredAt: new Date().toISOString() } });
    return json(await guidanceData(row.id, updated));
  } catch (e) { return failure(e); }
}
