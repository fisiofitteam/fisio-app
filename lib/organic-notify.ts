import { createHash } from "node:crypto";
import { prisma } from "./prisma";

type OrganicNotice = {
  id: string;
  title: string;
  version: string | null;
  reason: string;
};

// El cron llama a esta función a la hora de compartir. La campana y el push
// usan el mismo registro. Si falla la escritura, el cron debe poder reintentar.
export async function notifyOrganicTrial({ id, title, version, reason }: OrganicNotice): Promise<void> {
  const founderId = process.env.GROK_CEO_FOUNDER_ID?.trim();
  const ceos = await prisma.professional.findMany({
    where: { ...(founderId ? { id: founderId } : {}), role: "ceo", active: true, deletedAt: null },
    select: { id: true, fullName: true },
    take: 2,
  });
  const founder = ceos[0];
  // Si falta la configuración solo admitimos a Ales como único CEO activo.
  // Un ID configurado que ya no es válido nunca se sustituye por otro usuario.
  const name = founder?.fullName
    .trim()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");
  if (ceos.length !== 1 || (!founderId && !/^ales(?: faus(?: sanchez)?)?$/i.test(name))) {
    throw new Error("No se pudo identificar al CEO para el aviso de Trial Reels.");
  }

  // NativePush requiere un id de hasta 100 caracteres alfanuméricos, guiones o guiones bajos.
  // La clave primaria evita duplicados, incluso si dos cron coinciden o el aviso ya se leyó.
  const key = "organic-" + createHash("sha256").update(id).digest("hex");
  await prisma.teamNotification.createMany({
    skipDuplicates: true,
    data: [
      {
        id: key,
        refKey: "ceo_organic_trial:" + id,
        type: "ceo_organic_trial",
        targetProfessionalId: founder.id,
        targetRole: null,
        title: version ? "Reel para compartir · Versión " + version : "Reel sin ganadora clara",
        body: [
          title,
          reason,
          version
            ? "Abre el reel en Instagram y pulsa “Compartir con todos”."
            : "Revisa las versiones antes de compartir en Instagram.",
        ]
          .filter(Boolean)
          .join(" · "),
        actionUrl: "/fisio/contenido/calendario?organic=" + encodeURIComponent(id),
      },
    ],
  });
}
