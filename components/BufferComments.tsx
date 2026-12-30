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
};
type Draft = { text: string; source?: string };
const button =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50";
export function BufferComments({ request }: { request: (body: unknown) => Promise<any> }) {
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
      !window.confirm("¿Publicar esta respuesta visible para todos en TikTok a @" + m.author + "?\n\n" + text)
    )
      return;
    void work("Enviando respuesta pública…", async () => {
      let result = "Revisa el comentario en TikTok antes de responder por otra vía.";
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
      aria-label="Comentarios públicos de TikTok"
      className="rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h3 className="font-semibold">Comentarios de TikTok</h3>
        <button type="button" className={button} disabled={!!busy} onClick={() => load()}>
          {items ? "Actualizar" : "Ver pendientes"}
        </button>
      </div>
      <p className="mt-2 text-sm text-neutral-600">
        Cada respuesta será pública y se enviará solo cuando la confirmes. Mantén los datos de salud fuera de
        los comentarios.
      </p>
      <p className="mt-2 text-xs text-neutral-500">
        Para sugerir una respuesta, la IA recibe solo el tipo de consulta. Los borradores se conservan
        mientras sigas aquí.
      </p>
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
          results[m.id] || (m.locked ? "Se ha intentado responder. Comprueba el resultado en TikTok." : "");
        return (
          <article key={m.id} className="mt-4 border-t pt-4 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <b className="break-all">@{m.author}</b>
              {m.url && (
                <a target="_blank" rel="noopener noreferrer" className="underline" href={m.url}>
                  Abrir en TikTok ↗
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
                      Sugerir respuesta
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
                    Publicar respuesta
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
