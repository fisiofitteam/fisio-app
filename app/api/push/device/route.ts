import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { pushSession } from "@/lib/push-session";
import { validPushToken } from "@/lib/push-policy";
import { pushConfigured } from "@/lib/push-transport";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const response = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function GET(req: NextRequest) {
  const auth = await pushSession();
  if (!auth) return response({ error: "Inicia sesión con tu propia cuenta." }, 401);
  const platform = req.nextUrl.searchParams.get("platform") ?? "ios";
  const device = await prisma.pushDevice.findFirst({ where: { sessionId: auth.session.id, platform } });
  return response({ accountKey: auth.accountKey, enabled: device?.enabled ?? false, available: pushConfigured(platform) });
}

export async function POST(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin) return response({ error: "Origen no permitido." }, 403);
  const auth = await pushSession();
  if (!auth) return response({ error: "Inicia sesión con tu propia cuenta." }, 401);
  const data = await req.json().catch(() => null);
  const platform = data?.platform ?? "ios";
  if (data?.accountKey !== auth.accountKey || !validPushToken(data?.token, platform)) return response({ error: "Dispositivo no válido." }, 400);
  const token = platform === "ios" ? data.token.toLowerCase() : data.token;
  await prisma.$transaction(async tx => {
    const old = await tx.pushDevice.findUnique({ where: { token } });
    // A changed login must never inherit delivery records or earlier notifications.
    if (old && (old.sessionId !== auth.session.id || old.platform !== platform)) await tx.pushDevice.delete({ where: { id: old.id } });
    await tx.pushDevice.upsert({ where: { token }, create: { token, platform, sessionId: auth.session.id }, update: { enabled: true, ...(old?.enabled === false ? { registeredAt: new Date() } : {}) } });
    // Retire legacy patient tokens so two senders cannot deliver the same alert.
    await tx.patientPushToken.updateMany({ where: { token }, data: { active: false } });
  });
  return response({ ok: true });
}

export async function DELETE(req: NextRequest) {
  if (req.headers.get("origin") !== req.nextUrl.origin) return response({ error: "Origen no permitido." }, 403);
  const auth = await pushSession();
  if (!auth) return response({ error: "No autorizado." }, 401);
  await prisma.pushDevice.updateMany({ where: { sessionId: auth.session.id }, data: { enabled: false } });
  return response({ ok: true });
}
