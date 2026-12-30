import type { NextRequest } from "next/server";
import { youtubeConnect } from "@/lib/setter-oauth";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  return youtubeConnect(req);
}
