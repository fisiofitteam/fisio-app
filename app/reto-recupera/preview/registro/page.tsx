import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/auth";
import { getAgendaTeam } from "@/lib/landing-config";
import { RegistrationLanding } from "@/components/launch/RegistrationLanding";
export const dynamic = "force-dynamic";
export const metadata = {
  title: "Vista previa · Registro RECUPERA",
  robots: { index: false, follow: false },
};
export default async function RegistrationPreview() {
  const user = await getActiveProfessional();
  if (!user) redirect("/login?redirect=/reto-recupera/preview/registro");
  if (!user.isManager) redirect("/fisio");
  return (
    <RegistrationLanding
      preview
      team={await getAgendaTeam()}
      initial={{
        identity: null,
        enrolled: false,
        registrationOpen: true,
        whatsappUrl: "",
      }}
    />
  );
}
