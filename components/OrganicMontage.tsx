"use client";

import { versionNames } from "@/lib/organic-trials";
import { useEffect, useRef, useState } from "react";

type Props = {
  onReady: (files: File[]) => void | Promise<void>;
  disabled: boolean;
};

function Preview({ file, letter }: { file: File; letter: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (!src) return null;
  return (
    <div className="min-w-0 text-center">
      <video
        src={src}
        className="mx-auto aspect-[9/16] w-full max-w-[164px] rounded-lg"
        aria-label={"Montaje " + letter}
        controls
        playsInline
        preload="metadata"
      />
      <a
        href={src}
        download={file.name}
        className="mt-1 inline-block py-1 text-xs font-medium text-amber-900 underline"
      >
        Descargar {letter}
      </a>
    </div>
  );
}

export function OrganicMontage({ onReady, disabled }: Props) {
  const [body, setBody] = useState<File | null>(null);
  const [hooks, setHooks] = useState<File[]>([]);
  const [results, setResults] = useState<File[]>([]);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const locked = Boolean(status) || sending || disabled;

  function reset() {
    setResults([]);
    setError("");
  }
  async function render() {
    if (!body || locked || active.current) return;
    const controller = new AbortController();
    active.current = controller;
    setStatus("Comprobando audio y vídeo…");
    reset();
    try {
      const { makeMontages } = await import("../lib/organic-montage");
      if (controller.signal.aborted) return;
      const files = await makeMontages(body, hooks, controller.signal, (letter, n) =>
        setStatus("Montando " + letter + " · " + n + " %"),
      );
      if (!controller.signal.aborted) setResults(files);
    } catch (e) {
      if (!controller.signal.aborted) {
        const message = e instanceof Error ? e.message : "";
        setError(
          /^(El |Falta|Usa |No se |Hace falta|Se |Comprueba|Cada |Elige )/.test(message)
            ? message
            : "No se pudo completar el montaje. Prueba en Chrome con clips MP4 H.264 y AAC o carga las versiones ya editadas.",
        );
      }
    } finally {
      active.current = null;
      setStatus("");
    }
  }

  const field =
    "mt-1 block w-full min-w-0 truncate text-xs file:mr-2 file:rounded-md file:border-0 file:bg-neutral-100 file:px-2 file:py-2 file:font-medium file:text-neutral-800";
  const button =
    "rounded-lg bg-amber-300 px-3 py-2 text-xs font-semibold text-neutral-950 hover:bg-amber-400 disabled:opacity-50";
  return (
    <details className="rounded-xl border border-neutral-200 bg-white p-3 text-sm text-neutral-900">
      <summary className="cursor-pointer font-semibold">
        Montar varios ganchos con una sola explicación
      </summary>
      <p className="mt-2 text-xs leading-relaxed text-neutral-600">
        Usa clips verticales MP4 o MOV ya recortados y con sonido. Cada gancho se unirá al cuerpo y al cierre.
        El montaje se hace en este dispositivo y se ajusta al centro en 9:16. Cada versión debe durar de 3 a
        120 s.
      </p>
      <fieldset disabled={locked} className="my-3 grid min-w-0 gap-3 sm:grid-cols-2">
        <label className="min-w-0 text-xs font-medium">
          Explicación y cierre
          <input
            type="file"
            accept=".mp4,.mov,video/mp4,video/quicktime"
            className={field}
            onChange={(e) => {
              reset();
              setBody(e.currentTarget.files?.[0] ?? null);
            }}
          />
        </label>
        <label className="min-w-0 text-xs font-medium">
          Ganchos (elige de dos a cinco)
          <input
            type="file"
            accept=".mp4,.mov,video/mp4,video/quicktime"
            multiple
            className={field}
            onChange={(e) => {
              reset();
              setHooks(Array.from(e.currentTarget.files ?? []));
            }}
          />
        </label>
      </fieldset>
      {hooks.length > versionNames.length || hooks.length === 1 ? (
        <p className="mb-2 text-xs text-amber-900">Selecciona de dos a cinco archivos a la vez.</p>
      ) : (
        hooks.map((f, i) => (
          <p key={i} className="mb-1 truncate text-xs text-neutral-600">
            {versionNames[i]} · {f.name}
          </p>
        ))
      )}
      <div aria-live="polite">
        {error && <p className="my-2 text-xs text-red-700">{error}</p>}
        {status && (
          <div className="flex items-center justify-between gap-2 text-xs">
            <span>{status}</span>
            <button type="button" className="p-2 underline" onClick={() => active.current?.abort()}>
              Cancelar
            </button>
          </div>
        )}
      </div>
      {results.length ? (
        <>
          <div className="my-3 grid grid-cols-[repeat(auto-fit,minmax(min(150px,100%),1fr))] gap-2">
            {results.map((file, i) => (
              <Preview key={file.name} file={file} letter={versionNames[i]} />
            ))}
          </div>
          <p className="mb-2 text-xs text-neutral-600">
            Revisa el sonido, el encuadre y el corte. Al usar estos vídeos sustituirás los de la ficha.
          </p>
          <button
            type="button"
            disabled={locked}
            className={button}
            onClick={async () => {
              setSending(true);
              try {
                await onReady(results);
              } catch {
                setError("No se pudieron cargar las versiones. Puedes descargarlas y volver a intentarlo.");
              } finally {
                setSending(false);
              }
            }}
          >
            {sending ? "Cargando…" : "Usar estas versiones"}
          </button>
        </>
      ) : (
        !status && (
          <button
            type="button"
            onClick={render}
            className={button}
            disabled={locked || !body || hooks.length < 2 || hooks.length > versionNames.length}
          >
            Montar y revisar
          </button>
        )
      )}
    </details>
  );
}
