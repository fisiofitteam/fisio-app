import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { ContentNav } from "@/components/ContentNav";
import { TrialPilotPanel } from "@/components/TrialPilotPanel";
import { dashboard } from "@/lib/trial-pilot";
export const dynamic = "force-dynamic";
export default async function Page({ searchParams }: { searchParams: { week?: string } }) {
  const who = await getActiveProfessional();
  if (who?.role !== "ceo") redirect("/fisio/contenido/trial-reels");
  return (
    <main className="min-w-0">
      <ContentNav active="trials" role={who.role} />
      <TrialPilotPanel initial={await dashboard(searchParams.week)} />
    </main>
  );
}
