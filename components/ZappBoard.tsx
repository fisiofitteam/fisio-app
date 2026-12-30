"use client";

import { useEffect, useRef, useState, useTransition, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Check, ChevronDown, CircleCheck, Copy, ExternalLink, MessageCircle } from "lucide-react";
import type { ZappItem } from "@/lib/zapp-board";

const zappUrl = "https://zapp.skalex.pro/business/ig-automations";
const rulePattern = String.raw`https://zapp\.skalex\.pro/business/ig-automations/[A-Za-z0-9_\-]{6,80}/?`;
const statuses = {
  pending: { label: "Pendiente", color: "pill-warn" },
  verified: { label: "Comprobada", color: "pill-ok" },
  draft: {
    label: "Borrador",
    color: "rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800",
  },
  review: { label: "Por revisar", color: "pill-block" },
};
const kinds = {
  resource: "Recurso",
  conversation: "Conversación",
  signup: "Inscripción",
  review: "Revisión manual",
};
const filters = { pending: "Pendientes", verified: "Comprobadas", all: "Todas" };
type Filter = keyof typeof filters;
const checkedDate = new Intl.DateTimeFormat("es-ES", {
  timeZone: "Europe/Madrid",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

function Destination({ href, label }: { href: string; label: string }) {
  if (!/^(https:\/\/|\/(?![\/\\]))/i.test(href)) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="inline-flex min-w-0 max-w-full items-center gap-1 font-semibold text-neutral-800 underline decoration-amber-400 decoration-2 underline-offset-4 hover:decoration-current"
    >
      <span className="min-w-0">{label}</span>
      <ExternalLink size={13} className="shrink-0" aria-hidden />
    </a>
  );
}

function CopyText({ label, text }: { label: string; text: string }) {
  const [status, setStatus] = useState("");
  useEffect(() => {
    if (!status) return;
    const timeout = setTimeout(() => setStatus(""), 3000);
    return () => clearTimeout(timeout);
  }, [status]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setStatus("Copiado");
    } catch {
      setStatus("Selecciona el texto y cópialo manualmente.");
    }
  }

  return (
    <div className="rounded-lg bg-neutral-50 px-3 pb-3 pt-1.5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-semibold">{label}</h4>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-md px-2 py-2 text-xs font-medium hover:bg-neutral-100"
          aria-label={"Copiar " + label.toLowerCase()}
          onClick={copy}
        >
          {status === "Copiado" ? <Check size={14} aria-hidden /> : <Copy size={14} aria-hidden />}
          <span aria-live="polite">{status || "Copiar"}</span>
        </button>
      </div>
      <p className="whitespace-pre-wrap text-neutral-700">{text}</p>
    </div>
  );
}

function CheckForm({ item, onSaved }: { item: ZappItem; onSaved: () => void }) {
  const router = useRouter();
  const [state, setState] = useState(item.state === "pending" ? "" : item.state);
  const [saving, setSaving] = useState(false);
  const [refreshing, startTransition] = useTransition();
  const [error, setError] = useState("");
  const needsName = state === "verified" || state === "draft";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving || refreshing || !state) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) || "").trim();
    const ruleName = field("ruleName");
    const ruleUrl = field("ruleUrl");
    const note = field("note");
    if (needsName && !ruleName) return setError("Indica el nombre de la regla.");
    if (state === "review" && !note) return setError("Indica qué falta por revisar.");
    setError("");
    setSaving(true);
    try {
      const { id, signature, revision } = item;
      const response = await fetch("/api/fisio/contenido/zapp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, signature, revision, state, ruleName, ruleUrl, note }),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        setError(
          typeof result?.error === "string"
            ? result.error
            : "No se pudo confirmar el registro. Recarga la página para comprobarlo.",
        );
        return;
      }
      onSaved();
      startTransition(() => router.refresh());
    } catch {
      setError("Se perdió la conexión. Recarga la página para comprobar si se guardó.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} aria-label="Registrar comprobación">
      <fieldset disabled={saving || refreshing} className="min-w-0 space-y-3">
        <legend className="sr-only">Comprobación de la regla</legend>
        <p className="text-xs leading-relaxed text-neutral-600">
          Anota lo que has comprobado en Zapp. Guardar aquí no modifica la regla ni envía mensajes.
        </p>
        <label className="block font-medium">
          Estado de la regla
          <select
            className="input mt-1 font-normal"
            name="state"
            required
            value={state}
            onChange={(e) => setState(e.currentTarget.value)}
          >
            <option value="" disabled>
              Selecciona un estado
            </option>
            <option value="verified">Comprobada en Zapp</option>
            <option value="draft">Borrador en Zapp</option>
            <option value="review">Por revisar</option>
            <option value="pending">Pendiente</option>
          </select>
        </label>
        <label className="block font-medium">
          Nombre de la regla{!needsName && <span className="font-normal text-neutral-500"> (opcional)</span>}
          <input
            className="input mt-1 font-normal"
            name="ruleName"
            required={needsName}
            maxLength={100}
            defaultValue={item.ruleName}
          />
        </label>
        <label className="block font-medium">
          URL de la regla en Zapp
          {state !== "verified" && <span className="font-normal text-neutral-500"> (opcional)</span>}
          <input
            className="input mt-1 font-normal"
            name="ruleUrl"
            type="url"
            required={state === "verified"}
            pattern={rulePattern}
            maxLength={190}
            title="Pega el enlace de una regla concreta de Zapp."
            placeholder={zappUrl + "/…"}
            defaultValue={item.ruleUrl}
          />
        </label>
        <label className="block font-medium">
          {state === "review" ? "Motivo de la revisión" : "Nota (opcional)"}
          <textarea
            className="input mt-1 block font-normal"
            name="note"
            maxLength={360}
            rows={2}
            required={state === "review"}
            defaultValue={item.note}
          />
        </label>
        {error && (
          <p role="alert" className="text-red-700">
            {error}
          </p>
        )}
        <button type="submit" className="btn btn-primary w-full disabled:opacity-60">
          {saving || refreshing ? "Guardando…" : "Guardar comprobación"}
        </button>
      </fieldset>
    </form>
  );
}

