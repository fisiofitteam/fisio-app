import Link from "next/link";
import { redirect } from "next/navigation";
import { hasRole } from "@/lib/auth";
import { getActiveProfessional } from "@/lib/session";
import { canAccessSemaforoPanel } from "@/lib/semaforo/access";
import { canReadWodLeads } from "@/lib/public-wod/server";
import { InteractiveMarketingNav } from "@/components/InteractiveMarketingNav";
import { PublicWodLeadsPanel } from "@/components/public-wod/PublicWodLeadsPanel";
export const dynamic = "force-dynamic";
export default async function Page() {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");
  if (!canReadWodLeads(user)) redirect("/fisio");
  return (
    <main className="space-y-6">
      <InteractiveMarketingNav active="lead-magnets" user={user} />
      <div className="my-4 text-sm">
        {canAccessSemaforoPanel(user.role) && (
          <>
            <Link
              className="hover:underline"
              href="/fisio/marketing-interactivo/lead-magnets"
            >
              Lead magnets
            </Link>{" "}
            ·{" "}
          </>
        )}
        Adaptador WOD hombro
      </div>
      <PublicWodLeadsPanel canSetup={hasRole(user, "ceo")} />
    </main>
  );
}
