import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { contentMetrics, metricPeriod } from "@/lib/content-metrics-summary";
import { ContentNav } from "@/components/ContentNav";
import { MetricsView } from "@/components/MetricsView";
import { MarketerAiPanel } from "@/components/MarketerAiPanel";
import { SyncMetricsButton } from "@/components/SyncMetricsButton";

export default async function MetricsPage({
  searchParams,
}: {
  searchParams: { range?: string; from?: string; to?: string; zone?: string; type?: string; formats?: string };
}) {
  const user = await getActiveProfessional();
  if (!user || (user.role !== "ceo" && user.role !== "setter")) redirect("/fisio");

  const period = metricPeriod(searchParams.range, searchParams.from, searchParams.to);
  const zoneFilter = searchParams.zone || "all";
  const typeFilter = searchParams.type || "all";
  const formatsFilter = typeof searchParams.formats === "string" ? searchParams.formats.split(",").filter(Boolean) : [];
  const formats = formatsFilter.map(f => f === "_empty" ? "" : f);

  const [pieces, leadMagnets] = await Promise.all([
    prisma.contentPiece.findMany({
      where: {
        status: "published",
        ...(formats.length ? { format: { in: formats } } : {}),
        week: {
          startDate: period.weekStart,
          ...(zoneFilter !== "all" ? { bodyZone: zoneFilter } : {}),
          ...(typeFilter !== "all" ? { weekType: typeFilter } : {}),
        },
      },
      select: {
        id: true, dayOfWeek: true, status: true, format: true, hook: true,
        metricsReach: true, metricsSaves: true, metricsShares: true, metricsComments: true,
        metricsDmKeyword: true, metricsConversions: true,
        week: { select: {
          id: true, year: true, weekNumber: true, centralTheme: true, bodyZone: true,
          weekType: true, kpiName: true, kpiTarget: true, startDate: true,
        } },
      },
    }),
    prisma.leadMagnet.findMany({ orderBy: [{ active: "desc" }, { lastPromotedAt: "desc" }] }),
  ]);

  const report = contentMetrics(pieces, period, formats.length > 0);
  const lmRows = leadMagnets.map(lm => ({
    id: lm.id, name: lm.name, keyword: lm.keyword, active: lm.active,
    lastPromotedAt: lm.lastPromotedAt?.toISOString() ?? null,
  }));

  return (
    <main>
      <ContentNav active="metrics" role={user.role} />
      <div className="mb-3">
        <SyncMetricsButton />
        <p className="text-[10px] text-neutral-400 mt-1">
          Instagram actualiza las interacciones a diario. Registra los mensajes y ventas en la ficha de cada pieza.
        </p>
      </div>

      <MarketerAiPanel context={{
        ...report,
        rangeLabel: period.label,
        leadMagnets: lmRows.map(lm => ({ ...lm, keyword: lm.keyword ?? "" })),
      }} />
      <MetricsView
        key={`${period.range}/${period.start}/${period.end}`}
        {...report}
        range={period.range}
        rangeLabel={period.label}
        from={period.range === "custom" ? searchParams.from! : ""}
        to={period.range === "custom" ? searchParams.to! : ""}
        zoneFilter={zoneFilter}
        typeFilter={typeFilter}
        formatsFilter={formatsFilter}
        leadMagnets={lmRows}
      />
    </main>
  );
}
