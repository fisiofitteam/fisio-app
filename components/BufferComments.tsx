"use client";
import { useRef, useState } from "react";

type Message = {
  id: string;
  version: string;
  author: string;
  text: string;
  url: string | null;
  publishedAt: string | null;
  locked: boolean;
  canSuggest: boolean;
  kind?: string | null;
};
type Draft = { text: string; source?: string };
const button =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50";
const labels: Record<string, string> = {
  reto: "RECUPERA",
  interes: "Información",
  programa: "Programa",
  precio: "Precio",
  gracias: "Agradecimiento",
};
type Requester = (body: unknown) => Promise<any>;
export function BufferComments({
  request,
  channel,
  account,
}: {
  request: Requester;
  channel: "TikTok" | "YouTube";
  account: string;
}) {
  const [items, setItems] = useState<Message[] | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [results, setResults] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const pending = useRef(false);
  async function work(label: string, fn: () => Promise<void>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se ha podido completar la acción.");
    } finally {
      pending.current = false;
      setBusy("");
    }
  }
  function load(more = false) {
    void work("Cargando comentarios…", async () => {
      const page = await request({ op: "comments", ...(more && after ? { after } : {}) });
      if (!Array.isArray(page?.items)) throw Error("La bandeja no está disponible ahora.");
      const list = new Map<string, Message>();
      if (more) for (const m of items || []) list.set(m.id, m);
      for (const m of page.items) list.set(m.id, m);
      setItems(Array.from(list.values()));
      setAfter(page.after || null);
      // Solo conservar borradores si siguen correspondiendo al mismo comentario.
      if (!more)
        setDrafts((prev) =>
          Object.fromEntries(
            Array.from(list.values())
              .filter((m) => prev[m.version])
              .map((m) => [m.version, prev[m.version]]),
          ),
        );
    });
  }
  function change(m: Message, draft: Draft) {
    setDrafts((prev) => ({ ...prev, [m.version]: draft }));
  }
  function suggest(m: Message) {
    if (drafts[m.version]?.text.trim() && !window.confirm("¿Sustituir tu borrador por una propuesta nueva?"))
      return;
    void work("Preparando borrador…", async () => {
      const response = await request({ op: "suggest", id: m.id, version: m.version });
      if (!response?.text) throw Error("No hay sugerencia disponible. Puedes escribir una respuesta.");
      change(m, { text: response.text, source: response.source });
    });
  }
  function send(m: Message, text: string) {
    if (!text || pending.current || m.locked || results[m.id]) return;
    if (
      !window.confirm(
        "¿Publicar esta respuesta desde " + account + " en " + channel + " a @" + m.author + "?\n\n" + text,
      )
    )
      return;
    void work("Enviando respuesta pública…", async () => {
      let result = "Revisa el comentario en " + channel + " antes de responder por otra vía.";
      try {
        const response = await request({ op: "reply", id: m.id, version: m.version, text, confirmed: true });
        if (!response?.accepted) throw Error("No se pudo confirmar la respuesta. Revisa TikTok.");
        result = "Buffer ha aceptado tu respuesta.";
        change(m, { text: "" });
      } finally {
        setResults((prev) => ({ ...prev, [m.id]: result }));
      }
    });
  }
  return (
    <section
      aria-label={"Comentarios públicos de " + channel}
      className="rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">
          {channel} <span className="text-sm font-normal text-neutral-500">· {account}</span>
        </h3>
        <button type="button" className={button} disabled={!!busy} onClick={() => load()}>
          {items ? "Actualizar" : "Ver pendientes"}
        </button>
      </div>
      <p className="mt-2 text-sm text-neutral-600">
        Cada respuesta será pública y se enviará solo cuando la confirmes. Mantén los datos de salud fuera de
        los comentarios.
      </p>
      <p className="mt-2 text-xs text-neutral-500">
        Claude recibe únicamente el tipo de consulta. Los borradores se conservan mientras sigas aquí.
      </p>
      {channel === "YouTube" && (
        <p className="mt-2 text-xs leading-relaxed text-neutral-600">
          Buffer muestra los comentarios disponibles del canal, incluidos vídeos largos. Para los Shorts
          publicados por aviso móvil, usa YouTube Studio y las respuestas para copiar.
        </p>
      )}
      {busy && (
        <p role="status" className="mt-3 text-sm">
          {busy}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-red-800">
          {error}
        </p>
      )}
      {items?.length === 0 && (
        <p className="mt-3 text-sm">
          {after ? "Sin comentarios de texto en esta página." : "Sin comentarios de texto pendientes."}
        </p>
      )}
      {items?.map((m) => {
        const draft = drafts[m.version] || { text: "" };
        const done =
          results[m.id] ||
          (m.locked ? "Se ha intentado responder. Comprueba el resultado en " + channel + "." : "");
        return (
          <article key={m.id} className="mt-4 border-t pt-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="break-all">@{m.author.replace(/^@/, "")}</b>
              {m.kind && (
                <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-950">
                  {labels[m.kind]}
                </span>
              )}
              {m.url && (
                <a target="_blank" rel="noopener noreferrer" className="underline" href={m.url}>
                  Abrir en {channel} ↗
                </a>
              )}
            </div>
            <p className="my-2 whitespace-pre-wrap break-words">{m.text}</p>
            {done ? (
              <p role="status" className="text-sm font-medium">
                {done}
              </p>
            ) : (
              <fieldset disabled={!!busy} className="min-w-0">
                <label className="block text-xs font-medium">
                  Respuesta pública {draft.source ? "· Borrador " + draft.source : ""}
                  <input
                    maxLength={150}
                    className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white p-2 text-base"
                    value={draft.text}
                    onChange={(e) => change(m, { text: e.currentTarget.value })}
                  />
                </label>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {m.canSuggest ? (
                    <button type="button" className={button} onClick={() => suggest(m)}>
                      Sugerir con Claude
                    </button>
                  ) : (
                    <span className="text-xs text-neutral-600">Revisión personal</span>
                  )}
                  <span className="text-xs text-neutral-500">{draft.text.length}/150</span>
                  <button
                    type="button"
                    className="ml-auto rounded-lg bg-neutral-900 px-3 py-2 font-semibold text-white disabled:opacity-40"
                    disabled={!draft.text.trim() || draft.text.length > 150}
                    onClick={() => send(m, draft.text.trim())}
                  >
                    Responder en {channel}
                  </button>
                </div>
              </fieldset>
            )}
          </article>
        );
      })}
      {after && (
        <button type="button" className={button + " mt-4"} disabled={!!busy} onClick={() => load(true)}>
          Ver más comentarios
        </button>
      )}
    </section>
  );
}
export function ReplyHelper({ request }: { request: Requester }) {
  const [kind, pick] = useState("reto");
  const [draft, setDraft] = useState<Draft>({ text: "" });
  const [busy, working] = useState(false);
  const [status, tell] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  async function prepare() {
    if (busy || (draft.text.trim() && !confirm("¿Sustituir el borrador por una propuesta nueva?"))) return;
    working(true);
    tell("");
    try {
      const response = await request({ op: "manualSuggestion", kind });
      if (!response?.text) throw Error("No hay sugerencia disponible.");
      setDraft({ text: response.text, source: response.source });
    } catch (e) {
      tell(e instanceof Error ? e.message : "No se ha podido generar la respuesta.");
    } finally {
      working(false);
    }
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(draft.text.trim());
      tell("Copiado. Pega y revisa la respuesta en la red social.");
    } catch {
      field.current?.focus();
      field.current?.select();
      tell("Texto seleccionado. Utiliza Copiar en tu dispositivo.");
    }
  }
  return (
    <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Respuestas para copiar</h3>
        <a href="https://studio.youtube.com/" target="_blank" rel="noopener noreferrer" className={button}>
          Abrir YouTube Studio ↗
        </a>
      </div>
      <p className="text-neutral-600">
        Si un comentario se quedó fuera de Buffer, elige el motivo y adapta la respuesta. Para consultas
        clínicas, responde personalmente y evita pedir datos de salud en público.
      </p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs font-medium">
          Motivo del comentario
          <select
            value={kind}
            disabled={busy}
            onChange={(e) => {
              pick(e.currentTarget.value);
              tell("");
            }}
            className="mt-1 block rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm"
          >
            {Object.entries(labels).map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <button type="button" className={button} onClick={prepare} disabled={busy}>
          {busy ? "Preparando…" : "Preparar respuesta"}
        </button>
      </div>
      {draft.source && <p className="text-xs text-neutral-500">Borrador · {draft.source}</p>}
      <label className="block font-medium">
        Tu respuesta
        <textarea
          ref={field}
          disabled={busy}
          value={draft.text}
          onChange={(e) => {
            setDraft({ text: e.currentTarget.value });
            tell("");
          }}
          rows={2}
          className="mt-1 block w-full rounded-lg border border-neutral-300 p-2 text-base font-normal"
          placeholder="Revisa el texto antes de copiarlo."
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={button} onClick={copy} disabled={busy || !draft.text.trim()}>
          Copiar respuesta
        </button>
        {status && <span role="status">{status}</span>}
      </div>
      <p className="text-xs text-neutral-600">
        En Shorts, las direcciones de los comentarios no se pueden pulsar. Para el reto, indica que escriban
        app.fisiofitteam.com/reto en el navegador. Si buscan ayuda individual, en app.fisiofitteam.com/metodo
        pueden hablar con el equipo por WhatsApp.
      </p>
    </section>
  );
}
