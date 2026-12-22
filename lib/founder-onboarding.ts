import type { Patient } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export function isFounder(user: { id: string; role: string }) {
  return user.role === "ceo" && user.id === process.env.GROK_CEO_FOUNDER_ID;
}

// Misma ventana que el bloque de Semana 0 en Pacientes.
export function isWeekZero(p: Pick<Patient,
  "subscriptionStartDate" | "week0CompletedAt" | "onboardingTasks" | "giftsAlreadySent"
>, now = Date.now()) {
  return !!p.subscriptionStartDate && !p.week0CompletedAt &&
    p.onboardingTasks != null && !p.giftsAlreadySent &&
    now - p.subscriptionStartDate.getTime() <= 14 * 86400000;
}

type Seller = { id: string; fullName: string; role: string; extraRoles: string[] };

// El nombre solo sirve para resolver un ID mientras no haya un ID configurado.
// Admite su doble rol (fisio + closer) y evita elegir entre homónimas.
function sofiaId(team: Seller[]) {
  const configured = process.env.SOFIA_CLOSER_ID?.trim();
  if (configured) return team.find(p => p.id === configured)?.id;
  const name = (p: Seller) => p.fullName.trim().normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
  const exact = team.filter(p => /^sofi(?:a)? caliz(?: |$)/.test(name(p)));
  if (exact.length) return exact.length === 1 ? exact[0].id : null;
  const closers = team.filter(p => (p.role === "closer" || p.extraRoles.includes("closer"))
    && /^sofi(?:a)?(?: |$)/.test(name(p)));
  return closers.length === 1 ? closers[0].id : null;
}

// Prevention guarda como closer al autor del enlace al confirmar el pago.
// Consultamos al responsable antes de ese cambio sin alterar la contabilidad.
export async function preventionSaleOwner(leadId: string | null) {
  if (!leadId) return null;
  try {
    const lead = await prisma.lead.findUnique({ where: { id: leadId }, select: { closerId: true } });
    return lead?.closerId ?? null;
  } catch {
    return null;
  }
}

// Llamar tras confirmar el alta, nunca al generar un enlace o recibir una señal.
// No se usa assignedProfessionalId, que identifica al fisio asistencial.
export async function notifyFounderOfSale(
  patient: Pick<Patient, "id" | "fullName" | "programType" | "isTest">,
  sellerId: string | null,
) {
  const founderId = process.env.GROK_CEO_FOUNDER_ID;
  if (!founderId || !sellerId || patient.isTest) return;
  try {
    const team = await prisma.professional.findMany({
      where: { active: true, deletedAt: null },
      select: { id: true, fullName: true, role: true, extraRoles: true },
    });
    if (!team.some(isFounder) || sellerId !== sofiaId(team)) return;

    const id = "ceo_sofia_onboarding:" + patient.id;
    const program = patient.programType ? " · " + patient.programType : "";
    await prisma.teamNotification.createMany({
      data: [{
        id, refKey: id, targetProfessionalId: founderId,
        type: "ceo_sofia_onboarding", title: "Sofía ha cerrado una venta",
        body: patient.fullName + program + " · Nueva alta",
        actionUrl: "/fisio/paciente/" + encodeURIComponent(patient.id) + "/info",
      }],
      // refKey no es único. La PK impide duplicar un aviso o reabrir uno leído.
      skipDuplicates: true,
    });
  } catch {
    // Un problema en la campana no debe bloquear el alta o reintentar el cobro.
    console.error("[founder-onboarding] No se pudo registrar el aviso de alta");
  }
}
