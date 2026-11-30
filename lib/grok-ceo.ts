import { collectGrokRange } from "@/lib/grok-ceo-period";
import { departmentBriefings } from "@/lib/ceo-agents/briefings";
import { bankAggregate } from "@/lib/bank-finance";
import { directionAggregate } from "@/lib/ceo-direction";
import { prisma } from "@/lib/prisma";
import { computeCapacityReport } from "@/lib/capacity";
import { activePatientCondition } from "@/lib/patient-active";
import { completeWindow, numericFields, madridDay } from "@/lib/grok-ceo-contract";

export async function collectGrokPeriod(days: number, back = 0, now = new Date()) {
  const { start, end } = completeWindow(days, back, now);
  return collectGrokRange(start, end);
}
export async function collectGrokSnapshot(now = new Date()) {
  const [yesterday, last7, previous7, last30, previous30, capacity, activeClients, historyRows] = await Promise.all([
    collectGrokPeriod(1, 0, now), collectGrokPeriod(7, 0, now), collectGrokPeriod(7, 7, now),
    collectGrokPeriod(30, 0, now), collectGrokPeriod(30, 30, now),
    computeCapacityReport(), prisma.patient.count({ where: { isTest: false, ...activePatientCondition() } }),
    prisma.ceoReport.findMany({ where: { periodType: "grok_daily", id: { lt: "grok-ceo-" + madridDay(now) } }, orderBy: { id: "desc" }, take: 7, select: { id: true, narrative: true } }),
  ]);
  return {
    reportingPolicy: { cadence: ["weekly", "monthly", "quarterly"], timezone: "Europe/Madrid", dailyPublicationEnabled: false, publisher: "internal_department_engine", legacyReportEndpoint: "acknowledges_without_publishing", note: "Las revisiones se publican desde el motor interno. Este canal de métricas y la coordinación siguen siendo consultivos." },
    version: 1, reportDay: madridDay(now), generatedAt: now.toISOString(), timezone: "Europe/Madrid",
    yesterday, last7, previous7, last30, previous30, activeClients,
    banking: await bankAggregate(),
    direction: await directionAggregate(),
    departments: await departmentBriefings(),
    capacity: numericFields(capacity.summary, ["coaches","assigned","active","paused","capacityTotal","freeTotal","renewsSoonTotal","expectedRenewTotal","saturatedCoaches"]),
    history: historyRows.flatMap(row => {
      try { const n = JSON.parse(row.narrative); return [{ day: row.id.slice(9), actions: n.accionesRecomendadas, decisions: n.decisionesFounder, summary: n.resumenEjecutivo }]; } catch { return []; }
    }),
    definitions: {
      leadsCreated: "Registros CRM creados; no equivale a contactos únicos ni todos los leads de marketing.",
      sales: "Citas por fecha agendada; resultados por fecha de decisión; cierre sobre won+lost; asistencia sobre won+lost+no_show.",
      leadOrigin: "Cohorte por fecha de cita; no mezclar con resultados por fecha de decisión.",
      finance: "income=cobrado, billed=facturado, profit=resultado de caja del periodo; no equivale a saldo bancario.",
      capacity: "Resumen actual del equipo; activeClients incluye activos no asignados.",
      missing: "Saldo bancario y previsión solo según el estado explícito de banking. No disponibles todavía: runway validado, impagos vencidos conciliados, satisfacción y leads cualificados. No inferirlos ni tratarlos como cero.",
    },
  };
}
