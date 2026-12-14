import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/auth";
import { ContentNav } from "@/components/ContentNav";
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
      <ContentNav active="lanzamiento" role={user.role} />
      <LaunchAdmin initialView={searchParams.vista} />
    </div>
  );
}
