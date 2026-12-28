"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useState } from "react";
import { messageDays } from "./whatsappMessages";

const primary = "btn btn-accent dark:!text-neutral-950";
const secondary = "btn btn-ghost";

function CopyButton({
  text,
  label,
  compact = false,
}: {
  text: string;
  label: string;
  compact?: boolean;
}) {
  const [status, setStatus] = useState<"idle" | "copied" | "manual">("idle");
  const copied = status === "copied";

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
        aria-label={copied ? "Copiado" : "Copiar " + label}
      >
        {copied ? (
          <Check size={16} aria-hidden />
        ) : (
          <Copy size={16} aria-hidden />
        )}
        <span aria-live="polite">{copied ? "Copiado" : "Copiar"}</span>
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

export function LaunchWhatsApp() {
  const [filter, setFilter] = useState("Todos");

  return (
    <section className="min-w-0 space-y-6" aria-label="Mensajes de WhatsApp">
      <div>
        <h2 className="text-lg font-semibold">Mensajes de WhatsApp</h2>
        <p className="mt-1 text-sm text-neutral-600">
          Enero de 2027 · Hora peninsular española. Copia cada mensaje y pégalo
          en el grupo. El envío es manual.
        </p>
        <div
          className="mt-4 flex flex-wrap gap-2"
          role="group"
          aria-label="Filtrar por día"
        >
          {["Todos", ...messageDays.map((day) => day.label)].map((label) => (
            <button
              key={label}
              type="button"
              aria-pressed={filter === label}
              onClick={() => setFilter(label)}
              className={(filter === label ? primary : secondary) + " px-3"}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {messageDays
        .filter(({ label }) => filter === "Todos" || label === filter)
        .map(({ day, messages }) => (
          <section key={day} className="min-w-0 space-y-3">
            <h3 className="font-semibold">{day}</h3>
            {messages.map(({ time, title, text, poll }) => (
              <article key={time} className="card min-w-0 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="flex flex-wrap items-center gap-2 font-semibold">
                    <span className="rounded-md bg-neutral-100 px-2 py-1 text-sm tabular-nums">
                      {time}
                    </span>
                    {title}
                  </h4>
                  <CopyButton text={text} label={title} />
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
                    <ul className="divide-y divide-neutral-200">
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
            ))}
          </section>
        ))}
    </section>
  );
}
