import Link from "next/link";
import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { canAccessAutotestPanel, canDeleteAutotest } from "@/lib/autotest-hombro/access";
import { InteractiveMarketingNav } from "@/components/InteractiveMarketingNav";
import { AutotestPanel } from "@/components/autotest-hombro/AutotestPanel";

export const dynamic = "force-dynamic";

/**
 * Panel del Autotest Funcional del Hombro dentro de Marketing interactivo > Lead magnets.
 */
export default async function AutotestHombroAdminPage() {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");
  if (!canAccessAutotestPanel(user.role)) redirect("/fisio");

  return (
    <div className="space-y-6">
      <InteractiveMarketingNav active="lead-magnets" user={user} />
      <div className="text-sm text-neutral-500">
        <Link href="/fisio/marketing-interactivo/lead-magnets" className="hover:underline">Lead magnets</Link>
        {" · "}
        <span>🧪 Autotest Funcional del Hombro</span>
      </div>
      <AutotestPanel canDelete={canDeleteAutotest(user.role)} embedded />
    </div>
  );
}
