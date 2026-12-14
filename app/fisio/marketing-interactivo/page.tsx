import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { marketingTabs } from "@/lib/interactive-marketing";

export const dynamic = "force-dynamic";

export default async function MarketingIndex() {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");
  redirect(marketingTabs(user)[0]?.href ?? "/fisio");
}
