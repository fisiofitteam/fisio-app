import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/auth";
import { getConfig, stateDTO } from "@/lib/launch/server";
import { ACTIVITIES } from "@/lib/launch/contracts";
import { Challenge } from "@/components/launch/Challenge";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Vista previa · RECUPERA",
  robots: { index: false, follow: false },
};
export default async function Page() {
  const user = await getActiveProfessional();
  if (!user) redirect("/login?redirect=/reto-recupera/preview");
  if (!user.isManager) redirect("/fisio");
  const config = await getConfig();
  const state = stateDTO(
    config,
    new Date("2027-01-04T10:00:00+01:00"),
    { name: user.fullName },
    true,
    false,
  );
  // Simulation is confined to this authenticated page. Participant handlers always use server time.
  state.liveUrl = config.liveUrl;
  state.activities = state.activities.map((a) => ({
    ...a,
    questions: ACTIVITIES.find((q) => q.id === a.id)!.questions,
    video: config.activityVideos[a.id as keyof typeof config.activityVideos],
  }));
  return <Challenge initial={state} preview />;
}
