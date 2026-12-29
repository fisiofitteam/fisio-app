"use client";

import { useEffect, useRef, useState } from "react";
import { launchRequest } from "./request";
import {
  templates,
  welcomeKey,
  type SavedMessage,
  type ScheduledMessage,
} from "./whatsappMessages";

export const messagesUrl = "/api/launch-admin/whatsapp";

export function WhatsAppEditor({
  initial,
  revision,
  onSave,
  onCancel,
}: {
  initial: ScheduledMessage;
  revision: number;
  onSave: (message: SavedMessage) => void;
  onCancel: (reload: boolean) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const template = templates.find((item) => item.id === initial.id);
  const creating = !template && revision === 0;
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [conflict, setConflict] = useState(false);
  const { title, text, poll, schedule } = draft;
  const valid =
    (schedule === null || !!(schedule.date && schedule.time)) &&
    [title, text, ...(poll ? [poll.question, ...poll.options] : [])].every(
      (value) => value.trim(),
    );
  const changed =
    title !== initial.title ||
    text !== initial.text ||
    schedule?.date !== initial.schedule?.date ||
    schedule?.time !== initial.schedule?.time ||
    JSON.stringify(poll) !== JSON.stringify(initial.poll);

  useEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  useEffect(() => {
    if (!changed) return;
    function protectDraft(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = true;
    }
    window.addEventListener("beforeunload", protectDraft);
    return () => window.removeEventListener("beforeunload", protectDraft);
  }, [changed]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!changed || !valid || saving || conflict) return;
    setSaving(true);
    setError("");
    try {
      const result = await launchRequest(
        messagesUrl,
        {
          id: initial.id,
          revision,
          schedule,
          title,
          text,
          poll,
        },
        "PUT",
      );
      onSave(result.message);
    } catch (e) {
      setConflict((e as { status?: number }).status === 409);
      setError((e as Error).message);
      setSaving(false);
    }
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="edit-whatsapp-title"
      onCancel={(event) => {
        event.preventDefault();
        if (!saving) onCancel(conflict);
      }}
      className="card m-auto w-[calc(100%-1.5rem)] max-w-2xl overflow-hidden p-0 text-inherit shadow-xl backdrop:bg-black/50"
    >
      <form className="flex max-h-[85dvh] flex-col text-sm" onSubmit={save}>
        <div className="border-b border-neutral-200 px-5 py-4">
          <h2 className="text-lg font-semibold" id="edit-whatsapp-title">
            {creating ? "Nuevo mensaje" : "Editar mensaje"}
          </h2>
          <p className="text-neutral-600">
            Hora peninsular española · Envío manual por WhatsApp
          </p>
        </div>
        <fieldset
          disabled={saving}
          className="min-h-0 min-w-0 space-y-4 overflow-y-auto overscroll-contain p-5"
        >
          <label className="block font-medium">
            Título en el panel
            <input
              className="input mt-1 font-normal"
              required
              maxLength={150}
              value={title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
            />
          </label>
          {initial.id === welcomeKey && (
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                className="h-4 w-4 accent-amber-400"
                checked={schedule === null}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    schedule: e.target.checked
                      ? null
                      : (initial.schedule ?? { date: "", time: "" }),
                  })
                }
              />
              Fijar al inscribirse, sin fecha ni hora
            </label>
          )}
          {schedule && (
            <div className="grid grid-cols-2 gap-3">
              <label className="min-w-0 font-medium">
                Día
                <input
                  type="date"
                  className="input mt-1 min-h-10 min-w-0 font-normal"
                  required
                  min="0001-01-01"
                  max="9999-12-31"
                  value={schedule.date}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      schedule: { ...schedule, date: e.target.value },
                    })
                  }
                />
              </label>
              <label className="min-w-0 font-medium">
                Hora
                <input
                  type="time"
                  className="input mt-1 min-h-10 min-w-0 font-normal"
                  required
                  value={schedule.time}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      schedule: { ...schedule, time: e.target.value },
                    })
                  }
                />
              </label>
            </div>
          )}
          <label className="block font-medium">
            Mensaje de WhatsApp
            <textarea
              required
              maxLength={12000}
              rows={10}
              value={text}
              className="input mt-1 block min-h-36 resize-y font-normal leading-relaxed"
              onChange={(e) => setDraft({ ...draft, text: e.target.value })}
            />
            <span className="mt-1 block text-xs font-normal text-neutral-600">
              Usa *asteriscos* para la negrita. Se conservarán los saltos de
              línea.
            </span>
          </label>
          {poll && (
            <div className="space-y-3 border-t border-neutral-200 pt-4">
              <h3 className="font-semibold">Encuesta de WhatsApp</h3>
              <label className="block">
                Pregunta
                <input
                  required
                  className="input mt-1"
                  maxLength={300}
                  value={poll.question}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      poll: { ...poll, question: e.target.value },
                    })
                  }
                />
              </label>
              {poll.options.map((option, i) => (
                <label key={i} className="block">
                  Opción {i + 1}
                  <input
                    required
                    className="input mt-1"
                    maxLength={200}
                    value={option}
                    onChange={(e) => {
                      const options = [...poll.options];
                      options[i] = e.target.value;
                      setDraft({ ...draft, poll: { ...poll, options } });
                    }}
                  />
                </label>
              ))}
            </div>
          )}
          {template && (
            <button
              type="button"
              className="text-neutral-600 underline underline-offset-2"
              onClick={() => setDraft(template)}
              title="Recupera el texto y el horario originales"
            >
              Restaurar original
            </button>
          )}
        </fieldset>
        <div className="space-y-2 border-t border-neutral-200 p-4">
          {error && (
            <p className="text-red-700" role="alert">
              {error}{" "}
              {conflict &&
                "Copia lo que quieras conservar y pulsa Cancelar para ver la última versión."}
            </p>
          )}
          {!creating && !valid && (
            <p role="alert" className="text-red-700">
              Completa los campos vacíos para poder guardar.
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              className="btn btn-ghost"
              disabled={saving}
              onClick={() => onCancel(conflict)}
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-accent dark:!text-neutral-950 disabled:opacity-50"
              disabled={saving || !valid || !changed || conflict}
            >
              {saving
                ? "Guardando…"
                : creating
                  ? "Crear mensaje"
                  : "Guardar cambios"}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  );
}
