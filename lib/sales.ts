import { prisma } from "./prisma";
import { getFinanceLedger } from "./finance-ledger";

export type SalesMetrics = {
  scheduled: number;       // total que se programaron en el período (vivos o muertos)
  totalCalls: number;      // llamadas realizadas (won + lost + no_show)
  won: number;
  lost: number;
  cancelled: number;
  no_show: number;
  closeRate: number | null;  // won / (won + lost) en %
  showUpRate: number | null; // (won + lost) / (won + lost + no_show) en %
  // Extendido
  wonByProgram: { RECUPERA: number; CONSOLIDA: number; ADVANCE: number; NONE: number };
  revenue: number;          // facturación total del período (suma importes)
  ticketAvg: number | null; // ticket medio
};

// Métricas del período:
//   - `scheduled`: llamadas cuya FECHA DE CITA (callScheduledAt) cae en el rango.
//     Refleja la actividad del calendario del closer en ese período.
//   - `won/lost/cancelled/no_show`: leads DECIDIDOS en el rango (decidedAt).
//     Esto permite que un lead agendado para un mes y cerrado en otro (p.ej. tras
//     follow-up) impacte en el período de cierre, no en el de la llamada original.
//   - `revenue`: facturación contractual de altas confirmadas en el período,
//     por fecha de confirmación del contrato. Las cuotas posteriores son recaudado.
//     Esta fecha puede diferir de la decisión del lead usada para won/lost.
export async function calculateSalesMetrics(
  start: Date,
  end: Date,
  closerId?: string
): Promise<SalesMetrics> {
  const baseWhere = closerId ? { closerId } : {};

  // ── A) Llamadas que TENÍAN cita en el período (cualquier estado) ─────────
  const scheduled = await prisma.lead.count({
    where: { ...baseWhere, callScheduledAt: { gte: start, lte: end } },
  });

  // ── B) Leads decididos (cerrados) en el período ───────────────────────────
  const decided = await prisma.lead.findMany({
    where: {
      ...baseWhere,
      decidedAt: { gte: start, lte: end },
      status: { in: ["won", "lost", "cancelled", "no_show"] },
    },
    include: {
      convertedPatient: { select: { id: true, programType: true } },
    },
  });

  let won = 0, lost = 0, cancelled = 0, no_show = 0;
  const wonByProgram = { RECUPERA: 0, CONSOLIDA: 0, ADVANCE: 0, NONE: 0 };

  for (const l of decided) {
    if (l.status === "won") {
      won++;
      const prog = l.convertedPatient?.programType ?? "NONE";
      if (prog === "RECUPERA" || prog === "CONSOLIDA" || prog === "ADVANCE") {
        wonByProgram[prog]++;
      } else {
        wonByProgram.NONE++;
      }
    }
    else if (l.status === "lost") lost++;
    else if (l.status === "cancelled") cancelled++;
    else if (l.status === "no_show") no_show++;
  }

  const totalCalls = won + lost + no_show;
  const closeRate = won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null;
  const showUpRate = totalCalls > 0 ? Math.round(((won + lost) / totalCalls) * 100) : null;

  // Contractual billing is recognized once, rather than summing later cash installments.
  const ledger = await getFinanceLedger(start, end);
  const billedSales = ledger.billedEntries.filter((entry) => entry.type === "income_new"
    && (!closerId || entry.professionalId === closerId));
  const revenue = billedSales.reduce((sum, entry) => sum + entry.amount, 0);
  const ticketAvg = billedSales.length > 0 ? Math.round(revenue / billedSales.length) : null;

  return {
    scheduled, totalCalls, won, lost, cancelled, no_show,
    closeRate, showUpRate,
    wonByProgram, revenue, ticketAvg,
  };
}

// ── Métricas por ORIGEN del lead (IA vs Setter) ─────────────────────────────
// Volumen (cuántos leads agendados por cada origen) y tasa de cierre (won/(won+lost)).
// Filtro principal por callScheduledAt en el período (cuándo entraron al pipeline).
export type LeadOriginMetrics = {
  aiCount: number;
  setterCount: number;
  total: number;
  aiPct: number | null;       // % del volumen total
  setterPct: number | null;
  aiWon: number;
  aiLost: number;
  aiNoShow: number;
  setterWon: number;
  setterLost: number;
  setterNoShow: number;
  aiCloseRate: number | null;     // won / (won+lost) %
  setterCloseRate: number | null;
  aiNoShowRate: number | null;    // no_show / (won+lost+no_show) %
  setterNoShowRate: number | null;
};

export async function calculateLeadOriginMetrics(
  start: Date,
  end: Date,
  closerId?: string
): Promise<LeadOriginMetrics> {
  const where: any = { callScheduledAt: { gte: start, lte: end } };
  if (closerId) where.closerId = closerId;

  const leads = await prisma.lead.findMany({
    where,
    select: { aiScheduled: true, status: true },
  });

  let aiCount = 0, aiWon = 0, aiLost = 0, aiNoShow = 0;
  let setterCount = 0, setterWon = 0, setterLost = 0, setterNoShow = 0;
  for (const l of leads) {
    if (l.aiScheduled) {
      aiCount++;
      if (l.status === "won") aiWon++;
      else if (l.status === "lost") aiLost++;
      else if (l.status === "no_show") aiNoShow++;
    } else {
      setterCount++;
      if (l.status === "won") setterWon++;
      else if (l.status === "lost") setterLost++;
      else if (l.status === "no_show") setterNoShow++;
    }
  }
  const total = aiCount + setterCount;
  const pct = (n: number) => total > 0 ? Math.round((n / total) * 100) : null;
  const closeRate = (won: number, lost: number) =>
    won + lost > 0 ? Math.round((won / (won + lost)) * 100) : null;
  // No-show: del total de llamadas decididas (won+lost+no_show), cuántas no acudieron
  const noShowRate = (won: number, lost: number, ns: number) =>
    won + lost + ns > 0 ? Math.round((ns / (won + lost + ns)) * 100) : null;

  return {
    aiCount, setterCount, total,
    aiPct: pct(aiCount), setterPct: pct(setterCount),
    aiWon, aiLost, aiNoShow,
    setterWon, setterLost, setterNoShow,
    aiCloseRate: closeRate(aiWon, aiLost),
    setterCloseRate: closeRate(setterWon, setterLost),
    aiNoShowRate: noShowRate(aiWon, aiLost, aiNoShow),
    setterNoShowRate: noShowRate(setterWon, setterLost, setterNoShow),
  };
}

export type CloserBreakdown = {
  id: string;
  fullName: string;
  role: string;
} & SalesMetrics;

export async function calculateSalesByCloser(start: Date, end: Date): Promise<CloserBreakdown[]> {
  const closers = await prisma.professional.findMany({
    where: {
      active: true,
      deletedAt: null,
      OR: [
        { role: { in: ["ceo", "closer"] } },
        { extraRoles: { hasSome: ["ceo", "closer"] } },
      ],
    },
    select: { id: true, fullName: true, role: true },
    orderBy: { fullName: "asc" },
  });

  return Promise.all(
    closers.map(async (c) => {
      const m = await calculateSalesMetrics(start, end, c.id);
      return { id: c.id, fullName: c.fullName, role: c.role, ...m };
    })
  );
}
