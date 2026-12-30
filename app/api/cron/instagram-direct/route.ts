import { NextResponse } from "next/server";
import { runInstagram } from "@/lib/instagram-run";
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
    const result = await runInstagram();
    return NextResponse.json(result, { status: result.errors ? 503 : 200 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
