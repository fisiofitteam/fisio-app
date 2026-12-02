import { createHash, randomUUID } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { pushConfigured, sendNativePush } from "@/lib/push-transport";
import { deliveryRetry, teamPushVisible } from "@/lib/push-policy";

export async function dispatchPush(transport = sendNativePush) {
  const platforms = ["ios", "android"].filter(pushConfigured);
  if (!platforms.length) return { configured: false, sent: 0 };
  const started = Date.now(), now = new Date(), cutoff = new Date(started - 86400_000);
  const stats = { configured: true, sent: 0, failed: 0, skipped: 0 };
  const devices = await prisma.pushDevice.findMany({ where: { enabled: true, platform: { in: platforms }, session: { expiresAt: { gt: now } } }, include: { session: { include: { patient: true, professional: true } } }, orderBy: { lastScannedAt: "asc" }, take: 200 });
  for (const device of devices) {
    if (Date.now() - started > 45_000) break;
    const since = new Date(Math.max(+device.registeredAt, +cutoff));
    const receipts = await prisma.pushReceipt.findMany({ where: { deviceId: device.id, OR: [{ status: { in: ["sent", "skipped", "failed"] } }, { nextAttemptAt: { gt: now } }, { leaseUntil: { gt: now } }] }, select: { notificationId: true } });
    const base = { createdAt: { gte: since }, readAt: null, id: { notIn: receipts.map(r => r.notificationId) } };
    const { patient, professional } = device.session;
    const source = patient ? "patient" : "team";
    const notifications = patient
      ? await prisma.patientNotification.findMany({ where: { ...base, patientId: patient.id, OR: [{ expiresAt: null }, { expiresAt: { gt: now } }] }, orderBy: { createdAt: "asc" }, take: 30 })
      : professional?.active ? await prisma.teamNotification.findMany({ where: { ...base, OR: [{ targetProfessionalId: professional.id }, { targetRole: professional.role, targetProfessionalId: null }] }, orderBy: { createdAt: "asc" }, take: 30 }) : [];
    for (const n of notifications) {
      if (Date.now() - started > 45_000) break;
      const id = createHash("sha256").update(`${device.id}:${source}:${n.id}`).digest("hex");
      await prisma.pushReceipt.upsert({ where: { id }, create: { id, deviceId: device.id, notificationId: n.id, source }, update: {} });
      const lease = randomUUID();
      const claimed = await prisma.pushReceipt.updateMany({ where: { id, status: { in: ["pending", "sending"] }, nextAttemptAt: { lte: new Date() }, OR: [{ leaseUntil: null }, { leaseUntil: { lt: new Date() } }] }, data: { status: "sending", lease, leaseUntil: new Date(Date.now() + 120_000), attempts: { increment: 1 } } });
      if (!claimed.count) continue;
      const current = await prisma.pushDevice.findUnique({ where: { id: device.id }, include: { session: { include: { patient: true, professional: true } } } });
      const row = await prisma.pushReceipt.findUnique({ where: { id } });
      if (!row) continue; // logout cascaded during dispatch
      const liveNotification = source === "patient" ? await prisma.patientNotification.findUnique({ where: { id: n.id } }) : await prisma.teamNotification.findUnique({ where: { id: n.id } });
      const p = current?.session.patient, pro = current?.session.professional;
      const eligible = current?.enabled && current.session.expiresAt > new Date() && liveNotification && liveNotification.createdAt >= current.registeredAt && !liveNotification.readAt &&
        (source === "patient" ? p && "patientId" in liveNotification && liveNotification.patientId === p.id && (!liveNotification.expiresAt || liveNotification.expiresAt > new Date()) && (n.type !== "daily_reminder" || p.dailyReminderEnabled) : pro && "targetRole" in liveNotification && teamPushVisible(liveNotification, pro));
      if (!eligible) { await prisma.pushReceipt.updateMany({ where: { id, lease }, data: { status: "skipped", lease: null, leaseUntil: null } }); stats.skipped++; continue; }
      // Private details remain behind login; no clinical or financial content on the lock screen.
      const result = await transport({ platform: current!.platform, token: current!.token, title: "FisioFit", body: n.type === "daily_reminder" ? "Tienes actividades pendientes para hoy. Abre la app para consultarlas." : "Tienes un nuevo aviso. Abre la app para consultarlo.", data: { notificationId: n.id }, collapseId: id });
      const delay = result.ok ? null : deliveryRetry(result.status, row.attempts);
      await prisma.pushReceipt.updateMany({ where: { id, lease }, data: { status: result.ok ? "sent" : delay === null ? "failed" : "pending", lease: null, leaseUntil: null, nextAttemptAt: new Date(Date.now() + (delay ?? 0)), lastError: result.ok ? null : result.reason } });
      if (result.ok) stats.sent++; else stats.failed++;
      if (result.status === 410 || result.reason === "Unregistered") await prisma.pushDevice.updateMany({ where: { id: device.id, token: current!.token }, data: { enabled: false } });
    }
    await prisma.pushDevice.updateMany({ where: { id: device.id }, data: { lastScannedAt: new Date() } });
  }
  await prisma.pushReceipt.deleteMany({ where: { createdAt: { lt: new Date(Date.now() - 7 * 86400_000) } } });
  return stats;
}
