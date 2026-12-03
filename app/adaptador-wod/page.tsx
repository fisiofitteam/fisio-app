import type { Metadata, Viewport } from "next";
import { getAutotestConfig } from "@/lib/autotest-hombro/get-config";
import { PublicWodApp } from "@/components/public-wod/PublicWodApp";
import { getWodAccessConfig } from "@/lib/public-wod/access-server";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Adapta tu WOD · Hombro · FisioFitCross",
  description: "Una propuesta para ajustar tu WOD a las molestias de hombro y a cómo te encuentras hoy. Acceso de por vida por 27 € o gratuito con el código de la comunidad.",
  referrer: "no-referrer",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, maximumScale: 5, userScalable: true, themeColor: "#111111" };
export default async function Page() {
  const config = await getAutotestConfig();
  const access = await getWodAccessConfig();
  return <PublicWodApp videos={config.videoUrls} accessConfig={{ enabled: access.enabled, trialDays: access.trialDays, communityUrl: access.communityUrl }} />;
}
