import { CeoAgentWorkspace } from "@/components/CeoAgentWorkspace";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { CeoReportsClient } from "@/components/CeoReportsClient";

export const dynamic = "force-dynamic";

export default async function CeoReportPage({ searchParams }: { searchParams: { report?: string } }) {
  const user = await getActiveProfessional();
  if (!user || user.role !== "ceo") {
    redirect("/fisio");
  }

  const reports = await (prisma as any).ceoReport.findMany({
    orderBy: { periodStart: "desc" },
    take: 40,
    select: {
      id: true,
      periodType: true,
      periodStart: true,
      periodEnd: true,
      periodLabel: true,
      generatedAt: true,
    },
  });

  const initialList = reports.map((r: any) => ({
    id: r.id,
    periodType: r.periodType,
    periodStart: r.periodStart.toISOString(),
    periodEnd: r.periodEnd.toISOString(),
    periodLabel: r.periodLabel,
    generatedAt: r.generatedAt.toISOString(),
  }));

  return <div className="space-y-5">
    <header><h2 className="text-xl font-semibold">Archivo y departamentos</h2>
      <p className="text-sm text-neutral-500 mt-1">Histórico conservado y análisis de apoyo. Las revisiones actuales están en el inicio de CEO IA.</p></header>
    {user.id === process.env.GROK_CEO_FOUNDER_ID && <details><summary className="cursor-pointer text-sm font-medium">Ver informes de los departamentos</summary><div className="mt-4"><CeoAgentWorkspace mode="reports" /></div></details>}
    <details open={!!searchParams.report}><summary className="cursor-pointer text-sm font-medium">Consultar informes del sistema anterior</summary><div className="mt-4"><CeoReportsClient initial={initialList} isFounder={user.id === process.env.GROK_CEO_FOUNDER_ID} /></div></details>
  </div>;
}
