"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DeloadState } from "@/lib/deload-week";

type Props = {
  patientId: string;
  state: DeloadState;
};

export function PatientDeloadPanel({ patientId, state }: Props) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const busy = saving || refreshing;
  if (state.programType !== "CONSOLIDA" && state.programType !== "RECUPERA") return null;

  async function save(enabled: boolean) {
    if (busy) return;
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/patients/${encodeURIComponent(patientId)}/deload`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || data?.enabled !== enabled) {
        setError(data?.error ?? "No se pudo confirmar la descarga. Revisa la ficha e inténtalo de nuevo.");
      }
    } catch {
      setError("No se pudo confirmar el cambio. Comprueba tu conexión e inténtalo de nuevo.");
    } finally {
      // Releer también la semana efectiva y las pausas, sin calcularlas en el navegador.
      startTransition(() => router.refresh());
      setSaving(false);
    }
  }

  return (
    <section className="card space-y-2" aria-busy={busy}>
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h2 className="text-sm font-medium">Semana de descarga</h2>
        <span role="status" className={`rounded-full px-2.5 py-1 text-xs font-medium ${state.active ? "bg-amber-100 text-amber-900" : "bg-neutral-100 text-neutral-700"}`}>
          {busy ? "Guardando…" : state.active ? "En descarga" : state.enabled ? "Programada" : "Desactivada"}
          {!busy && state.week != null && ` · Semana ${state.week}`}
        </span>
      </div>
      {state.programType === "CONSOLIDA" ? (
        <p className="text-sm">Automática para todos los pacientes de Consolida.</p>
      ) : (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="h-4 w-4 accent-neutral-900" checked={state.enabled}
            disabled={busy} onChange={event => save(event.currentTarget.checked)} />
          Activar la descarga en Recupera para este paciente
        </label>
      )}
      <p className="text-xs leading-relaxed text-neutral-600">
        Cada cuatro semanas activas del programa (4, 8, 12…), la app ajusta las cargas de los WODs y explica el cambio al paciente.
        Las pausas detienen el contador. Se conserva la respuesta diaria del semáforo.
      </p>
      <p className="text-xs leading-relaxed text-neutral-600">
        Si marca verde, se usa la pauta ámbar. Si marca ámbar o rojo, se usa la roja.
        Se respetan los bloqueos y las excepciones manuales. Si no hay niveles distintos, las cargas pueden quedar igual.
        Los entrenamientos de rehabilitación se mantienen.
      </p>
      {error && <p role="alert" className="text-xs text-red-700">{error}</p>}
    </section>
  );
}
