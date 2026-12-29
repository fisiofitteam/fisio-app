import { TrialExamples } from "@/components/TrialExamples";
import { Suspense } from "react";
import { latestTrialPreview } from "@/lib/trial-preview";
import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { ContentNav } from "@/components/ContentNav";
import { TrialPilotPanel } from "@/components/TrialPilotPanel";
import { dashboard } from "@/lib/trial-pilot";
export const dynamic = "force-dynamic";

async function Preview() {
  const key = await latestTrialPreview();
  if (!key) return null;
  return (
    <section
      className="mb-4 flex items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-3 sm:gap-6 sm:p-4"
      aria-labelledby="format-sample"
    >
      <video
        aria-label="Muestra de formato"
        className="aspect-[9/16] max-h-[410px] w-[42%] max-w-[220px] shrink-0 rounded-xl bg-black object-contain sm:w-48"
        controls
        preload="metadata"
        playsInline
        src={`/api/fisio/contenido/trial-reels/pilot/preview/${key}`}
      />
      <div className="min-w-0">
        <h2 id="format-sample" className="font-semibold leading-tight text-neutral-900">
          Muestra de formato
        </h2>
        <p className="mt-1 max-w-xs text-xs leading-relaxed text-neutral-600 sm:text-sm">
          Solo para revisión. Queda fuera del lote y no se puede publicar.
        </p>
      </div>
    </section>
  );
}

export default async function Page({ searchParams }: { searchParams: { week?: string } }) {
  const who = await getActiveProfessional();
  if (who?.role !== "ceo") redirect("/fisio/contenido/trial-reels");
  return (
    <main className="min-w-0">
      <ContentNav active="trials" role={who.role} />
      <details className="mb-3">
        <summary className="cursor-pointer text-sm text-neutral-500">Ver muestra de dominadas</summary>
        <Suspense fallback={null}>
          <Preview />
        </Suspense>
      </details>
      <div className="mb-4" id="referencias">
        <TrialExamples />
      </div>
      <TrialPilotPanel initial={await dashboard(searchParams.week)} />
    </main>
  );
}
