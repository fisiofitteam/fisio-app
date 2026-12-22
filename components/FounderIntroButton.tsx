"use client";

import { useId, useRef, useState } from "react";

function groupLink(raw: string | null) {
  if (!raw || raw.includes("DEMO_GROUP_LINK")) return null;
  try {
    const url = new URL(raw.trim());
    if (url.origin !== "https://chat.whatsapp.com" || url.username || url.password ||
        !/^\/[A-Za-z0-9_-]+\/?$/.test(url.pathname)) return null;
    return url.href;
  } catch {
    return null;
  }
}

function introduction(fullName: string) {
  const name = fullName.trim().split(/\s+/)[0];
  const greeting = name ? `¡Muy buenas, ${name}!` : "¡Muy buenas!";
  return `${greeting} 👋 Soy Ales, fisio y fundador de FisioFit Team.

Quería pasarme por aquí para darte la bienvenida personalmente. ¡Gracias por confiar en nosotros! Si en algún momento necesitas algo de mí, me tienes por este grupo.

¡Vamos a por ello! ⚡`;
}

type Props = { patientId: string; patientName: string; whatsappGroupUrl: string | null };

export function FounderIntroButton({ patientId, patientName, whatsappGroupUrl }: Props) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState(() => introduction(patientName));
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "manual">("idle");
  const group = groupLink(whatsappGroupUrl);

  async function copyAndOpen() {
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      setStatus("manual");
      input.current?.focus();
      input.current?.select();
      return;
    }
    setStatus("copied");
    // En móviles puede bloquearse la pestaña tras el permiso de copia.
    // El enlace manual permanece disponible y nunca contiene el mensaje.
    if (group && dialog.current?.open) window.open(group, "_blank", "noopener,noreferrer");
  }

  return (
    <>
      <button type="button" aria-haspopup="dialog"
        className="inline-flex items-center gap-1.5 rounded-lg bg-neutral-950 px-3 py-2 text-xs font-semibold text-white hover:bg-neutral-800"
        onClick={() => { setStatus("idle"); dialog.current?.showModal(); }}>
        <span aria-hidden="true">👋</span> Presentarme en el grupo
      </button>
      <dialog ref={dialog} aria-labelledby={titleId}
        className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl bg-white p-5 text-neutral-900 shadow-xl backdrop:bg-black/40">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-base font-semibold break-words" id={titleId}>Grupo de {patientName}</h2>
          <button type="button" onClick={() => dialog.current?.close()} aria-label="Cerrar"
            className="rounded px-2 text-xl leading-6 text-neutral-600 hover:bg-neutral-100">×</button>
        </div>
        <p className="mt-2 text-sm text-neutral-600">
          Revisa tu presentación. Tendrás que pegarla y enviarla tú en WhatsApp.
        </p>
        <textarea ref={input} rows={9} aria-label="Tu presentación" value={message}
          className="my-3 block w-full resize-y rounded-xl border border-neutral-300 bg-white p-3 text-base leading-snug text-neutral-900"
          readOnly={status === "copying"}
          onChange={e => { setMessage(e.target.value); setStatus("idle"); }} />
        {!group && (
          <p className="mb-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            Falta un enlace de grupo válido. Puedes copiar el mensaje o{" "}
            <a className="font-semibold underline" href={`/fisio/paciente/${patientId}/info#whatsapp-group`}
              onClick={() => dialog.current?.close()}>añadir el enlace en la ficha</a>.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-3">
          <button type="button" disabled={!message.trim() || status === "copying"} onClick={copyAndOpen}
            className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            {status === "copying" ? "Copiando…" : group ? "Copiar y abrir grupo" : "Copiar mensaje"}
          </button>
          {group && (status === "copied" || status === "manual") && (
            <a href={group} target="_blank" rel="noopener noreferrer"
              className="text-sm font-semibold text-emerald-800 underline">Abrir grupo ↗</a>
          )}
        </div>
        <p role="status" className="mt-2 text-sm text-neutral-700">
          {status === "manual" && "No se ha podido copiar. Copia el texto seleccionado antes de abrir el grupo."}
          {status === "copied" && "Mensaje copiado. Pégalo en el grupo y pulsa enviar."}
        </p>
      </dialog>
    </>
  );
}
