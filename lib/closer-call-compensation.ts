import { prisma } from "@/lib/prisma";
import { moneyCents } from "@/lib/money";

export type CallBonusConfig = {
  callBlockAmount: number;
  callsPerBlock: number;
  callBonusStartMonth: string | null;
};

export function parseCallBonus(input: Record<string, unknown>): CallBonusConfig {
  const amount = Number(input.callBlockAmount ?? 0);
  const size = Number(input.callsPerBlock ?? 0);
  const start = input.callBonusStartMonth || null;
  if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000) {
    throw new Error("El importe por bloque debe ser un número entre 0 y 1.000.000 €.");
  }
  if (!Number.isInteger(size) || size < 0 || size > 100_000 || (amount > 0 && size === 0)) {
    throw new Error("Indica un número entero de llamadas por bloque mayor que cero.");
  }
  if (start !== null && (typeof start !== "string" || !/^20\d{2}-(0[1-9]|1[0-2])$/.test(start))) {
    throw new Error("El mes de inicio del plus debe tener formato AAAA-MM.");
  }
  if (amount > 0 && !start) throw new Error("Indica desde qué mes se aplica el plus por llamadas.");
  return { callBlockAmount: moneyCents(amount) / 100, callsPerBlock: size, callBonusStartMonth: start as string | null };
}

/** Monthly completed blocks; remainder does not carry into the next month. */
export async function getCloserCallBonus(
  professionalId: string, config: CallBonusConfig, start: Date, end: Date, now = new Date(),
) {
  const empty = { eligibleCalls: 0, completedBlocks: 0, remainingCalls: 0, amount: 0, applicable: false };
  const month = start.toISOString().slice(0, 7);
  if (!(config.callBlockAmount > 0) || !(config.callsPerBlock > 0)
    || !config.callBonusStartMonth || month < config.callBonusStartMonth || start > now) return empty;

  // Same lead counted once, by appointment month, never by sale decision date.
  // Pipeline outcomes are the attendance proxy; cancelled/no-show/pending calls
  // and direct-payment placeholder leads must not become payable calls.
  const eligibleCalls = await prisma.lead.count({
    where: {
      closerId: professionalId,
      callScheduledAt: { gte: start, lt: end, lte: now },
      AND: [
        { OR: [{ status: { in: ["won", "lost", "reserved"] } }, { status: "scheduled", inFollowUp: true }] },
        { OR: [{ convertedPatientId: null }, { convertedPatient: { isTest: false } }] },
        { OR: [{ aiSummary: null }, { NOT: { aiSummary: { startsWith: "Alta manual con link de pago Stripe (" } } }] },
      ],
    },
  });
  const completedBlocks = Math.floor(eligibleCalls / config.callsPerBlock);
  return {
    eligibleCalls, completedBlocks, remainingCalls: eligibleCalls % config.callsPerBlock,
    amount: completedBlocks * moneyCents(config.callBlockAmount) / 100, applicable: true,
  };
}
