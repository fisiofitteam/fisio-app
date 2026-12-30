import { NextResponse } from "next/server";
import { checkSetters } from "@/lib/social-setter";
export const dynamic = "force-dynamic";
export const maxDuration = 240;
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (
    process.env.VERCEL_ENV !== "production" ||
    !secret?.trim() ||
    req.headers.get("authorization") !== "Bearer " + secret
  )
    return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const result = await checkSetters();
    return NextResponse.json(result, { status: result.errors ? 503 : 200 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
