import { getDeloadState } from "@/lib/deload-server";
import { getSessionUser } from "@/lib/session";
import { canAccessEvidencePatient } from "@/lib/patient-evidence";
import { deloadFeelings, deloadTarget, usesWodReadiness, WOD_READINESS_OPTIONS } from "@/lib/wod-readiness";
import { resolveDeloadAdaptations } from "@/lib/wod-readiness-rules";
import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { PatientNav } from "@/components/PatientNav";

export const dynamic = "force-dynamic";
export default async function PatientAdaptations({ params, searchParams }: { params: { id: string }; searchParams: { opcion?: string } }) {
  const user = await getSessionUser();
  if (!user || (user.kind === "patient" ? user.patient.id !== params.id : !await canAccessEvidencePatient(params.id, user.pro))) notFound();
  const patient = await prisma.patient.findUnique({
    where: { id: params.id },
    include: {
      adaptations: {
        include: { movement: { include: { category: true } } },
        orderBy: [{ state: "asc" }, { movement: { displayName: "asc" } }],
      },
    },
  });
  if (!patient) notFound();

  const cycle = usesWodReadiness(patient.programType) ? await getDeloadState(patient.id) : null;
  const reported = WOD_READINESS_OPTIONS.find(o => deloadFeelings[o.value].key === searchParams.opcion)?.value ?? "AMBER";
  let rules = patient.adaptations.map(({movementId, movement, state, substitutionText, loadConstraint, physioWarning}) =>
    ({id: movementId, movement: {displayName: movement.displayName}, state, substitutionText, loadConstraint, physioWarning}));
  if (cycle?.active) {
    const selections = await prisma.patientCategoryLevel.findMany({
      where: { patientId: patient.id },
      include: {
        categoryLevel: { include: { rules: true } },
        category: { include: { levels: { include: { rules: true } } } },
      },
    });
    const map = resolveDeloadAdaptations(patient.adaptations, selections, reported, deloadTarget(reported));
    const moves = await prisma.movement.findMany({
      where: { id: { in: Array.from(map.keys()) } }, select: { id: true, displayName: true }, orderBy: { displayName: "asc" },
    });
    rules = moves.map(movement => ({ ...map.get(movement.id)!, id: movement.id, movement }));
  }
  const byState = {
    BLOCKED: rules.filter((a) => a.state === "BLOCKED"),
    CONDITIONAL: rules.filter((a) => a.state === "CONDITIONAL" ||
      (cycle?.active && a.state === "OK" && (a.loadConstraint || a.physioWarning || a.substitutionText))),
    OK: rules.filter((a) => a.state === "OK"),
  };

  return (
    <main className="max-w-md mx-auto px-4 py-6 pb-24">
      <header className="mb-6">
        <Link href={`/paciente/${patient.id}`} className="text-xs text-neutral-500">← Inicio</Link>
        <h1 className="text-xl font-semibold mt-1">Mis adaptaciones</h1>
        <p className="text-sm text-neutral-500">Definidas por tu fisio</p>
      </header>

      {cycle?.active && (
        <section className="card mb-5 space-y-3">
          <h2 className="text-sm font-bold">Semana de descarga · Semana {cycle.week}</h2>
          <p className="text-sm">¿Cómo estás hoy en comparación con lo habitual? Elige una opción para consultar tus cargas sin registrar la respuesta.</p>
          <nav aria-label="Sensaciones para consultar las cargas" className="flex gap-2">
            {WOD_READINESS_OPTIONS.map(o => (
              <Link key={o.value} href={`/paciente/${patient.id}/adaptaciones?opcion=${deloadFeelings[o.value].key}`} prefetch={false}
                aria-current={reported === o.value ? "page" : undefined} scroll={false}
                className={`text-center text-sm font-medium rounded-lg py-2 flex-1 border ${reported === o.value ? "bg-neutral-900 text-white border-neutral-900" : "border-neutral-400"}`}>
                {deloadFeelings[o.value].short}
              </Link>
            ))}
          </nav>
        </section>
      )}

      {byState.BLOCKED.length > 0 && (
        <section className="mb-5">
          <div
            className="text-center text-sm font-semibold uppercase mb-3 px-4 py-2 rounded-full inline-block"
            style={{
              background: cycle?.active ? "#F5F5F5" : "var(--p-red-bg)",
              color: cycle?.active ? "#171717" : "var(--p-red-text)",
              border: cycle?.active ? "1px solid #D4D4D4" : "1px solid var(--p-red-border)",
              letterSpacing: "0.1em",
              display: "block",
              maxWidth: "fit-content",
              margin: "0 auto 12px",
            }}
          >
            {cycle?.active ? "No hacer" : "🚫 No hacer"}
          </div>
          {byState.BLOCKED.map((a) => (
            <div key={a.id} className="card mb-2">
              <div className="flex justify-between">
                <div className="font-medium text-sm">{a.movement.displayName}</div>
                <span className={cycle?.active ? "text-xs font-semibold" : "pill-block"}>Bloqueado</span>
              </div>
              {a.substitutionText && (
                <div className="text-xs text-neutral-600 mt-1">
                  <span className={cycle?.active ? "font-medium text-neutral-900" : "text-red-700"}>→ {a.substitutionText}</span>
                  {a.loadConstraint && <span className="text-neutral-500"> · {a.loadConstraint}</span>}
                </div>
              )}
              {cycle?.active && !a.substitutionText && a.loadConstraint && <p className="text-xs mt-1">{a.loadConstraint}</p>}
              {a.physioWarning && <p className={cycle?.active ? "text-sm font-semibold mt-1" : "text-xs italic text-amber-800 mt-1"}>⚠ {a.physioWarning}</p>}
            </div>
          ))}
        </section>
      )}

      {byState.CONDITIONAL.length > 0 && (
        <section className="mb-5">
          <div
            className="text-center text-sm font-semibold uppercase mb-3 px-4 py-2 rounded-full"
            style={{
              background: cycle?.active ? "#F5F5F5" : "var(--p-amber-bg)",
              color: cycle?.active ? "#171717" : "var(--p-amber-text)",
              border: cycle?.active ? "1px solid #D4D4D4" : "1px solid var(--p-amber-border)",
              letterSpacing: "0.1em",
              display: "block",
              maxWidth: "fit-content",
              margin: "0 auto 12px",
            }}
          >
            {cycle?.active ? "Con condiciones" : "⚠️ Con condiciones"}
          </div>
          {byState.CONDITIONAL.map((a) => (
            <div key={a.id} className="card mb-2">
              <div className="flex justify-between">
                <div className="font-medium text-sm">{a.movement.displayName}</div>
                <span className={cycle?.active ? "text-xs font-semibold" : "pill-warn"}>Condicional</span>
              </div>
              {a.substitutionText && (
                <div className="text-xs text-neutral-600 mt-1">
                  <span className={cycle?.active ? "font-medium text-neutral-900" : "text-amber-700"}>→ {a.substitutionText}</span>
                  {a.loadConstraint && <span className="text-neutral-500"> · {a.loadConstraint}</span>}
                </div>
              )}
              {!a.substitutionText && a.loadConstraint && (
                <div className="text-xs text-neutral-600 mt-1">Carga: {a.loadConstraint}</div>
              )}
              {a.physioWarning && <p className={cycle?.active ? "text-sm font-semibold mt-1" : "text-xs italic text-amber-800 mt-1"}>⚠ {a.physioWarning}</p>}
            </div>
          ))}
        </section>
      )}

      <p className="text-xs text-neutral-400 text-center mt-6">
        El resto de movimientos los puedes hacer sin cambios.
      </p>

      <PatientNav patientId={patient.id} active="adapt" />
    </main>
  );
}
