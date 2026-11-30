import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { authorizeGrok, madridDay } from "@/lib/grok-ceo-contract";
import { mondayForDay, weeklyStrategySchema } from "@/lib/grok-ceo-weekly";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
const items = z.array(z.string().trim().min(1).max(700)).max(6);
const schema = z.object({
  reportDay: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  resumenEjecutivo: z.string().trim().min(1).max(1800),
  luces: items, sombras: items, accionesRecomendadas: items.max(3),
  alertas: items, tendencias: items, seguimiento: items,
  decisionesFounder: items.max(3),
  weeklyStrategy: weeklyStrategySchema.optional(),
}).strict();
export async function POST(req: NextRequest) {
  if (!authorizeGrok(req.headers.get("authorization"), process.env.GROK_CEO_WRITE_TOKEN))
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return NextResponse.json({ error: "JSON required" }, { status: 415 });
  const raw = await req.text();
  if (Buffer.byteLength(raw) > 24000) return NextResponse.json({ error: "Too large" }, { status: 413 });
  let parsed: ReturnType<typeof schema.safeParse>;
  try { parsed = schema.safeParse(JSON.parse(raw)); } catch { return NextResponse.json({ error: "Invalid JSON" }, { status: 400 }); }
  if (!parsed.success || parsed.data.reportDay !== madridDay())
    return NextResponse.json({ error: "Invalid report or date" }, { status: 400 });
  if (parsed.data.weeklyStrategy && mondayForDay(parsed.data.reportDay) !== parsed.data.reportDay)
    return NextResponse.json({ error: "Weekly strategy is accepted on Mondays only" }, { status: 400 });
  const founderId = process.env.GROK_CEO_FOUNDER_ID;
  if (!founderId) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  try {
    const founder = await prisma.professional.findFirst({ where: { id: founderId, role: "ceo", active: true }, select: { id: true } });
    if (!founder) return NextResponse.json({ error: "Not configured" }, { status: 503 });
    // The founder replaced daily publication with calendar reviews. Acknowledge legacy
    // deliveries without a daily report or notification; keep authentication and the
    // read/exchange channels intact. Only the internal engine publishes the new reviews.
    return NextResponse.json({ ok: true, published: false, reason: "daily_publication_retired", cadence: ["weekly", "monthly", "quarterly"], publisher: "internal_department_engine" });
  } catch (e: unknown) {
    return NextResponse.json({ error: "Report unavailable" }, { status: 503 });
  }
}
