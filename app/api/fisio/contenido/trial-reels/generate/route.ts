import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { getActiveProfessional } from "@/lib/session";
import { getAiBrief } from "@/lib/ai-brief";
import { readTrialIdeas, trialGeneration, trialPrompt } from "@/lib/trial-hooks";

export const runtime = "nodejs";
export const maxDuration = 90;

function failure(status: number, error: string) {
  return NextResponse.json({ error }, { status });
}

// Solo genera borradores. La selección y el guardado son acciones independientes.
export async function POST(req: Request) {
  const user = await getActiveProfessional();
  if (!user || (user.role !== "ceo" && user.role !== "setter")) {
    return failure(403, "No tienes acceso a la generación de Trial Reels.");
  }
  if (!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
    return failure(415, "Envía el encargo en formato JSON.");
  }
  if (Number(req.headers.get("content-length")) > 65536) {
    return failure(413, "El encargo es demasiado largo.");
  }
  const parsed = trialGeneration.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return failure(400, "Revisa los campos. Indica un tema o problema y pide entre 1 y 10 ganchos.");
  }
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey)
    return failure(503, "La IA de contenido no está configurada. Puedes crear versiones manuales.");

  const input = parsed.data;
  let text: string;
  try {
    const { system, user: prompt } = trialPrompt(input, await getAiBrief());
    const client = new Anthropic({ apiKey, maxRetries: 0, timeout: 75000 });
    const response = await client.messages.create(
      {
        model: "claude-opus-4-7",
        max_tokens: input.mode === "hooks" ? 2200 : 3200,
        system,
        messages: [{ role: "user", content: prompt }],
      },
      { signal: req.signal },
    );
    text = response.content.map((part) => (part.type === "text" ? part.text : "")).join("");
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return failure(429, "La IA ha alcanzado su límite de uso. Vuelve a probar en unos minutos.");
    }
    return failure(502, "No se pudo completar la generación. El borrador original sigue intacto.");
  }
  try {
    const ideas = readTrialIdeas(input, text);
    return NextResponse.json({ ideas }, { headers: { "Cache-Control": "private, no-store" } });
  } catch {
    return failure(
      502,
      "La IA devolvió propuestas incompletas o repetidas. Prueba con un encargo más concreto.",
    );
  }
}
