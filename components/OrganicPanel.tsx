"use client";
import { ZappCtaHint } from "./ZappCtaHint";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { put } from "@vercel/blob/client";
import { OrganicMontage } from "./OrganicMontage";
import { niceDate, madridMinute } from "@/lib/trial-reels";
import {
  type Experiment,
  type Goal,
  type Cut,
  labels,
  verdict,
  timetable,
  versionNames,
  styles,
  rate,
  stageNames,
  phaseNames,
} from "@/lib/organic-trials";
type Summary = {
  id: string;
  title: string;
  status: string;
  shareAt: string;
  goal: Goal;
  keyword: string;
  versions: { name: string; style: string }[];
  winner: string | null;
  shared?: string;
};
type Row = {
  id: string;
  title: string;
  status: string;
  shareAt: string;
  revision: number;
  data: Experiment;
  valid: boolean;
};
type Item = {
  row: Row | null;
  piece: { id: string; day: string; title: string; caption: string | null; keyword: string | null } | null;
};
const api = "/api/fisio/contenido/organic";
const input = "block w-full rounded-lg border border-neutral-300 bg-white p-2 text-sm text-neutral-900";
const btn =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium hover:bg-neutral-50 disabled:opacity-50";
const primary =
  "inline-flex items-center justify-center rounded-lg bg-neutral-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-neutral-700 disabled:opacity-50";
const blank = (i: number): Cut => ({
  name: versionNames[i],
  style: "Otro",
  phase: "queued",
  due: "",
  video: "",
  cover: "",
});
async function request(path: string, body?: unknown) {
  const r = await fetch(api + path, {
    cache: "no-store",
    ...(body
      ? { method: "POST", body: JSON.stringify(body), headers: { "Content-Type": "application/json" } }
      : {}),
  });
  const result = await r.json().catch(() => null);
  if (!r.ok || !result) throw new Error(result?.error || "Actualiza la página y comprueba la conexión.");
  return result;
}
async function upload(file: File, cover: boolean) {
  if (!file.size || file.size > (cover ? 6000000 : 150000000))
    throw Error(cover ? "La portada debe pesar menos de 6 MB." : "Cada vídeo debe pesar menos de 150 MB.");
  if (file.type !== (cover ? "image/jpeg" : "video/mp4"))
    throw Error(cover ? "Elige una portada JPG." : "Elige un vídeo MP4.");
  if (!cover) {
    const { checkOrganicVideo } = await import("@/lib/organic-codec");
    await checkOrganicVideo(file);
  }
  const ticket = await request("", { op: "ticket", ext: cover ? "jpg" : "mp4" });
  const result = await put(ticket.path, file, {
    token: ticket.token,
    access: "private",
    contentType: file.type,
  });
  if (result.pathname !== ticket.path) throw Error("La carga no se ha completado.");
  return ticket.file as string;
}
const videoUrl = (key: string) => api + "/media?file=" + encodeURIComponent(key);

function ReviewPlayer({ cut }: { cut: Cut }) {
  const [unavailable, setUnavailable] = useState(false);
  return (
    <div>
      <video
        aria-label={"Vista previa de la versión " + cut.name}
        controls
        playsInline
        preload="metadata"
        className="mx-auto my-2 aspect-[9/16] w-full max-w-[190px] rounded-lg bg-neutral-900"
        src={videoUrl(cut.preview || cut.video)}
        poster={cut.cover ? videoUrl(cut.cover) : undefined}
        onError={() => setUnavailable(true)}
        onLoadedMetadata={(event) => {
          const player = event.currentTarget;
          if (player.videoWidth === 0 || player.videoHeight === 0) {
            player.pause();
            setUnavailable(true);
          } else setUnavailable(false);
        }}
        onPlaying={(event) => {
          const player = event.currentTarget;
          if (!player.videoWidth || !player.videoHeight) {
            player.pause();
            setUnavailable(true);
          }
        }}
      />
      {unavailable && (
        <p role="alert" className="mb-2 text-sm text-red-800">
          No se ha podido reproducir la imagen.{" "}
          <a className="underline" href={videoUrl(cut.video)} download={"Reel-" + cut.name + ".mp4"}>
            Descargar el original
          </a>
        </p>
      )}
    </div>
  );
}

