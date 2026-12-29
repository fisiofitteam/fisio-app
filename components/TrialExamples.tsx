"use client";

import { useId, useState } from "react";
import { Check, ChevronDown, Copy, ExternalLink, Film } from "lucide-react";
import { movementFor } from "@/lib/trial-series";
import { seriesLessons } from "@/lib/trial-lessons";
import { trialExamples } from "@/lib/trial-examples";
import { defaultCTA } from "@/lib/trial-reels";

function CopyCaption({ text, variant }: { text: string; variant: string }) {
  const [status, setStatus] = useState<"idle" | "copying" | "done" | "error">("idle");

  async function copy() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(text);
      setStatus("done");
    } catch {
      setStatus("error");
    }
  }

  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={copy}
        disabled={status === "copying"}
        className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#ffdb37] px-4 py-2.5 text-sm font-semibold text-[#191918] hover:bg-[#ffe576] disabled:opacity-60 sm:w-auto"
      >
        {status === "done" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />}
        <span aria-live="polite">
          {status === "done"
            ? "Texto " + variant + " copiado"
            : status === "copying"
              ? "Copiando…"
              : "Copiar texto de Instagram · " + variant}
        </span>
      </button>
      {status === "error" && (
        <label className="block text-xs text-amber-800">
          <span role="alert">No se pudo copiar. Selecciona el texto y cópialo manualmente.</span>
          <textarea
            readOnly
            rows={7}
            className="input mt-2 w-full text-sm text-neutral-800"
            value={text}
            onFocus={(event) => event.currentTarget.select()}
          />
        </label>
      )}
    </div>
  );
}

export function TrialExamples() {
  const group = useId();
  const [index, setIndex] = useState(0);
  const [hook, setHook] = useState(0);
  const entry = trialExamples[index];
  const example = { ...entry, ...seriesLessons[movementFor(entry.title)!] };
  const body = example.scenes.join(" ");
  const caption = [example.hooks[hook], body, defaultCTA].join("\n\n");
  function choose(i: number) {
    setIndex(i);
    setHook(0);
  }

  return (
    <details className="card group min-w-0">
      <summary className="flex cursor-pointer list-none items-center gap-3 p-4 [&::-webkit-details-marker]:hidden">
        <Film className="shrink-0 text-neutral-500" size={19} aria-hidden />
        <span className="flex min-w-0 flex-1 flex-wrap items-baseline gap-x-3 gap-y-0.5">
          <span className="text-sm font-semibold">Referencias de Instagram</span>
          <span className="text-xs text-neutral-600">
            {trialExamples.length} guiones · {trialExamples.length * 2} ganchos
          </span>
        </span>
        <ChevronDown className="shrink-0 group-open:rotate-180" size={17} aria-hidden />
      </summary>
      <div className="space-y-4 border-t border-neutral-200 p-4 text-sm">
        <p className="text-xs leading-relaxed text-neutral-600">
          Cada pareja comparte la explicación y el cierre. Elige el gancho para leer el texto completo. La
          programación se confirma en el lote.
        </p>
        <div className="grid min-w-0 gap-4 md:grid-cols-[minmax(12rem,1fr)_minmax(0,2.4fr)] md:gap-6">
          <select
            className="input w-full min-w-0 max-w-full text-base md:hidden"
            aria-label="Elegir guion"
            value={index}
            onChange={(event) => choose(Number(event.target.value))}
          >
            {trialExamples.map((item, i) => (
              <option key={i} value={i}>
                {i + 1} · {item.title}
              </option>
            ))}
          </select>
          <fieldset className="hidden min-w-0 space-y-1 md:block">
            <legend className="sr-only">Elegir guion</legend>
            {trialExamples.map((item, i) => (
              <label key={i} className="block cursor-pointer">
                <input
                  className="peer sr-only"
                  type="radio"
                  name={group + "-script"}
                  checked={i === index}
                  onChange={() => choose(i)}
                />
                <span className="flex items-baseline gap-2 rounded-lg px-3 py-2.5 text-neutral-700 hover:bg-neutral-100 peer-checked:bg-[#14171d] peer-checked:font-semibold peer-checked:text-white peer-focus-visible:outline peer-focus-visible:outline-offset-2 peer-focus-visible:outline-amber-500">
                  <span aria-hidden className={index === i ? "text-[#ffdb37]" : "text-neutral-500"}>
                    {i + 1}
                  </span>
                  {item.title}
                </span>
              </label>
            ))}
          </fieldset>
          <div className="min-w-0 space-y-4 break-words leading-relaxed">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <h3 className="text-base font-semibold">{example.angle}</h3>
              <a
                href={example.ref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-medium text-neutral-600 underline underline-offset-2 hover:text-neutral-950"
              >
                Ver reel de referencia <ExternalLink size={13} aria-hidden />
              </a>
            </div>
            <fieldset className="min-w-0 space-y-1">
              <legend className="mb-1 text-xs font-medium text-neutral-600">Elige el gancho</legend>
              {example.hooks.map((phrase, i) => (
                <label key={i} className="block cursor-pointer">
                  <input
                    type="radio"
                    className="peer sr-only"
                    name={group + "-hook"}
                    checked={hook === i}
                    onChange={() => setHook(i)}
                  />
                  <span className="flex min-h-11 items-start gap-3 rounded-lg px-3 py-2.5 text-neutral-700 hover:bg-neutral-50 peer-checked:bg-[#fff8d8] peer-checked:font-medium peer-checked:text-neutral-950 peer-focus-visible:outline peer-focus-visible:outline-offset-2 peer-focus-visible:outline-amber-500">
                    <span
                      className={
                        "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold " +
                        (hook === i ? "bg-[#ffdb37] text-neutral-950" : "bg-neutral-100 text-neutral-600")
                      }
                    >
                      {i === 0 ? "A" : "B"}
                    </span>
                    {phrase}
                    {hook === i && <Check size={15} className="ml-auto mt-1 shrink-0" aria-hidden />}
                  </span>
                </label>
              ))}
            </fieldset>
            <div className="space-y-2">
              <h4 className="text-xs font-medium text-neutral-600">Guion común y cierre</h4>
              {example.scenes.map((line) => (
                <p key={line}>{line}</p>
              ))}
              <p className="font-medium">{defaultCTA}</p>
            </div>
            <p className="border-l-2 border-[#ffdb37] pl-3 text-xs leading-relaxed text-neutral-600">
              <span className="font-semibold">En pantalla</span> · {example.visual}
            </p>
            <CopyCaption key={caption} text={caption} variant={hook === 0 ? "A" : "B"} />
          </div>
        </div>
      </div>
    </details>
  );
}
