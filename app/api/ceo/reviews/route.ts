import { NextResponse } from "next/server";
import { founderSession } from "@/lib/grok-ceo-exchange";
import { agentEngine } from "@/lib/ceo-agents/engine";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export async function GET() {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return json({ error: "Revisiones desactivadas en previews." }, 403);
  const user = await founderSession(); if (!user) return json({ error: "Forbidden" }, 403);
  try { return json(await agentEngine.reviews(user.id)); }
  catch { return json({ error: "No se han podido cargar las revisiones." }, 503); }
}
