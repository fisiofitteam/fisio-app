import { NextResponse } from "next/server";
import { pilot, notifyWeek, planIfDue } from "@/lib/trial-pilot";
import { mondayAt } from "@/lib/trial-schedule";
import { dispatchDue } from "@/lib/trial-dispatch";
import { attributeTrials } from "@/lib/trial-signals";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 180;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    process.env.VERCEL_ENV !== "production" ||
    !secret?.trim() ||
    req.headers.get("authorization") !== "Bearer " + secret
  )
    return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const p = await pilot();
    if (!p.config.enabled) return NextResponse.json({ paused: true });
    const now = new Date();
    const checked = await dispatchDue();
    const planned = await planIfDue(now);
    await notifyWeek(mondayAt(now), now);
    const attributed = now.getUTCMinutes() < 5 ? await attributeTrials() : 0;
    return NextResponse.json({ checked, planned, attributed });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
