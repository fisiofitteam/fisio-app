import { redirect } from "next/navigation";
import { getActiveProfessional, hasRole } from "@/lib/auth";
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
  if (!user.isManager && !hasRole(user, "fisio")) redirect("/fisio");
  const config = await getConfig();
  // Start physio reviewers on Wednesday with all three activities available.
  const state = stateDTO(
    config,
    new Date(
      user.isManager ? "2027-01-04T10:00:00+01:00" : "2027-01-13T09:00:00+01:00",
    ),
    { name: user.fullName },
    true,
    false,
  );
  // Simulation is confined to this authenticated page. Participant handlers always use server time.
  if (user.isManager) {
    state.liveUrl = config.liveUrl;
  } else {
    // Keep operational links and registration status out of the review payload.
    state.whatsappUrl = "";
    state.liveUrl = "";
    state.registrationOpen = false;
  }
  state.activities = state.activities.map((a) => ({
    ...a,
    questions: ACTIVITIES.find((q) => q.id === a.id)!.questions,
    video: config.activityVideos[a.id as keyof typeof config.activityVideos],
  }));
  return <Challenge initial={state} preview />;
}
