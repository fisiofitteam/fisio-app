import { PublicWodApp } from "@/components/public-wod/PublicWodApp";
import { getAutotestConfig } from "@/lib/autotest-hombro/get-config";
import { getWodAccessConfig } from "@/lib/public-wod/access-server";
export { metadata, viewport } from "../page";
export const dynamic = "force-dynamic";
export default async function Page() {
  const [config,access] = await Promise.all([getAutotestConfig(),getWodAccessConfig()]);
  return <PublicWodApp entryOnly videos={config.videoUrls} accessConfig={{enabled:access.enabled,trialDays:access.trialDays,communityUrl:access.communityUrl}} />;
}
