import { NextResponse } from "next/server";
import { checkBuffer } from "@/lib/buffer-publishing";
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
    const result = await checkBuffer();
    return NextResponse.json(result, { status: result.errors ? 503 : 200 });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