function Details({ item }: { item: ZappItem }) {
  const suggested = (
    <div className="space-y-2">
      {item.publicReply && <CopyText label="Respuesta pública sugerida" text={item.publicReply} />}
      {item.dm && <CopyText label="DM sugerido" text={item.dm} />}
    </div>
  );
  return (
    <div className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="font-medium">Instagram · {item.publication || "Sin estado"}</span>
        {item.instagramUrl && <Destination href={item.instagramUrl} label="Ver publicación" />}
        {item.mediaId && <span className="text-xs text-neutral-600">ID de publicación · {item.mediaId}</span>}
        {item.pieceUrl && <Destination href={item.pieceUrl} label="Ver ficha" />}
        {item.resourceUrl && <Destination href={item.resourceUrl} label="Abrir recurso" />}
      </div>
      {item.state !== "verified" && !item.mediaId && /programad/i.test(item.publication) && (
        <p className="rounded-lg bg-amber-50 p-3 text-amber-800">
          Espera al enlace de Instagram para asociar una regla específica. Si ya hay una regla para cualquier
          publicación, comprueba el recurso.
        </p>
      )}
      <div className="space-y-1">
        <h3 className="font-semibold">
          {kinds[item.kind]} ·{" "}
          {item.keyword ? "Palabra clave «" + item.keyword + "»" : "Sin palabra confirmada"}
        </h3>
        {item.state !== "verified" && item.reason && <p>{item.reason}</p>}
        {item.evidence && item.reason !== item.evidence && (
          <p className="text-neutral-600">{item.evidence}</p>
        )}
      </div>
      {item.caption && (
        <details>
          <summary className="cursor-pointer py-1 font-medium">Texto completo de la publicación</summary>
          <p className="mt-1 whitespace-pre-wrap text-neutral-700">{item.caption}</p>
        </details>
      )}
      {(item.publicReply || item.dm) &&
        (item.state === "verified" ? (
          <details>
            <summary className="cursor-pointer py-1 font-medium">Ver textos sugeridos</summary>
            {suggested}
          </details>
        ) : (
          suggested
        ))}
    </div>
  );
}

function Entry({ item, expanded, toggle }: { item: ZappItem; expanded: boolean; toggle: () => void }) {
  const section = useRef<HTMLElement>(null);
  const [saved, setSaved] = useState(false);
  const verified = item.state === "verified";
  const status = statuses[item.state] ?? statuses.review;
  const when = [item.date.split("-").reverse().join("/"), item.time].filter(Boolean).join(" ");
  const form = (
    <CheckForm key={item.signature + ":" + item.revision} item={item} onSaved={() => setSaved(true)} />
  );

  useEffect(() => {
    if (expanded) section.current?.scrollIntoView({ block: "nearest" });
  }, [expanded]);

  useEffect(() => {
    if (!saved) return;
    const timeout = setTimeout(() => setSaved(false), 5000);
    return () => clearTimeout(timeout);
  }, [saved]);

  return (
    <article
      ref={section}
      className={
        "card min-w-0 scroll-mt-6 p-0 [overflow-wrap:anywhere] " + (expanded ? "border-amber-300" : "")
      }
    >
      <h2>
        <button
          type="button"
          aria-expanded={expanded}
          onClick={toggle}
          className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left hover:bg-neutral-50"
        >
          <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 lg:flex-nowrap">
            <span className="order-1 min-w-0 flex-1 basis-full font-semibold lg:order-none lg:basis-0">
              {item.title || "Publicación de Instagram"}
            </span>
            <span className="text-xs tabular-nums text-neutral-600">
              {when || "Sin fecha"}
              {item.version && " · Versión " + item.version}
            </span>
            {item.keyword && (
              <span className="max-w-full rounded-md bg-neutral-100 px-2 py-1 text-xs font-semibold lg:max-w-[12rem]">
                {item.keyword}
              </span>
            )}
            <span className={status.color}>{status.label}</span>
          </span>
          <ChevronDown
            size={17}
            aria-hidden
            className={"shrink-0 text-neutral-500 transition-transform " + (expanded ? "rotate-180" : "")}
          />
        </button>
      </h2>
      {(expanded || verified || item.ruleName || item.ruleUrl || item.checkedAt) && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-4 pb-3 text-xs text-neutral-600">
          {item.ruleUrl ? (
            <Destination href={item.ruleUrl} label={item.ruleName || "Abrir regla"} />
          ) : (
            item.ruleName
          )}
          {item.checkedAt ? (
            <span>
              Última comprobación ·{" "}
              <time dateTime={item.checkedAt}>{checkedDate.format(new Date(item.checkedAt))}</time>
            </span>
          ) : (
            <span>Sin comprobación registrada</span>
          )}
        </div>
      )}
      {expanded && (
        <div className="grid min-w-0 items-start gap-4 border-t border-neutral-200 p-4 xl:grid-cols-[minmax(0,1fr)_minmax(330px,38%)]">
          <Details item={item} />
          <div
            onChange={() => setSaved(false)}
            className="min-w-0 space-y-3 rounded-lg border border-neutral-200 p-3"
          >
            {saved && (
              <p role="status" className="flex items-center gap-1.5 font-medium text-emerald-700">
                <CircleCheck size={16} aria-hidden /> Comprobación guardada
              </p>
            )}
            {item.note && <p className="whitespace-pre-wrap text-neutral-700">{item.note}</p>}
            {verified ? (
              <details key={item.revision}>
                <summary className="cursor-pointer font-semibold">Modificar registro</summary>
                <div className="pt-2">{form}</div>
              </details>
            ) : (
              <>
                <h3 className="font-semibold">Registrar comprobación</h3>
                {form}
              </>
            )}
          </div>
        </div>
      )}
    </article>
  );
}

