import { prisma } from "@/lib/prisma";
import { calculateSalesMetrics, calculateLeadOriginMetrics } from "@/lib/sales";
import { calculateFinanceSummary } from "@/lib/finance";
import { getRenewalActivityInPeriod } from "@/lib/renewals";
import { numericFields } from "@/lib/grok-ceo-contract";
export async function collectGrokRange(start: Date, end: Date) {
  const [sales, leadOrigin, finance, renewals, leadsCreated] = await Promise.all([
    calculateSalesMetrics(start, end),
    calculateLeadOriginMetrics(start, end),
    calculateFinanceSummary(start, end),
    getRenewalActivityInPeriod(start, end),
    prisma.lead.count({ where: { createdAt: { gte: start, lte: end } } }),
  ]);
  const renewed = renewals.filter(r => r.outcome === "renewed").length;
  const lost = renewals.filter(r => r.outcome === "lost").length;
  return {
    start: start.toISOString(), end: end.toISOString(),
    leadsCreated,
    sales: { ...numericFields(sales, ["scheduled","won","lost","cancelled","no_show","closeRate","showUpRate","revenue","ticketAvg"]), closeRate: sales.won + sales.lost ? sales.closeRate : null, showUpRate: sales.won + sales.lost + sales.no_show ? sales.showUpRate : null },
    leadOrigin: numericFields(leadOrigin, ["aiCount","setterCount","total","aiCloseRate","setterCloseRate","aiNoShowRate","setterNoShowRate"]),
    finance: numericFields(finance, ["income","expense","profit","profitPct","billed","incomeNew","incomeRenewal","incomeOther","billedNew","billedRenewal"]),
    renewals: { renewed, lost, renewalRate: renewed + lost ? Math.round(100 * renewed / (renewed + lost)) : null },
  };
}
