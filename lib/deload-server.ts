import { prisma } from "@/lib/prisma";
import { todayForPatient } from "@/lib/patient-dates";
import { computeDeloadState, type DeloadState } from "@/lib/deload-week";

/** Server-only. Call with the authenticated patient's ID or after checking staff access. */
export async function getDeloadState(patientId: string, today?: Date): Promise<DeloadState> {
  const patient = await prisma.patient.findUnique({
    where: { id: patientId },
    select: {
      timezone: true,
      programType: true,
      deloadRecupera: true,
      onboardingStatus: true,
      subscriptionStartDate: true,
      programStartDate: true,
      programEndDate: true,
      renewals: {
        select: { programType: true, status: true, isReservation: true, startDate: true, endDate: true },
      },
      programPauses: {
        select: { startDate: true, endDate: true, actualEndDate: true, status: true },
      },
    },
  });
  return computeDeloadState(patient, today ?? todayForPatient(patient?.timezone));
}