function History({ list }: { list: Summary[] }) {
  const rows = list.filter((r) => ["review", "shared"].includes(r.status));
  if (!rows.length) return null;
  const counts = new Map<string, { n: number; wins: number }>();
  for (const r of rows) {
    if (!r.winner || new Set(r.versions.map((v) => v.style)).size !== r.versions.length) continue;
    for (const v of r.versions) {
      if (v.style === "Otro") continue;
      const key = v.style + " · " + (r.keyword || labels[r.goal]);
      const stat = counts.get(key) || { n: 0, wins: 0 };
      stat.n++;
      if (v.name === r.winner) stat.wins++;
      counts.set(key, stat);
    }
  }
  return (
    <details className="mt-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Qué arranques han funcionado · {rows.length} pruebas cerradas
      </summary>
      <p className="mt-2 text-xs text-neutral-500">
        Victorias por objetivo entre versiones con enfoques distintos y datos suficientes. Si también cambió
        el montaje, se evalúa el vídeo completo.
      </p>
      {Array.from(counts, ([label, value]) => (
        <div key={label} className="mt-2 flex justify-between gap-4 border-b pb-2">
          <span>{label}</span>
          <b>
            {value.wins} de {value.n}
          </b>
        </div>
      ))}
      {!counts.size && <p className="pt-2">Todavía no hay resultados concluyentes por enfoque.</p>}
    </details>
  );
}

