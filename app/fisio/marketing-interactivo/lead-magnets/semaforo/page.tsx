import Link from "next/link";
import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { canAccessSemaforoPanel, canDeleteSemaforo } from "@/lib/semaforo/access";
import { LEGAL_REVISADO, CAMPAIGN_PARAM_NAME, IG_PARAM_NAME } from "@/lib/semaforo/config";
import { InteractiveMarketingNav } from "@/components/InteractiveMarketingNav";
import { SemaforoPanel } from "@/components/semaforo/SemaforoPanel";
import { parseTipo } from "@/lib/semaforo/tipos";

export const dynamic = "force-dynamic";

/**
 * Panel del Semáforo dentro de Marketing interactivo > Lead magnets. Reutiliza el
 * mismo componente que /fisio/semaforo — solo cambia la envoltura de
 * navegación (InteractiveMarketingNav + breadcrumb). Admite `?tipo=` para abrir
 * directamente en el tab de un tipo concreto (hombro, lumbar, …).
 */
export default async function SemaforoLeadMagnetPage({
  searchParams,
}: {
  searchParams?: { tipo?: string };
}) {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");
  if (!canAccessSemaforoPanel(user.role)) redirect("/fisio");

  const tipoInicial = parseTipo(searchParams?.tipo);

  return (
    <div className="space-y-6">
      <InteractiveMarketingNav active="lead-magnets" user={user} />
      <div className="text-sm text-neutral-500">
        <Link href="/fisio/marketing-interactivo/lead-magnets" className="hover:underline">Lead magnets</Link>
        {" · "}
        <span>🚦 Semáforo</span>
      </div>
      <SemaforoPanel
        canDelete={canDeleteSemaforo(user.role)}
        legalRevisado={LEGAL_REVISADO}
        igParamName={IG_PARAM_NAME}
        campaignParamName={CAMPAIGN_PARAM_NAME}
        tipoInicial={tipoInicial}
        embedded
      />
    </div>
  );
}
