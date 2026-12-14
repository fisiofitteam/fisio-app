import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { InteractiveMarketingNav } from "@/components/InteractiveMarketingNav";
import { canAccessSemaforoPanel } from "@/lib/semaforo/access";
import { TIPOS_ACTIVOS } from "@/lib/semaforo/tipos";

export const dynamic = "force-dynamic";

// Each Semáforo card links to the corresponding type via its query string.
export default async function LeadMagnetsIndexPage() {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");
  if (!canAccessSemaforoPanel(user.role)) redirect("/fisio");

  const from = new Date();
  from.setUTCDate(from.getUTCDate() - 30);

  // Contadores por tipo. Hacemos las 3 queries (totales, completados,
  // alarmas) una vez por tipo en paralelo. Si la columna `tipo` no
  // existiera aún (migración pendiente), caemos a 0 silenciosamente.
  const cardsData = await Promise.all(
    TIPOS_ACTIVOS.map(async (t) => {
      try {
        const where = { createdAt: { gte: from }, tipo: t.slug } as any;
        const [total30d, completadas30d, alarmas30d] = await Promise.all([
          prisma.semaforoRespuesta.count({ where }),
          prisma.semaforoRespuesta.count({ where: { ...where, estado: "COMPLETADO" } }),
          prisma.semaforoRespuesta.count({ where: { ...where, estado: "ALARMA" } }),
        ]);
        return { tipo: t, total30d, completadas30d, alarmas30d };
      } catch {
        return { tipo: t, total30d: 0, completadas30d: 0, alarmas30d: 0 };
      }
    }),
  );

  // Contadores del Autotest Funcional del Hombro (lead magnet aparte).
  // Si la tabla no existe aún (deploy A pendiente) caemos a 0.
  let autotest = { total30d: 0, completadas30d: 0, waClicks30d: 0 };
  try {
    const where = { createdAt: { gte: from } };
    const [t, c, w] = await Promise.all([
      (prisma as any).autotestHombroResponse.count({ where }),
      (prisma as any).autotestHombroResponse.count({ where: { ...where, estado: "COMPLETADO" } }),
      (prisma as any).autotestHombroResponse.count({ where: { ...where, whatsappClickAt: { not: null } } }),
    ]);
    autotest = { total30d: t, completadas30d: c, waClicks30d: w };
  } catch { /* tabla aún no creada */ }

  return (
    <main className="space-y-6">
      <InteractiveMarketingNav active="lead-magnets" user={user} />

      <h1 className="sr-only">Lead magnets</h1>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Link href="/fisio/marketing-interactivo/lead-magnets/adaptador-wod" className="card block p-5 transition-colors hover:border-amber-400">
          <div className="text-[11px] uppercase tracking-wide text-neutral-500 mb-1">Herramienta interactiva</div>
          <h2 className="text-lg font-semibold">Adaptador de WODs · Hombro</h2>
          <p className="text-sm text-neutral-600 mt-2">Perfiles, WODs, registros de dolor y solicitudes de ayuda. Seguimiento de uso y conversiones.</p>
          <div className="text-sm text-neutral-600 mt-4">Enlace público · <code className="break-all">/adaptador-wod</code></div>
        </Link>

        {cardsData.map(({ tipo: t, total30d, completadas30d, alarmas30d }) => (
          <Link
            key={t.slug}
            href={`/fisio/marketing-interactivo/lead-magnets/semaforo?tipo=${t.slug}`}
            className="card block p-5 transition-colors hover:border-amber-400"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase tracking-wide text-neutral-500 mb-1">Test interactivo</div>
                <h2 className="text-lg font-semibold">🚦 {t.pageTitle.replace(" · FisioFitCross", "")}</h2>
                <p className="text-sm text-neutral-600 mt-1">{t.pageDescription}</p>
              </div>
              <span className="text-neutral-400 text-xl">→</span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-4">
              <MiniTile label="30 días" value={total30d} />
              <MiniTile label="Completados" value={completadas30d} />
              <MiniTile label="Alarmas" value={alarmas30d} color={alarmas30d > 0 ? "#DC2626" : undefined} />
            </div>
            <div className="text-[11px] text-neutral-500 mt-3">
              Enlace público · <code className="break-all">{t.landingPath}</code>
            </div>
          </Link>
        ))}

        <Link
          href="/fisio/marketing-interactivo/lead-magnets/autotest-hombro"
          className="card block p-5 transition-colors hover:border-amber-400"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="text-[11px] uppercase tracking-wide text-neutral-500 mb-1">Test interactivo</div>
              <h2 className="text-lg font-semibold">🧪 Autotest Funcional del Hombro para CrossFit</h2>
              <p className="text-sm text-neutral-600 mt-1">
                Clasifica al atleta en un arquetipo según 6 capacidades (movilidad, estabilidad, fuerza, control, rotación, confianza).
              </p>
            </div>
            <span className="text-neutral-400 text-xl">→</span>
          </div>
          <div className="grid grid-cols-3 gap-2 mt-4">
            <MiniTile label="30 días" value={autotest.total30d} />
            <MiniTile label="Completados" value={autotest.completadas30d} />
            <MiniTile label="Clics en WhatsApp" value={autotest.waClicks30d} />
          </div>
          <div className="text-[11px] text-neutral-500 mt-3">
            Enlace público · <code className="break-all">/autotest-hombro</code>
          </div>
        </Link>
      </div>
    </main>
  );
}

function MiniTile({ label, value, color }: { label: string; value: number; color?: string }) {
  return (
    <div className="rounded-lg bg-neutral-50 border border-neutral-200 p-2">
      <div className="text-[10px] text-neutral-500">{label}</div>
      <div className="text-lg font-semibold tabular-nums" style={{ color }}>{value}</div>
    </div>
  );
}
