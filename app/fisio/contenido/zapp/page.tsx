import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { getRealProfessional } from "@/lib/auth";
import { ContentNav } from "@/components/ContentNav";
import ZappBoard from "@/components/ZappBoard";
import { readFeed } from "@/lib/zapp-feed";
import { collectChecks } from "@/lib/zapp-board";
export const dynamic = "force-dynamic";
export default async function ZappPage() {
  const user = await getActiveProfessional();
  if (user?.role !== "ceo" || (await getRealProfessional())?.id !== user.id) redirect("/fisio");
  const feed = await readFeed();
  const items = await collectChecks(user.id, new Date(), undefined, feed.entries);
  return (
    <main className="min-w-0">
      <ContentNav active="zapp" role={user.role} />
      <ZappBoard items={items} feedUnavailable={feed.unavailable} />
    </main>
  );
}
