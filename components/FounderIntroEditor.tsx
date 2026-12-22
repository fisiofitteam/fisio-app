"use client";

import { useRef, useState } from "react";
import { DEFAULT_FOUNDER_INTRO, INTRO_LIMIT, renderFounderIntro, requestFounderIntro } from "@/lib/founder-intro-template";
import { useFounderIntroTemplate } from "@/components/useFounderIntroTemplate";

export function FounderIntroEditor() {
  const { template, setTemplate, failed, retry } = useFounderIntroTemplate();
  const input = useRef<HTMLTextAreaElement>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState("");

  function insertName() {
    const field = input.current;
    if (!field || draft === null) return;
    const { selectionStart: start, selectionEnd: end } = field;
    const token = "{nombre}";
    const next = draft.slice(0, start) + token + draft.slice(end);
    if (next.length > INTRO_LIMIT) return;
    setDraft(next);
    field.focus();
    requestAnimationFrame(() => field.setSelectionRange(start + token.length, start + token.length));
  }

  async function save() {
    if (!draft?.trim() || saving) return;
    setSaving(true);
    setFeedback("");
    try {
      setTemplate(await requestFounderIntro(draft));
      setDraft(null);
      setFeedback("Plantilla guardada. La verás al abrir la próxima presentación.");
    } catch {
      setFeedback("No se pudo guardar. Conservamos tus cambios aquí para que puedas reintentarlo.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section id="presentacion-grupo" className="card mb-4 scroll-mt-24">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold">👋 Presentación en el grupo de seguimiento</h2>
          <p className="mt-1 text-xs text-neutral-600">
            Tu mensaje para “Presentarme en el grupo” de Semana 0. La app sustituye <code>{"{nombre}"}</code> por el nombre del cliente.
          </p>
        </div>
        {template && draft === null && (
          <button type="button" className="btn btn-ghost text-xs" onClick={() => { setDraft(template); setFeedback(""); }}>
            Editar plantilla
          </button>
        )}
      </div>
      {failed ? (
        <p role="alert" className="mt-3 text-sm">No se pudo cargar la plantilla.{" "}
          <button type="button" onClick={retry} className="underline">Reintentar</button>
        </p>
      ) : template === null ? (
        <p role="status" className="mt-3 text-sm">Cargando plantilla…</p>
      ) : draft === null ? (
        <p className="mt-3 whitespace-pre-wrap break-words text-sm text-neutral-700">{template}</p>
      ) : (
        <div className="mt-4">
          <div className="grid gap-3 lg:grid-cols-2">
            <div>
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <label htmlFor="founder-template" className="font-semibold">Plantilla</label>
                <button type="button" disabled={saving} onClick={insertName} className="font-medium underline">
                  Insertar {"{nombre}"}
                </button>
              </div>
              <textarea ref={input} id="founder-template" className="input w-full text-base sm:text-sm" autoFocus
                rows={9} value={draft} maxLength={INTRO_LIMIT} readOnly={saving}
                onChange={e => { setDraft(e.target.value); setFeedback(""); }} />
            </div>
            <div className="min-w-0 rounded-xl bg-neutral-50 p-3">
              <h3 className="text-xs font-semibold text-neutral-600">Vista previa con el nombre de Marta</h3>
              <p className="mt-2 max-h-60 overflow-y-auto whitespace-pre-wrap break-words text-sm">
                {renderFounderIntro(draft, "Marta")}
              </p>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button type="button" className="btn btn-primary text-sm" disabled={saving || !draft.trim()} onClick={save}>
              {saving ? "Guardando…" : "Guardar plantilla"}
            </button>
            <button type="button" disabled={saving} className="btn btn-ghost text-sm"
              onClick={() => { setDraft(null); setFeedback(""); }}>Cancelar</button>
            <button type="button" disabled={saving} className="text-xs text-neutral-600 underline"
              onClick={() => { setDraft(DEFAULT_FOUNDER_INTRO); setFeedback(""); }}>Usar texto original</button>
          </div>
        </div>
      )}
      <p role="status" className="text-sm font-medium mt-1">{feedback}</p>
    </section>
  );
}
