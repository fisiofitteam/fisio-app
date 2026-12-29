import type { Metadata } from "next";
import { getAgendaTeam } from "@/lib/landing-config";
import { RegistrationLanding } from "@/components/launch/RegistrationLanding";
import { countLandingView } from "@/lib/launch/visits";
import { getState } from "@/lib/launch/server";

export const dynamic = "force-dynamic";
const title = "Reto RECUPERA · CrossFit y dolor de hombro | FisioFit Team";
const description =
  "¿Llevas meses adaptando el WOD por el hombro? Elige el movimiento que echas de menos y traza con Ales Faus un plan para volver a hacerlo sin miedo. Gratis, del 11 al 14 de enero de 2027.";
const url = "https://app.fisiofitteam.com/reto-recupera/registro";
export const metadata: Metadata = {
  title,
  description,
  robots: { index: false, follow: false },
  alternates: { canonical: url },
  openGraph: {
    type: "website",
    title,
    description,
    url,
    locale: "es_ES",
    siteName: "FisioFit Team",
    images: [
      {
        url: url + "/og",
        width: 1200,
        height: 630,
        alt: "Reto RECUPERA · Del 11 al 14 de enero de 2027",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
    images: [url + "/og"],
  },
};
export default async function RegistrationPage() {
  const { identity, enrolled, registrationOpen, whatsappUrl } =
    await getState();
  const [markSeen, team] = await Promise.all([
    countLandingView(registrationOpen, enrolled),
    enrolled ? null : getAgendaTeam(),
  ]);
  return (
    <RegistrationLanding
      team={team}
      markSeen={markSeen}
      initial={{ identity, enrolled, registrationOpen, whatsappUrl }}
    />
  );
}
