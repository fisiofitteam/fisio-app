import { NextRequest, NextResponse } from "next/server";
import { founderSession } from "@/lib/grok-ceo-exchange";
import { founderCommercialCases } from "@/lib/ceo-agents/commercial-source";
import { latestClosedPeriod, periodFromStart, reviewWindow, REVIEW_KINDS, type ReviewKind } from "@/lib/ceo-review-periods";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
export async function GET(req: NextRequest) {
  if (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production") return json({ error: "Datos desactivados en previews." }, 403);
  const user = await founderSession(); if (!user) return json({ error: "Forbidden" }, 403);
  const kind = req.nextUrl.searchParams.get("kind") as ReviewKind, start = req.nextUrl.searchParams.get("start") || "";
  if (!REVIEW_KINDS.includes(kind) || !/^\d{4}-\d{2}-\d{2}$/.test(start)) return json({ error: "Periodo inválido." }, 400);
  let period;
  try { period = periodFromStart(kind, start); } catch { return json({ error: "Periodo inválido." }, 400); }
  if (start < "2020-01-01" || start > latestClosedPeriod(kind).startDay) return json({ error: "Elige un periodo cerrado." }, 400);
  const window = reviewWindow(period);
  try { return json({ period, ...await founderCommercialCases(window.start, window.end) }); }
  catch { return json({ error: "No se han podido cargar los análisis comerciales. Reintenta más tarde." }, 503); }
}
