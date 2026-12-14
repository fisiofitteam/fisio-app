"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import {
  ACTIVITIES,
  whatsAppInvite,
  answerText,
  type LaunchConfig,
  type SavedResponse,
} from "@/lib/launch/contracts";
import { launchRequest } from "./request";
import "./launch.css";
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
export function LaunchAdmin() {
  const [config, setConfig] = useState<LaunchConfig | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [whatsappClicks, setWhatsappClicks] = useState(0);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    try {
      const data = await launchRequest(`/api/launch-admin?page=${page}`);
      setConfig((c) => c || data.config);
      setParticipants(data.participants);
      setTotal(data.total);
      setWhatsappClicks(data.whatsappClicks);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [page]);
  useEffect(() => {
    void load();
  }, [load]);
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const data = await launchRequest("/api/launch-admin", config, "PUT");
      setConfig(data.config);
      setMessage("Configuración guardada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="reto-app reto-admin">
      <span className="reto-kicker">LANZAMIENTO · ENERO 2027</span>
      <h1>Reto RECUPERA</h1>
      <p className="reto-muted">
        Bienvenida desde el registro. Actividades el 11, 12 y 13 de enero a las
        00:00 h; clase el jueves 14 a las 19:30 h. Horario de España peninsular.
      </p>
      <div className="reto-button-row">
        <Link
          className="reto-primary"
          href="/reto-recupera/preview/registro"
          target="_blank"
        >
          Probar registro y WhatsApp ↗
        </Link>
        <Link
          className="reto-secondary"
          href="/reto-recupera/registro"
          target="_blank"
        >
          Abrir landing pública ↗
        </Link>
        <Link
          className="reto-primary"
          href="/reto-recupera/preview"
          target="_blank"
        >
          Recorrer el reto ↗
        </Link>
        <Link className="reto-secondary" href="/reto-recupera" target="_blank">
          Abrir acceso del participante ↗
        </Link>
      </div>
      {error && (
        <p className="reto-error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="reto-note" role="status">
          {message}
        </p>
      )}
      <div className="reto-admin-grid">
        <form className="reto-admin-card" onSubmit={save}>
          <h2>Registro, WhatsApp y vídeos</h2>
          <p className="reto-muted">
            Pega enlaces de YouTube, Vimeo, Loom, Google Drive o archivos
            MP4/WebM. No se mostrarán vídeos de ejemplo a los participantes.
          </p>
          {config ? (
            <>
              <label>
                <input
                  type="checkbox"
                  checked={config.registrationOpen}
                  onChange={(e) =>
                    setConfig({ ...config, registrationOpen: e.target.checked })
                  }
                />{" "}
                Inscripciones abiertas
              </label>
              <label>
                Invitación al grupo de WhatsApp del reto
                <input
                  type="url"
                  inputMode="url"
                  placeholder="https://chat.whatsapp.com/…"
                  value={config.whatsappUrl}
                  onChange={(e) =>
                    setConfig({ ...config, whatsappUrl: e.target.value })
                  }
                />
              </label>
              {!whatsAppInvite.safeParse(config.whatsappUrl).success ? (
                <p className="reto-error" role="alert">
                  Usa el enlace de invitación del grupo que empieza por
                  https://chat.whatsapp.com/
                </p>
              ) : !config.whatsappUrl.trim() ? (
                <p className="reto-note">
                  Falta el enlace del grupo. Hasta que lo guardes, los inscritos
                  podrán abrir la bienvenida sin pasar por WhatsApp.
                </p>
              ) : (
                <small>
                  Los inscritos verán el botón al terminar el registro y en la
                  bienvenida.
                </small>
              )}
              <label>
                Vídeo de bienvenida
                <input
                  type="url"
                  value={config.welcomeVideo}
                  placeholder="https://…"
                  onChange={(e) =>
                    setConfig({ ...config, welcomeVideo: e.target.value })
                  }
                />
              </label>
              {ACTIVITIES.map((a) => (
                <label key={a.id}>
                  {a.eyebrow} · {a.title}
                  <input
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
              <label>
                Enlace de la clase del jueves
                <input
                  type="url"
                  value={config.liveUrl}
                  placeholder="https://…"
                  onChange={(e) =>
                    setConfig({ ...config, liveUrl: e.target.value })
                  }
                />
              </label>
              <small>
                El enlace de la clase solo aparece para inscritos cuando llega
                su hora.
              </small>
              <button
                className="reto-primary"
                disabled={
                  saving ||
                  !whatsAppInvite.safeParse(config.whatsappUrl).success
                }
              >
                {saving ? "Guardando…" : "Guardar configuración"}
              </button>
            </>
          ) : (
            <p>Cargando configuración…</p>
          )}
        </form>
        <div className="reto-admin-card">
          <h2>El recorrido del participante</h2>
          <p className="reto-muted">
            Las actividades futuras se ven con candado. El bloqueo también se
            comprueba al guardar; cambiar la hora del móvil no abre actividades.
          </p>
          <div className="reto-summary">
            {[
              { title: "Bienvenida", date: "Desde el registro" },
              ...ACTIVITIES.map((a, i) => ({
                title: a.title,
                date: `${11 + i} de enero`,
              })),
            ].map((a) => (
              <div key={a.title}>
                <span>{a.date}</span>
                <p>{a.title}</p>
              </div>
            ))}
          </div>
          <p className="reto-muted">
            Cada respuesta se guarda al avanzar y mientras escriben. Las
            actividades anteriores siguen abiertas para quien llegue más tarde.
            Dirección y Head Success pueden consultar el progreso y las
            respuestas desde este panel.
          </p>
          <p className="reto-note">
            Las inscripciones empiezan cerradas para que puedas revisar el
            recorrido y añadir tus vídeos antes de compartir el enlace.
          </p>
        </div>
      </div>
      <section className="reto-admin-card" style={{ marginTop: 20 }}>
        <h2>Participantes · {total}</h2>
        <p className="reto-muted">
          Han pulsado el enlace de WhatsApp {whatsappClicks} de {total}{" "}
          inscritos
          {total > 0
            ? " (" + Math.round((100 * whatsappClicks) / total) + " %)"
            : ""}
          . Cada persona cuenta una sola vez. WhatsApp no confirma aquí si llegó
          a unirse.
        </p>
        <div className="reto-admin-table">
          <table>
            <thead>
              <tr>
                <th>Participante</th>
                <th>Bienvenida</th>
                {ACTIVITIES.map((a, i) => (
                  <th key={a.id}>Actividad {i + 1}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {participants.map((p) => (
                <tr key={p.id}>
                  <td>
                    <button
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
                    <small>{p.email}</small>
                  </td>
                  <td>{p.welcomeCompleted ? "Completada" : "Pendiente"}</td>
                  {ACTIVITIES.map((a) => (
                    <td key={a.id}>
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
          <p className="reto-muted">Aún no hay participantes en esta página.</p>
        )}
        <div className="reto-button-row">
          <button
            className="reto-secondary"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
          >
            Anterior
          </button>
          <button
            className="reto-secondary"
            disabled={(page + 1) * 50 >= total}
            onClick={() => setPage((p) => p + 1)}
          >
            Siguiente
          </button>
        </div>
      </section>
      {detail && (
        <section className="reto-admin-card reto-admin-detail">
          <h2>{detail.name}</h2>
          <p>{detail.email}</p>
          {ACTIVITIES.map((a) => {
            const response = detail.responses.find(
              (r) => r.activityId === a.id,
            );
            return (
              <div key={a.id}>
                <h2>{a.title}</h2>
                <small>
                  {response?.completedAt
                    ? "Completada"
                    : response
                      ? "En curso"
                      : "Sin empezar"}
                </small>
                {a.questions.map((q) => (
                  <div key={q.id}>
                    <strong>{q.title}</strong>
                    <p>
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
    </div>
  );
}
