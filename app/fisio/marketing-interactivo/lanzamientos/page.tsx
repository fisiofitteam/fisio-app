import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/auth";
import { InteractiveMarketingNav } from "@/components/InteractiveMarketingNav";
import { LaunchAdmin } from "@/components/launch/LaunchAdmin";
export const dynamic = "force-dynamic";
export default async function Page({
  searchParams,
}: {
  searchParams: { vista?: string };
}) {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");
  if (!user.isManager) redirect("/fisio");
  return (
    <div className="space-y-6">
      <InteractiveMarketingNav active="lanzamientos" user={user} />
      <LaunchAdmin initialView={searchParams.vista} />
    </div>
  );
}
