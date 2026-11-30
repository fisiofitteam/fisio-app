import { allFacts, type Evidence } from "./contract";
import type { ReviewPeriod } from "@/lib/ceo-review-periods";
const flowKeys: Record<string, string> = { income30: "periodIncome", billed30: "periodBilled", expense30: "periodExpense", validatedBankExpense30: "periodValidatedBankExpense", cashResult30: "periodCashResult", teamPaid30: "periodTeamPaid", won30: "periodWon", lost30: "periodLost", closeRate30: "periodCloseRate", scheduled30: "periodScheduled", noShow30: "periodNoShow", showUpRate30: "periodShowUpRate", leads30: "periodLeads", renewed30: "periodRenewed", lostRenewals30: "periodLostRenewals", renewalRate30: "periodRenewalRate", previousCloseRate30: "previous_periodCloseRate", previousLeads30: "previous_periodLeads", deviation_previousCloseRate30: "deviation_periodCloseRate" };
/** Do not relabel rolling 30-day objectives as weekly/monthly/quarterly targets. */
export function calendarEvidence(source: Evidence, review: ReviewPeriod): Evidence {
  const evidence = structuredClone(source);
  evidence.review = review;
  if (evidence.tools.objectives) {
    evidence.tools.objectives.facts = evidence.tools.objectives.facts.filter(f => /^(target|deviation)_(cash|forecast30)$/.test(f.key));
    evidence.tools.objectives.limitations.push("Los objetivos móviles de 30 días no se comparan con este cierre natural. No hay objetivos de este periodo configurados; los objetivos de caja siguen siendo referencia actual.");
  }
  for (const f of allFacts(evidence)) {
    f.key = flowKeys[f.key] || (f.key.startsWith("previous_") && flowKeys[f.key.slice(9)] ? "previous_" + flowKeys[f.key.slice(9)] : f.key);
  }
  for (const tool of Object.values(evidence.tools)) {
    if (!tool) continue;
    const original = [...tool.facts];
    for (const f of original.filter(f => f.key.startsWith("period"))) {
      const previous = original.find(p => p.key === "previous_" + f.key);
      if (previous?.value != null && f.value != null && previous.unit === f.unit && !tool.facts.some(p => p.key === "deviation_" + f.key))
        tool.facts.push({ ...f, key: "deviation_" + f.key, label: "Cambio · " + f.label, value: f.value - previous.value, definition: "Diferencia frente al periodo natural anterior; las tasas se comparan en puntos porcentuales, no variación relativa." });
    }
  }
  return evidence;
}