export default function ZappBoard({
  items,
  feedUnavailable = false,
}: {
  items: ZappItem[];
  feedUnavailable?: boolean;
}) {
  const params = useSearchParams();
  const itemId = params.get("item");
  const selected = items.find((item) => item.id === itemId);
  const verified = items.filter((item) => item.state === "verified").length;
  const counts = { pending: items.length - verified, verified, all: items.length };
  const group = params.get("estado");
  // Un enlace directo debe abrir también una regla que haya cambiado de grupo.
  const groupOf = (item: ZappItem) => (item.state === "verified" ? "verified" : "pending");
  let filter: Filter = "pending";
  if (group === "all") filter = "all";
  else if (selected) filter = groupOf(selected);
  else if (group === "verified" || (!group && !counts.pending && verified > 0)) filter = "verified";
  const visible = items.filter((item) => filter === "all" || groupOf(item) === filter);

  function show(next: Filter, id?: string) {
    const url = new URL(window.location.href);
    url.searchParams.set("estado", next);
    if (id) url.searchParams.set("item", id);
    else url.searchParams.delete("item");
    window.history.replaceState(null, "", url);
  }

  return (
    <section className="min-w-0 space-y-4 pb-12 text-sm text-neutral-900">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 max-w-2xl space-y-1">
          <h1 className="flex items-center gap-2 text-xl font-bold sm:text-2xl">
            <MessageCircle size={23} className="shrink-0" aria-hidden /> Comentarios de Instagram
          </h1>
          <p className="text-neutral-600">
            Aquí ves las piezas aprobadas en FisioFit y las publicaciones recientes de @fisiofitcross que
            piden un comentario. La fecha indica cuándo se revisó la regla en Zapp. Puede haber cambios
            posteriores.
          </p>
        </div>
        <a
          className="btn btn-primary inline-flex items-center gap-2"
          href={zappUrl}
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir Zapp <ExternalLink size={15} aria-hidden />
        </a>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-1.5">
          {(Object.keys(filters) as Filter[]).map((key) => (
            <button
              type="button"
              key={key}
              aria-pressed={filter === key}
              className={"btn px-3 " + (filter === key ? "btn-primary" : "btn-ghost")}
              onClick={() => show(key)}
            >
              {filters[key]} <span className="ml-1 tabular-nums">{counts[key]}</span>
            </button>
          ))}
        </div>
        <span className="text-xs text-neutral-600">Hora de Madrid</span>
      </div>
      {itemId && !selected && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-800">
          La publicación del enlace ya no está en la lista.
        </p>
      )}
      {feedUnavailable && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-amber-950">
          No se han podido consultar los últimos posts de Instagram. Solo se muestran las piezas de FisioFit.
        </p>
      )}
      {!counts.pending && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-lg bg-emerald-50 p-3 font-medium text-emerald-800"
        >
          <CircleCheck size={17} aria-hidden /> No hay comprobaciones pendientes en esta lista.
        </p>
      )}
      <div className="space-y-2">
        {visible.map((item) => (
          <Entry
            key={item.id}
            item={item}
            expanded={item.id === itemId}
            toggle={() => show(filter, item.id === itemId ? undefined : item.id)}
          />
        ))}
        {!visible.length && filter === "verified" && (
          <p className="card text-neutral-600">Todavía no hay reglas comprobadas.</p>
        )}
      </div>
    </section>
  );
}