export function OrganicPanel({ list, id, pieceId }: { list: Summary[]; id?: string; pieceId?: string }) {
  const params = useSearchParams(),
    router = useRouter();
  const [item, setItem] = useState<Item | null>(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState("");
  const [dirty, setDirty] = useState(false),
    [time, setTime] = useState("20:00");
  const [data, setData] = useState<Experiment>({
    ai: false,
    goal: "shares",
    keyword: "",
    caption: "",
    cuts: [blank(0), blank(1)],
  });
  const selected = !!(id || pieceId);
  function go(target?: string) {
    const q = new URLSearchParams(params.toString());
    q.delete("testPiece");
    q.delete("organic");
    if (target) q.set("organic", target);
    router.push("/fisio/contenido/calendario?" + q.toString());
  }
  async function load(target?: string) {
    const result: Item = await request(
      target ? "?id=" + encodeURIComponent(target) : "?piece=" + encodeURIComponent(pieceId || ""),
    );
    setItem(result);
    if (result.row) {
      setData(result.row.data);
      setTime(madridMinute(result.row.shareAt).slice(-5));
    } else if (result.piece) {
      const p = result.piece,
        keyword = p.keyword || (/\bRECUPERA\b/.test(p.caption || "") ? "RECUPERA" : "");
      setData({
        ai: false,
        goal: keyword ? "leads" : "shares",
        keyword,
        caption: p.caption || "",
        cuts: [blank(0), blank(1)],
      });
    }
    setDirty(false);
  }
  useEffect(() => {
    if (selected) void load(id).catch((e) => setError(e.message));
  }, [id, pieceId]);
  const row = item?.row,
    piece = item?.piece;
  const draft = !row || row.status === "draft";
  const plan = piece ? timetable(piece.day, time, data.cuts.length) : null;
  const ready = row && ["review", "shared"].includes(row.status);
  const result = verdict(data);
  function change(fields: Partial<Experiment>) {
    setDirty(true);
    setError("");
    setData({ ...data, ...fields });
  }
  const patch = (i: number, d: Partial<Cut>) =>
    change({ cuts: data.cuts.map((c, k) => (k === i ? { ...c, ...d } : c)) });
  async function work(label: string, fn: () => Promise<void>) {
    setError("");
    setBusy(label);
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Inténtalo de nuevo.");
    } finally {
      setBusy("");
    }
  }
  async function filesReady(files: File[]) {
    await work("Subiendo los montajes privados…", async () => {
      const cuts: Cut[] = [];
      for (const [i, file] of files.entries()) cuts.push({ ...blank(i), video: await upload(file, false) });
      change({ cuts });
    });
  }
  function action(op: string, name?: string) {
    if (
      op === "approve" &&
      !confirm(
        "¿Enviar las " +
          data.cuts.length +
          " versiones a @fisiofitcross en las fechas indicadas, solo como pruebas? Compartir con seguidores seguirá siendo manual.",
      )
    )
      return;
    if (
      op === "cancel" &&
      !confirm("¿Detener los envíos pendientes? Las pruebas que ya están en Instagram seguirán allí.")
    )
      return;
    if (
      op === "shared" &&
      !confirm(
        "Confirma solo si ya has pulsado Compartir con todos en Instagram para la versión " +
          name +
          ". Se vinculará al calendario.",
      )
    )
      return;
    void work(
      op === "approve" ? "Comprobando archivos y conexión con Instagram…" : "Guardando…",
      async () => {
        const ref = { op, revision: row?.revision || 0 };
        const saved = await request(
          "",
          op === "draft"
            ? { ...ref, ...data, pieceId: piece?.id, time }
            : { ...ref, id: row?.id, name, account: "fisiofitcross" },
        );
        if (saved.id && !id) go(saved.id);
        else await load(row?.id);
        router.refresh();
      },
    );
  }
  return (
    <section
      aria-label="Pruebas de reels grabados"
      className="mb-5 rounded-xl border border-neutral-200 bg-white p-4 text-neutral-900 shadow-sm"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="text-base font-bold">Probar versiones antes de publicar</h2>
          <p className="mt-1 text-xs text-neutral-500">
            Reels grabados · 24 h por versión · Tú decides cuál compartir
          </p>
        </div>
        {selected && (
          <button
            className={btn}
            disabled={!!busy}
            onClick={() => {
              if (!dirty || confirm("¿Salir sin guardar los cambios?")) go();
            }}
          >
            Cerrar
          </button>
        )}
      </div>
      {!selected && (
        <>
          {!list.length && (
            <p className="pt-3 text-sm">
              Pulsa “Probar versiones” en un reel del calendario para comparar de dos a cinco montajes.
            </p>
          )}
          <div className="mt-2 grid max-h-60 gap-2 overflow-auto sm:grid-cols-2">
            {list.map((x) => (
              <button
                key={x.id}
                onClick={() => go(x.id)}
                className="min-w-0 rounded-lg border bg-neutral-50 px-3 py-2 text-left hover:border-amber-500"
              >
                <div className="flex flex-wrap items-center justify-between gap-1 text-xs">
                  <b>
                    {niceDate(x.shareAt, true)} · {x.versions.length} versiones
                  </b>
                  <span className="rounded bg-amber-100 px-2 py-1 text-amber-950">
                    {stageNames[x.status]} {x.shared || x.winner}
                  </span>
                </div>
                <div className="mt-1 truncate text-sm font-medium">{x.title}</div>
              </button>
            ))}
          </div>
          <History list={list} />
        </>
      )}
      {selected && !item && !error && <p className="my-4 text-sm">Cargando versiones…</p>}
      {selected && item && (
        <>
          <div className="mb-4 mt-5 flex flex-wrap items-center gap-2">
            <span className="rounded-md bg-amber-100 px-2 py-1 text-xs font-semibold">
              {stageNames[row?.status || "draft"]}
            </span>
            <h3 className="text-lg font-semibold">{piece?.title || row?.title || "Reel"}</h3>
          </div>
          {row && !row.valid && row.status !== "shared" && (
            <p className="mb-3 text-sm text-red-800">
              La pieza ha cambiado de fecha, permisos o estado. Revisa el calendario antes de continuar.
            </p>
          )}
          {ready && (
            <div className="mb-4 rounded-lg bg-neutral-900 p-4 text-white">
              <div className="font-bold text-amber-300">
                {data.shared
                  ? "Has compartido la versión " + data.shared
                  : result.version
                    ? "Recomendada · Versión " + result.version
                    : "Sin ganadora clara"}
              </div>
              <p className="mt-1 text-sm">{result.reason}</p>
              {!data.shared && (
                <p className="mt-2 text-sm">
                  Abre la versión que prefieras en Instagram. En “Ver estadísticas”, pulsa “Compartir con
                  todos”. Después confirma aquí cuál has compartido.
                </p>
              )}
            </div>
          )}
          <fieldset disabled={!!busy} className="min-w-0">
            {draft && <OrganicMontage onReady={filesReady} disabled={!!busy} />}
            <div className="my-4 flex flex-wrap items-end gap-3 text-sm">
              {draft ? (
                <label>
                  Hora de compartir · {piece?.day} (Madrid)
                  <input
                    type="time"
                    value={time}
                    onChange={(e) => {
                      setDirty(true);
                      setTime(e.target.value);
                    }}
                    className={input}
                  />
                </label>
              ) : (
                <b>Aviso al CEO · {row && niceDate(row.shareAt, true)} (Madrid)</b>
              )}
              <label>
                Objetivo por 1.000 cuentas alcanzadas
                <select
                  className={input}
                  value={data.goal}
                  disabled={!draft}
                  onChange={(e) => change({ goal: e.target.value as Goal })}
                >
                  {Object.entries(labels).map(([v, s]) => (
                    <option key={v} value={v}>
                      {s}
                    </option>
                  ))}
                </select>
              </label>
              {data.goal === "leads" && (
                <label>
                  Palabra del comentario
                  <input
                    disabled={!draft}
                    className={input}
                    maxLength={40}
                    value={data.keyword}
                    onChange={(e) => change({ keyword: e.target.value.toUpperCase() })}
                  />
                </label>
              )}
            </div>
            {draft && (
              <p className="mb-3 text-xs leading-5 text-neutral-600">
                Sube montajes distintos en MP4 vertical (H.264 SDR), hasta 150 MB. Las pruebas salen con una
                hora de diferencia. Comparamos las primeras 24 h de cada versión. Mantén el mismo cierre y pie
                de foto para comparar los ganchos.
                {plan && (
                  <span className="mt-1 block font-medium text-neutral-800">
                    Aprueba antes del {niceDate(Date.parse(plan.due[0]) - 15 * 60000, true)} (Madrid). Te
                    avisaremos para que compartas la versión que elijas en Instagram.
                  </span>
                )}
              </p>
            )}
            <div className="grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-3">
              {data.cuts.map((c, i) => {
                const start = draft ? plan?.due[i] : c.due;
                const score = rate(c, data.goal);
                return (
                  <article
                    key={c.name}
                    className={
                      "min-w-0 rounded-xl border p-3 " +
                      (result.version === c.name ? "border-amber-400 bg-amber-50" : "border-neutral-200")
                    }
                  >
                    <div className="flex flex-wrap justify-between gap-1 text-sm font-semibold">
                      <span>Versión {c.name}</span>
                      <span>{draft ? "" : phaseNames[c.phase]}</span>
                    </div>
                    <div className="my-2 text-xs text-neutral-600">
                      {c.posted ? "Publicada" : "Prueba"} · {start && niceDate(c.posted || start, true)}
                    </div>
                    {c.video && <ReviewPlayer key={c.preview || c.video} cut={c} />}
                    <label className="block text-xs">
                      Enfoque
                      <select
                        disabled={!draft}
                        className={input}
                        value={c.style}
                        onChange={(e) => patch(i, { style: e.target.value })}
                      >
                        {styles.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </label>
                    {draft && (
                      <div className="mt-2 grid gap-2">
                        {(["video", "cover"] as const).map((field) => (
                          <label key={field} className={"cursor-pointer " + btn}>
                            {field === "cover"
                              ? c.cover
                                ? "Cambiar portada"
                                : "Añadir portada JPG"
                              : c.video
                                ? "Cambiar vídeo"
                                : "Subir vídeo MP4"}
                            <input
                              className="sr-only"
                              type="file"
                              accept={field === "cover" ? "image/jpeg" : "video/mp4"}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = "";
                                if (f)
                                  void work("Subiendo archivo privado…", async () =>
                                    patch(
                                      i,
                                      field === "cover"
                                        ? { cover: await upload(f, true) }
                                        : { video: await upload(f, false), preview: undefined },
                                    ),
                                  );
                              }}
                            />
                          </label>
                        ))}
                      </div>
                    )}
                    {c.error && <p className="mt-2 text-sm text-red-800">{c.error}</p>}
                    {c.sample && (
                      <div className="mt-3 text-sm">
                        <b>
                          {score == null
                            ? "Sin datos"
                            : score.toLocaleString("es-ES", { maximumFractionDigits: 2 }) + " por 1.000"}
                        </b>
                        <p>
                          {c.sample[data.goal] ?? "—"} de {c.sample.reach ?? "—"} cuentas ·{" "}
                          {c.sample.views ?? "—"} visualizaciones
                        </p>
                        <p className="text-xs text-neutral-500">
                          Medición · {c.measured && niceDate(c.measured, true)}
                        </p>
                      </div>
                    )}
                    {c.url && ready && (
                      <a
                        href={c.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className={primary + " mt-3 w-full"}
                      >
                        Abrir {c.name} en Instagram ↗
                      </a>
                    )}
                    {c.url && row?.status === "review" && row.valid && !data.issue && (
                      <button className={btn + " mt-2 w-full"} onClick={() => action("shared", c.name)}>
                        Ya he compartido la {c.name}
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
            {draft && (
              <div className="mt-3 flex flex-wrap gap-4 text-sm font-semibold underline">
                {data.cuts.length < versionNames.length && (
                  <button
                    type="button"
                    onClick={() => change({ cuts: [...data.cuts, blank(data.cuts.length)] })}
                  >
                    + Añadir versión {versionNames[data.cuts.length]}
                  </button>
                )}
                {data.cuts.length > 2 && (
                  <button
                    type="button"
                    onClick={() => {
                      const last = data.cuts[data.cuts.length - 1];
                      if (
                        (last.video || last.cover) &&
                        !confirm("¿Quitar la versión " + last.name + " del borrador?")
                      )
                        return;
                      change({ cuts: data.cuts.slice(0, -1) });
                    }}
                  >
                    Quitar versión {data.cuts[data.cuts.length - 1].name}
                  </button>
                )}
              </div>
            )}
            <label className="mt-4 block text-sm">
              Texto común del reel
              <textarea
                className={input}
                maxLength={2200}
                value={data.caption}
                disabled={!draft}
                rows={3}
                onChange={(e) => change({ caption: e.target.value })}
              />
            </label>
            <ZappCtaHint caption={data.caption} explicit={data.goal === "leads" ? data.keyword : ""} date={piece?.day} draft={draft} />
            {draft && (
              <label className="mt-2 flex items-center gap-2 text-sm">
                <input type="checkbox" checked={data.ai} onChange={(e) => change({ ai: e.target.checked })} />
                Marcar como generado con IA en Instagram
              </label>
            )}
            <p className="my-3 text-xs text-neutral-600">
              La comparación orienta la decisión. Pedimos 200 cuentas por versión, al menos 3 acciones en la
              primera y más de un 10 % de ventaja en la tasa. Si faltan datos te avisaremos igualmente.
            </p>
            <div className="flex flex-wrap gap-2">
              {draft && (
                <button
                  className={btn}
                  disabled={!piece || !plan || !data.caption.trim() || data.cuts.some((c) => !c.video)}
                  onClick={() => action("draft")}
                >
                  Guardar borrador
                </button>
              )}
              {draft && row && !dirty && row.valid && (
                <button className={primary} onClick={() => action("approve")}>
                  Aprobar {data.cuts.length} pruebas en @fisiofitcross
                </button>
              )}
              {draft && (!row || dirty) && (
                <span className="py-2 text-xs text-neutral-500">Guarda y revisa antes de aprobar.</span>
              )}
              {row?.status === "active" && (
                <>
                  <button className={btn} onClick={() => action("cancel")}>
                    Parar envíos pendientes
                  </button>
                  <button className={btn} onClick={() => void work("Actualizando…", () => load(row.id))}>
                    Actualizar resultados
                  </button>
                </>
              )}
            </div>
          </fieldset>
        </>
      )}
      {busy && (
        <p role="status" className="mt-2 text-sm">
          {busy}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-800">
          {error}
        </p>
      )}
    </section>
  );
}
