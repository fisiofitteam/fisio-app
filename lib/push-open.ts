import { prisma } from "./prisma";
import { safePushPath, teamPushVisible } from "./push-policy";

// Los IDs internos pueden contener el ID de paciente y caracteres como ":"
// que las versiones instaladas no admiten. El recibo ya es opaco y por dispositivo.
export function teamPushId(receiptId: string) {
  return "push-" + receiptId;
}

export async function teamPushPath(id: string, sessionId: string, professionalId: string) {
  const fallback = "/fisio";
  // Aceptar también IDs directos de avisos enviados antes del cambio.
  if (id.startsWith("push-")) {
    if (!/^push-[a-f0-9]{64}$/.test(id)) return fallback;
    const receipt = await prisma.pushReceipt.findFirst({
      where: { id: id.slice(5), source: "team", device: { sessionId, enabled: true } },
      select: { notificationId: true },
    });
    if (!receipt) return fallback;
    id = receipt.notificationId;
  }
  const [n, pro] = await Promise.all([
    prisma.teamNotification.findUnique({ where: { id }, select: { targetProfessionalId: true, targetRole: true, type: true, actionUrl: true } }),
    prisma.professional.findUnique({ where: { id: professionalId }, select: { id: true, active: true, role: true, notificationPrefs: true } }),
  ]);
  return n && pro && teamPushVisible(n, pro) ? safePushPath(n.actionUrl, fallback) : fallback;
}
