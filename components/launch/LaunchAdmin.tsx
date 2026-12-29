"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ACTIVITIES,
  whatsAppInvite,
  answerText,
  type LaunchConfig,
  type SavedResponse,
} from "@/lib/launch/contracts";
import { LaunchInsights } from "./LaunchInsights";
import { LaunchWhatsApp } from "./LaunchWhatsApp";
import { launchRequest } from "./request";
type Participant = {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  welcomeCompleted: boolean;
  completed: string[];
  started: string[];
};
type Detail = {
  name: string;
  email: string;
  welcomeCompleted: boolean;
  responses: (SavedResponse & { activityId: string })[];
};
const tabs = [
  { id: "metricas", label: "Métricas" },
  { id: "clase", label: "Preparar la clase" },
  { id: "whatsapp", label: "WhatsApp" },
  { id: "configuracion", label: "Configuración" },
  { id: "participantes", label: "Participantes" },
];
export function LaunchAdmin({ initialView }: { initialView?: string }) {
  const [config, setConfig] = useState<LaunchConfig | null>(null);
  // The group must always come from the saved settings, never the editable draft.
  const [published, setPublished] = useState<LaunchConfig | null>(null);
  const publishedOpen = published?.registrationOpen;
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [tab, setTab] = useState(
    tabs.find((t) => t.id === initialView)?.label || "Métricas",
  );
  const [links, setLinks] = useState(false);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  function selectTab(label: string) {
    setDetail(null);
    setTab(label);
    const url = new URL(window.location.href);
    const selected = tabs.find((t) => t.label === label);
    if (selected && selected.id !== "metricas")
      url.searchParams.set("vista", selected.id);
    else url.searchParams.delete("vista");
    window.history.replaceState(window.history.state, "", url);
  }
  const showParticipants = tab === "Participantes";
  useEffect(() => {
    let current = true;
    async function load() {
      try {
        const data = await launchRequest(
          showParticipants
            ? `/api/launch-admin?page=${page}`
            : "/api/launch-admin?config=1",
        );
        if (!current) return;
        setConfig((c) => c || data.config);
        setPublished(data.config);
        if (showParticipants) {
          setParticipants(data.participants);
          setTotal(data.total);
        }
      } catch (e) {
        if (current) setError((e as Error).message);
      }
    }
    void load();
    return () => {
      current = false;
    };
  }, [page, showParticipants]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await launchRequest("/api/launch-admin", config, "PUT");
      setConfig(data.config);
      setPublished(data.config);
      setMessage("Configuración guardada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const validInvite =
    !!config && whatsAppInvite.safeParse(config.whatsappUrl).success;
  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-semibold">Reto RECUPERA</h1>
          {config && (
            <span className={publishedOpen ? "pill-ok" : "pill-warn"}>
              {publishedOpen
                ? "Inscripciones abiertas"
                : "Inscripciones cerradas"}
            </span>
          )}
        </div>
        <p className="mt-2 text-neutral-600">
          Del 11 al 14 de enero de 2027 · Registro, grupo de WhatsApp y
          seguimiento del reto.
        </p>
      </div>
      <button
        type="button"
        className="btn btn-ghost md:hidden"
        aria-controls="launch-links"
        aria-expanded={links}
        onClick={() => setLinks(!links)}
      >
        {links ? "Ocultar enlaces" : "Enlaces y vistas previas"}
      </button>
      <nav
        className={(links ? "flex" : "hidden") + " flex-wrap gap-3 md:flex"}
        id="launch-links"
        aria-label="Enlaces del reto"
      >
        <Link
          className="btn btn-ghost"
          href="/reto-recupera/preview/registro"
          target="_blank"
          rel="noopener noreferrer"
        >
          Probar registro y WhatsApp
        </Link>
        <Link
          className="btn btn-ghost"
          href="/reto-recupera/registro"
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir landing pública
        </Link>
        <Link
          className="btn btn-ghost"
          href="/reto-recupera/preview"
          target="_blank"
          rel="noopener noreferrer"
        >
          Recorrer el reto
        </Link>
        <Link
          className="btn btn-ghost"
          href="/reto-recupera"
          target="_blank"
          rel="noopener noreferrer"
        >
          Abrir acceso del participante
        </Link>
      </nav>
      {error && (
        <p className="card text-sm text-red-700" role="alert">
          {error}
        </p>
      )}
      <nav
        className="flex flex-wrap gap-2 border-t border-neutral-200 pt-4"
        aria-label="Panel del lanzamiento"
      >
        {tabs.map(({ label }) => (
          <button
            type="button"
            key={label}
            aria-pressed={tab === label}
            onClick={() => selectTab(label)}
            className={
              tab === label
                ? "btn btn-accent dark:!text-neutral-950"
                : "btn btn-ghost"
            }
          >
            {label}
          </button>
        ))}
      </nav>
      {(tab === "Métricas" || tab === "Preparar la clase") && (
        <LaunchInsights
          key={tab}
          classroom={tab === "Preparar la clase"}
          onClass={() => selectTab("Preparar la clase")}
        />
      )}
      {tab === "WhatsApp" &&
        (published || error ? (
          <LaunchWhatsApp
            groupUrl={whatsAppInvite.safeParse(published?.whatsappUrl).data}
          />
        ) : (
          <p role="status">Cargando mensajes de WhatsApp…</p>
        ))}
      {tab === "Configuración" && (
        <div className="grid items-start gap-5 lg:grid-cols-2">
          <form
            className="card min-w-0 space-y-4 text-sm"
            onSubmit={save}
            onChange={() => setMessage("")}
          >
            <h2 className="text-lg font-semibold">
              Registro, WhatsApp y vídeos
            </h2>
            {config ? (
              <>
                <label className="flex items-center gap-2 font-medium">
                  <input
                    className="h-4 w-4 accent-amber-400"
                    type="checkbox"
                    checked={config.registrationOpen}
                    onChange={(e) =>
                      setConfig({
                        ...config,
                        registrationOpen: e.target.checked,
                      })
                    }
                  />
                  Inscripciones abiertas
                  {publishedOpen !== config.registrationOpen && (
                    <span className="pill-warn">Sin guardar</span>
                  )}
                </label>
                <label className="block">
                  Invitación al grupo de WhatsApp del reto
                  <input
                    className="input mt-1"
                    type="url"
                    inputMode="url"
                    placeholder="https://chat.whatsapp.com/…"
                    value={config.whatsappUrl}
                    onChange={(e) =>
                      setConfig({ ...config, whatsappUrl: e.target.value })
                    }
                  />
                </label>
                {!validInvite ? (
                  <p className="break-words text-red-700" role="alert">
                    Usa el enlace de invitación del grupo que empieza por
                    https://chat.whatsapp.com/
                  </p>
                ) : !config.whatsappUrl.trim() ? (
                  <p className="rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-900">
                    <strong className="mb-1 block">
                      Falta el enlace del grupo.
                    </strong>
                    Hasta que lo guardes, los inscritos podrán abrir la
                    bienvenida sin pasar por WhatsApp.
                  </p>
                ) : (
                  <p className="text-neutral-600">
                    Los inscritos verán el botón al terminar el registro y en la
                    bienvenida.
                  </p>
                )}
                <p className="border-t border-neutral-200 pt-4 text-neutral-600">
                  Puedes usar vídeos de YouTube, Vimeo, Loom o Google Drive y
                  archivos MP4 o WebM. Los vídeos de ejemplo solo aparecen en la
                  vista previa.
                </p>
                <label className="block">
                  Vídeo de bienvenida
                  <input
                    className="input mt-1"
                    type="url"
                    value={config.welcomeVideo}
                    placeholder="https://…"
                    onChange={(e) =>
                      setConfig({ ...config, welcomeVideo: e.target.value })
                    }
                  />
                </label>
                {ACTIVITIES.map((a) => (
                  <label className="block" key={a.id}>
                    {a.eyebrow} · {a.title}
                    <input
                      className="input mt-1"
                      type="url"
                      value={
                        config.activityVideos[
                          a.id as keyof LaunchConfig["activityVideos"]
                        ]
                      }
                      placeholder="https://…"
                      onChange={(e) =>
                        setConfig({
                          ...config,
                          activityVideos: {
                            ...config.activityVideos,
                            [a.id]: e.target.value,
                          },
                        })
                      }
                    />
                  </label>
                ))}
                <label className="block">
                  Enlace de la clase del jueves
                  <input
                    className="input mt-1"
                    type="url"
                    value={config.liveUrl}
                    placeholder="https://…"
                    onChange={(e) =>
                      setConfig({ ...config, liveUrl: e.target.value })
                    }
                  />
                </label>
                <p className="text-xs text-neutral-600">
                  El enlace de la clase solo aparece para inscritos cuando llega
                  su hora.
                </p>
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    className="btn btn-accent dark:!text-neutral-950 disabled:opacity-50"
                    disabled={saving || !validInvite}
                  >
                    {saving ? "Guardando…" : "Guardar configuración"}
                  </button>
                  {message && (
                    <p className="text-emerald-700" role="status">
                      {message}
                    </p>
                  )}
                </div>
              </>
            ) : (
              <p>Cargando configuración…</p>
            )}
          </form>
          <section className="card min-w-0 space-y-4 text-sm">
            <h2 className="text-lg font-semibold">
              El recorrido del participante
            </h2>
            <p className="text-neutral-600">
              Cada actividad se desbloquea a las 00:00 h de su día y sigue
              disponible el resto del reto. Horario de España peninsular.
            </p>
            <ol className="divide-y divide-neutral-200">
              {[
                { title: "Bienvenida", date: "Desde el registro" },
                ...ACTIVITIES.map((a, i) => ({
                  title: a.title,
                  date: `${11 + i} de enero`,
                })),
                { title: "Clase en directo", date: "14 de enero · 19:30 h" },
              ].map((a) => (
                <li
                  className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 py-3"
                  key={a.title}
                >
                  <span className="font-medium">{a.title}</span>
                  <span className="text-neutral-600">{a.date}</span>
                </li>
              ))}
            </ol>
            <p className="text-neutral-600">
              Las respuestas se guardan mientras escriben y al avanzar.
              Dirección y Head Success pueden consultarlas en la tabla de
              participantes.
            </p>
          </section>
        </div>
      )}
      {tab === "Participantes" && (
        <>
          <section className="card min-w-0 space-y-4">
            <h2 className="text-lg font-semibold">Participantes · {total}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="text-neutral-600">
                  <tr className="border-b border-neutral-200">
                    <th scope="col" className="px-3 py-2 font-medium">
                      Participante
                    </th>
                    <th scope="col" className="px-3 py-2 font-medium">
                      Bienvenida
                    </th>
                    {ACTIVITIES.map((a, i) => (
                      <th
                        scope="col"
                        className="whitespace-nowrap px-3 py-2 font-medium"
                        key={a.id}
                      >
                        Actividad {i + 1}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200">
                  {participants.map((p) => (
                    <tr key={p.id}>
                      <td className="px-3 py-3">
                        <button
                          className="text-left font-medium underline underline-offset-2"
                          onClick={async () => {
                            setError("");
                            setDetail(null);
                            try {
                              setDetail(
                                await launchRequest(
                                  `/api/launch-admin?id=${encodeURIComponent(p.id)}`,
                                ),
                              );
                            } catch (e) {
                              setError((e as Error).message);
                            }
                          }}
                        >
                          {p.name}
                        </button>
                        <span className="block text-xs text-neutral-600">
                          {p.email}
                        </span>
                      </td>
                      <td className="px-3 py-3">
                        {p.welcomeCompleted ? "Completada" : "Pendiente"}
                      </td>
                      {ACTIVITIES.map((a) => (
                        <td key={a.id} className="px-3 py-3">
                          {p.completed.includes(a.id)
                            ? "Completada"
                            : p.started.includes(a.id)
                              ? "En curso"
                              : "Pendiente"}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!participants.length && (
              <p className="text-sm text-neutral-600">
                Aún no hay participantes en esta página.
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                className="btn btn-ghost disabled:opacity-50"
                disabled={page === 0}
                onClick={() => {
                  setDetail(null);
                  setPage((p) => p - 1);
                }}
              >
                Anterior
              </button>
              <button
                className="btn btn-ghost disabled:opacity-50"
                disabled={(page + 1) * 50 >= total}
                onClick={() => {
                  setDetail(null);
                  setPage((p) => p + 1);
                }}
              >
                Siguiente
              </button>
            </div>
          </section>
          {detail && (
            <section className="card space-y-4 break-words text-sm">
              <div>
                <h2 className="text-lg font-semibold">{detail.name}</h2>
                <p className="text-neutral-600">{detail.email}</p>
              </div>
              {ACTIVITIES.map((a) => {
                const response = detail.responses.find(
                  (r) => r.activityId === a.id,
                );
                return (
                  <div
                    className="space-y-3 border-t border-neutral-200 pt-4"
                    key={a.id}
                  >
                    <h3 className="font-semibold">{a.title}</h3>
                    <small className="text-neutral-600">
                      {response?.completedAt
                        ? "Completada"
                        : response
                          ? "En curso"
                          : "Sin empezar"}
                    </small>
                    {a.questions.map((q) => (
                      <div key={q.id}>
                        <strong className="font-medium">{q.title}</strong>
                        <p className="mt-1 whitespace-pre-wrap text-neutral-600">
                          {answerText(response?.answers || {}, q.id) ||
                            "Sin respuesta"}
                        </p>
                      </div>
                    ))}
                  </div>
                );
              })}
            </section>
          )}
        </>
      )}
    </div>
  );
}
