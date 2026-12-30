import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { pushSession } from "@/lib/push-session";
import { teamPushPath } from "@/lib/push-open";

export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  const auth = await pushSession();
  let path = "/";
  if (auth?.user.kind === "patient") {
    const patientId = auth.user.patient.id;
    path = `/paciente/${patientId}`;
    const n = await prisma.patientNotification.findFirst({ where: { id: req.nextUrl.searchParams.get("id") || "", patientId } });
    if (n?.type === "daily_reminder") path += "/sesion-hoy";
  } else if (auth?.user.kind === "professional") {
    path = await teamPushPath(req.nextUrl.searchParams.get("id") || "", auth.session.id, auth.user.pro.id);
  }
  const res = NextResponse.redirect(new URL(path, req.nextUrl.origin));
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
