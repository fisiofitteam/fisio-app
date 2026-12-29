import { redirect } from "next/navigation";
import { ContentNav } from "@/components/ContentNav";
import { TrialStudio } from "@/components/TrialStudio";
import { getActiveProfessional } from "@/lib/session";
import { prisma } from "@/lib/prisma";
import { unpack } from "@/lib/trial-store";
import { metaConfig } from "@/lib/meta";

export const dynamic = "force-dynamic";
export default async function TrialsPage({ searchParams }: { searchParams: { day?: string } }) {
  const user = await getActiveProfessional();
  if (!user || !["ceo", "setter"].includes(user.role)) redirect("/fisio");
  const records = await prisma.trialReel.findMany({ orderBy: [{ createdAt: "desc" }, { code: "asc" }] });
  const meta = metaConfig();
  const day = /^\d{4}-\d{2}-\d{2}$/.test(searchParams.day ?? "") ? searchParams.day : "";
  return (
    <main className="min-w-0">
      <ContentNav active="trials" role={user.role} />
      <TrialStudio
        initial={records.map(unpack)}
        day={day || ""}
        ceo={user.role === "ceo"}
        meta={!!meta.token && !!meta.igUserId}
        ai={!!process.env.ANTHROPIC_API_KEY}
      />
    </main>
  );
}
