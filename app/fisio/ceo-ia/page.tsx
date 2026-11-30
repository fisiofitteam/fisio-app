import { Suspense } from "react";
import { CeoReviewHome } from "@/components/CeoReviewHome";
import { GrokCeoBriefing } from "@/components/GrokCeoBriefing";
import { getActiveProfessional } from "@/lib/session";
import { redirect } from "next/navigation";
export const dynamic = "force-dynamic";
export default async function CeoIaPage() {
  const user = await getActiveProfessional();
  if (!user || user.role !== "ceo") redirect("/fisio");
  return user.id === process.env.GROK_CEO_FOUNDER_ID ? <Suspense fallback={<p>Cargando las revisiones…</p>}><CeoReviewHome /></Suspense> : <GrokCeoBriefing isFounder={false} />;
}
