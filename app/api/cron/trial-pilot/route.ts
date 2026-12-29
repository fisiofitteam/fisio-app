import { NextResponse } from "next/server";
import { pilot, notifyWeek, planIfDue } from "@/lib/trial-pilot";
import { mondayAt } from "@/lib/trial-schedule";
import { dispatchDue } from "@/lib/trial-dispatch";
import { attributeTrials } from "@/lib/trial-signals";
import { refreshTrialBulk } from "@/lib/trial-bulk";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;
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
    // Recupera el listado de Zapp una sola vez por día si la copia de la app está desactualizada.
    const activity =
      now.getUTCMinutes() >= 15 && now.getUTCMinutes() < 20
        ? (await refreshTrialBulk(now)).status
        : undefined;
    return NextResponse.json({ checked, planned, attributed, activity });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
