"use client";

import { Check, Copy, ExternalLink, Pencil, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { launchRequest } from "./request";
import { WhatsAppEditor, messagesUrl } from "./WhatsAppEditor";
import {
  calendarDays,
  welcomeKey,
  type SavedMessage,
  type ScheduledMessage,
} from "./whatsappMessages";

const primary = "btn btn-accent dark:!text-neutral-950";
const secondary = "btn btn-ghost";

function CopyButton({
  text,
  label,
  groupUrl,
  compact = false,
}: {
  text: string;
  label: string;
  groupUrl?: string;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const copied = status === "copied";
  const action = groupUrl ? "Copiar y abrir grupo" : "Copiar";

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setStatus("idle"), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
    } catch {
      setStatus("manual");
      return;
    }
    if (groupUrl) {
      try {
        window.open(groupUrl, "_blank", "noopener,noreferrer");
      } catch {
        // The text is still copied. The direct link remains available.
      }
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={copy}
        className={
          (compact ? secondary : primary) +
          " inline-flex min-h-10 shrink-0 items-center justify-center gap-2"
        }
        aria-label={
          copied ? "Copiado" : action + (groupUrl ? " · " : " ") + label
        }
      >
        {copied ? (
          <Check size={16} aria-hidden />
        ) : (
          <Copy size={16} aria-hidden />
        )}
        <span aria-live="polite">{copied ? "Copiado" : action}</span>
      </button>
      {status === "manual" && (
        <label className="basis-full text-sm font-normal">
          No se ha podido copiar. Selecciona el texto y pulsa “Copiar”.
          <textarea
            autoFocus
            readOnly
            className="input mt-2"
            rows={compact ? 2 : 5}
            value={text}
            onFocus={(event) => event.currentTarget.select()}
            onClick={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </>
  );
}

export function LaunchWhatsApp({ groupUrl }: { groupUrl?: string }) {
  const [filter, setFilter] = useState("all");
  const [overrides, setOverrides] = useState<Record<
    string,
    SavedMessage
  > | null>(null);
  const [editing, setEditing] = useState<ScheduledMessage | null>(null);
  const [loadError, setLoadError] = useState("");
  const [reload, setReload] = useState(0);
  const [savedId, setSavedId] = useState("");
  const savedCard = useRef<HTMLElement>(null);

  useEffect(() => {
    savedCard.current?.scrollIntoView({ block: "nearest" });
  }, [savedId]);

  useEffect(() => {
    let active = true;
    setLoadError("");
    launchRequest(messagesUrl)
      .then(({ overrides }) => {
        if (active) setOverrides(overrides);
      })
      .catch((e) => {
        if (active) setLoadError(e.message);
      });
    return () => {
      active = false;
    };
  }, [reload]);

  if (loadError)
    return (
      <div role="alert" className="card space-y-3">
        <p>No se han podido cargar los mensajes. {loadError}</p>
        <button
          type="button"
          className={secondary}
          onClick={() => setReload((n) => n + 1)}
        >
          Reintentar
        </button>
      </div>
    );
  if (!overrides) return <p role="status">Cargando mensajes de WhatsApp…</p>;

  const days = calendarDays(overrides);
  const selected = days.find(({ key }) => key === filter);
  const filters = [{ key: "all", label: "Todos" }, ...days];

  function newMessage() {
    setSavedId("");
    setEditing({
      id: "custom-" + crypto.randomUUID(),
      title: "",
      text: "",
      schedule: {
        date: selected && selected.key !== welcomeKey ? selected.key : "",
        time: "",
      },
    });
  }

  return (
    <section className="min-w-0 space-y-6" aria-label="Mensajes de WhatsApp">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Mensajes de WhatsApp</h2>
            <p className="mt-1 text-sm text-neutral-600">
              RECUPERA · Enero de 2027 · Hora peninsular española. El envío es
              manual.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {groupUrl && (
              <a
                href={groupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={
                  secondary + " inline-flex min-h-10 items-center gap-2"
                }
              >
                <ExternalLink size={16} aria-hidden /> Abrir grupo
              </a>
            )}
            <button
              type="button"
              className={primary + " inline-flex min-h-10 items-center gap-2"}
              onClick={newMessage}
            >
              <Plus size={16} aria-hidden /> Nuevo mensaje
            </button>
          </div>
        </div>
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="group"
          aria-label="Filtrar por día"
        >
          {filters.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === (selected?.key ?? "all")}
              onClick={() => setFilter(key)}
              className={
                (key === (selected?.key ?? "all") ? primary : secondary) +
                " px-3"
              }
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {(selected ? [selected] : days).map(({ key, day, messages }) => (
        <section key={key} className="min-w-0 space-y-3">
          <h3 className="font-semibold">{day}</h3>
          {messages.map((message) => {
            const { id, schedule, title, text, poll } = message;
            return (
              <article
                key={id}
                ref={savedId === id ? savedCard : null}
                className="card min-w-0 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="flex min-w-0 flex-wrap items-center gap-2 font-semibold [overflow-wrap:anywhere]">
                    <span className="rounded-md bg-neutral-100 px-2 py-1 text-sm tabular-nums">
                      {schedule?.time ?? "Para fijar"}
                    </span>
                    {title}
                  </h4>
                  <div className="flex min-w-0 flex-wrap items-center gap-2">
                    {savedId === id && (
                      <span className="pill-ok" role="status">
                        Guardado
                      </span>
                    )}
                    <button
                      type="button"
                      className="btn btn-ghost inline-flex min-h-10 items-center gap-2"
                      aria-label={"Editar " + title}
                      onClick={() => {
                        setSavedId("");
                        setEditing(message);
                      }}
                    >
                      <Pencil size={16} aria-hidden /> Editar
                    </button>
                    <CopyButton
                      key={overrides[id]?.revision}
                      text={text}
                      label={title}
                      groupUrl={groupUrl}
                    />
                  </div>
                </div>
                <p className="max-w-prose select-text whitespace-pre-wrap text-sm leading-relaxed text-neutral-700 [overflow-wrap:anywhere]">
                  {text}
                </p>
                {poll && (
                  <section className="space-y-3 border-t border-neutral-200 pt-4 text-sm">
                    <h5 className="font-semibold">Encuesta de WhatsApp</h5>
                    <p className="text-neutral-600">
                      Crea la encuesta justo después de enviar el mensaje y
                      desactiva las respuestas múltiples.
                    </p>
                    <ul
                      key={overrides[id]?.revision}
                      className="divide-y divide-neutral-200 [overflow-wrap:anywhere]"
                    >
                      {[poll.question, ...poll.options].map((part, index) => {
                        const field =
                          index === 0 ? "Pregunta" : "Opción " + index;
                        return (
                          <li
                            key={field}
                            className="flex flex-wrap items-center justify-between gap-2 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-neutral-600">
                                {field}
                              </p>
                              <p className="mt-1 select-text">{part}</p>
                            </div>
                            <CopyButton
                              text={part}
                              label={field.toLowerCase()}
                              compact
                            />
                          </li>
                        );
                      })}
                    </ul>
                  </section>
                )}
              </article>
            );
          })}
        </section>
      ))}
      {editing && (
        <WhatsAppEditor
          initial={editing}
          revision={overrides[editing.id]?.revision ?? 0}
          onCancel={(refresh) => {
            setEditing(null);
            if (refresh) {
              setOverrides(null);
              setReload((n) => n + 1);
            }
          }}
          onSave={(message) => {
            const id = editing.id;
            setOverrides({ ...overrides, [id]: message });
            if (selected) setFilter(message.schedule?.date ?? welcomeKey);
            setSavedId(id);
            setEditing(null);
          }}
        />
      )}
    </section>
  );
}
