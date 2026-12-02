import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getSessionUser, SESSION_COOKIE } from "@/lib/auth";

export async function pushSession() {
  const user = await getSessionUser();
  if (!user || (user.kind === "professional" && user.pro.impersonating)) return null;
  const token = cookies().get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await prisma.session.findUnique({ where: { token } });
  if (!session || session.expiresAt <= new Date()) return null;
  const ownerId = user.kind === "patient" ? user.patient.id : user.pro.id;
  if ((user.kind === "patient" ? session.patientId : session.professionalId) !== ownerId) return null;
  return { session, user, accountKey: `${user.kind}:${ownerId}` };
}
