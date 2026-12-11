"use client";
import Link from "next/link";
import Image from "next/image";
import teamLogo from "@/public/brand/fisiofitteam.png";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  forwardRef,
  useImperativeHandle,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock3,
  Flag,
  LockKeyhole,
  Play,
  Sparkles,
  Target,
  Video,
} from "lucide-react";
import {
  ACTIVITIES,
  CLASS_DATE,
  answerText,
  formatDate,
  isOpen,
  validateAnswers,
  videoSource,
  type ActivityDTO,
  type Answers,
  type LaunchState,
  type SavedResponse,
} from "@/lib/launch/contracts";
import "./launch.css";

export async function launchRequest(
  url: string,
  body?: unknown,
  method = "POST",
) {
  const res = await fetch(url, {
    method: body === undefined ? "GET" : method,
    cache: "no-store",
    ...(body === undefined
      ? {}
      : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(
      "No hemos podido conectar. Comprueba tu conexión y vuelve a intentarlo.",
    );
  }
  if (!res.ok)
    throw Object.assign(
      new Error(data.error || "No hemos podido guardar. Inténtalo otra vez."),
      { status: res.status },
    );
  return data;
}
function VideoSlot({ url, title }: { url: string; title: string }) {
  const [playing, setPlaying] = useState(false);
  useEffect(() => setPlaying(false), [url]);
  const source = videoSource(url);
  if (source && playing)
    return (
      <div className="reto-video">
        {source.kind === "iframe" ? (
          <iframe
            title={title}
            src={source.url}
            allow="autoplay; fullscreen; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        ) : (
          <video src={source.url} controls autoPlay playsInline />
        )}
      </div>
    );
  return (
    <div className="reto-video reto-video-cover">
      <span className="reto-video-label">
        FISIOFIT TEAM · CONTIGO EN EL BOX
      </span>
      {source ? (
        <button
          className="reto-play"
          onClick={() => setPlaying(true)}
          aria-label={`Ver ${title}`}
        >
          <Play fill="currentColor" size={27} />
        </button>
      ) : (
        <Video size={40} strokeWidth={1} />
      )}
      <strong>{title}</strong>
      <span>
        {source
          ? "Dale al play y empezamos"
          : "Estamos preparando este vídeo. Aquí lo tendrás en cuanto esté listo."}
      </span>
    </div>
  );
}

function Access({
  state,
  onEntered,
}: {
  state: LaunchState;
  onEntered: () => Promise<void>;
}) {
  const [mode, setMode] = useState<
    "register" | "login" | "request-reset" | "reset"
  >("register");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [key, setKey] = useState("");
  useEffect(() => {
    const hash = new URLSearchParams(location.hash.slice(1));
    const value = hash.get("clave");
    if (value) {
      setKey(value);
      setMode("reset");
      history.replaceState(null, "", location.pathname);
    }
  }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const body =
        mode === "reset"
          ? { action: "reset", key, password }
          : state.identity
            ? { action: "enroll", consent }
            : mode === "register"
              ? { action: mode, name, email, password, consent }
              : mode === "request-reset"
                ? { action: mode, email }
                : { action: mode, email, password };
      const result = await launchRequest("/api/reto-recupera/access", body);
      if (result.message) {
        setMessage(result.message);
        if (mode === "reset") {
          setMode("login");
          setPassword("");
        }
      } else await onEntered();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="reto-access">
      <div className="reto-access-intro">
        <span className="reto-kicker">RETO GRATUITO · 11—14 ENERO 2027</span>
        <h1>
          Un movimiento.
          <br />
          <em>Tu próximo objetivo.</em>
        </h1>
        <p>
          Tres actividades para entender dónde estás, qué te frena y cómo
          quieres volver a entrenar. El jueves lo unimos todo en una clase
          contigo.
        </p>
        <div className="reto-access-facts">
          <span>
            <CheckCircle2 size={18} /> Bienvenida al registrarte
          </span>
          <span>
            <CheckCircle2 size={18} /> Tus respuestas, siempre a mano
          </span>
          <span>
            <CheckCircle2 size={18} /> Clase el jueves 14 · 19:30 h
          </span>
        </div>
      </div>
      <form className="reto-access-form" onSubmit={submit}>
        <span className="reto-kicker">TU ESPACIO EN EL RETO</span>
        <h2>
          {mode === "reset"
            ? "Elige tu nueva contraseña"
            : state.identity
              ? `Hola, ${state.identity.name.split(" ")[0]}`
              : mode === "request-reset"
                ? "Recupera tu acceso"
                : mode === "login"
                  ? "Qué bien verte de nuevo"
                  : "Empieza por aquí"}
        </h2>
        {!state.registrationOpen && mode === "register" && (
          <p className="reto-note">
            Las inscripciones aún no están abiertas. Si ya te registraste,
            puedes entrar en tu cuenta.
          </p>
        )}
        {state.identity && mode !== "reset" ? (
          <p>
            Ya tienes cuenta. Solo falta confirmar tu inscripción en esta
            edición.
          </p>
        ) : (
          <>
            {mode === "register" && (
              <label>
                Nombre y apellidos
                <input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength={100}
                  required
                />
              </label>
            )}
            {mode !== "reset" && (
              <label>
                Email
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  required
                />
              </label>
            )}
            {mode !== "request-reset" && (
              <label>
                Contraseña
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={
                    mode === "login" ? "current-password" : "new-password"
                  }
                  minLength={mode === "login" ? 1 : 12}
                  maxLength={128}
                  required
                />
                <small>
                  {mode === "login"
                    ? "También puedes usar tu contraseña de paciente o del adaptador."
                    : "Al menos 12 caracteres. Puedes usar una frase fácil de recordar."}
                </small>
              </label>
            )}
          </>
        )}
        {(state.identity || mode === "register") && mode !== "reset" && (
          <label className="reto-consent">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              required
            />
            <span>
              Acepto el tratamiento de mis respuestas sobre salud para
              participar en el reto y que las revise el equipo autorizado de
              FisioFit.{" "}
              <Link href="/reto-recupera/privacidad" target="_blank">
                Información de privacidad
              </Link>
              .
            </span>
          </label>
        )}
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
        <button
          className="reto-primary"
          disabled={
            busy ||
            (!state.registrationOpen &&
              (mode === "register" || !!state.identity) &&
              mode !== "reset")
          }
        >
          {busy
            ? "Un momento…"
            : mode === "reset"
              ? "Guardar contraseña"
              : state.identity
                ? "Entrar en mi reto"
                : mode === "login"
                  ? "Entrar"
                  : mode === "request-reset"
                    ? "Enviar enlace"
                    : "Crear cuenta y entrar"}
          <ArrowRight size={18} />
        </button>
        {!state.identity && (
          <div className="reto-access-links">
            <button
              type="button"
              onClick={() => {
                setMode(mode === "login" ? "register" : "login");
                setError("");
                setMessage("");
              }}
            >
              {mode === "login" ? "Quiero inscribirme" : "Ya tengo cuenta"}
            </button>
            {mode === "login" && (
              <>
                <button type="button" onClick={() => setMode("request-reset")}>
                  He olvidado mi contraseña
                </button>
                <a href="/paciente/login" target="_blank" rel="noreferrer">
                  Entro como paciente con un código ↗
                </a>
                <small>Entra en la otra pestaña y vuelve aquí.</small>
              </>
            )}
          </div>
        )}
        {state.identity && (
          <button
            className="reto-text-button"
            type="button"
            onClick={async () => {
              try {
                await launchRequest("/api/reto-recupera/access", {
                  action: "logout",
                });
                location.href = "/";
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            Volver al inicio
          </button>
        )}
      </form>
    </div>
  );
}

type EditorHandle = { flush: () => Promise<boolean> };
const ActivityEditor = forwardRef<
  EditorHandle,
  {
    activity: ActivityDTO;
    preview: boolean;
    onSaved: (response: SavedResponse) => void;
    onComplete: () => void;
  }
>(function Editor({ activity, preview, onSaved, onComplete }, ref) {
  const [answers, setAnswers] = useState<Answers>(
    activity.response?.answers || {},
  );
  const [step, setStep] = useState(activity.response?.step || 0);
  const [status, setStatus] = useState(
    "Tus respuestas se guardan automáticamente",
  );
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const draft = useRef({
    answers,
    step,
    revision: activity.response?.revision || 0,
    version: 0,
    saved: 0,
  });
  const running = useRef<Promise<boolean> | null>(null);
  const conflict = useRef(false);
  const save = useCallback(
    async (complete = false): Promise<boolean> => {
      while (running.current) {
        const ok = await running.current;
        if (!ok) return false;
      }
      if (conflict.current) return false;
      if (!complete && draft.current.saved === draft.current.version)
        return true;
      const snapshot = { ...draft.current };
      setStatus("Guardando…");
      setError("");
      setBusy(true);
      const task = (async () => {
        try {
          const response: SavedResponse = preview
            ? {
                answers: snapshot.answers,
                step: snapshot.step,
                revision: snapshot.revision + 1,
                completedAt: complete ? new Date().toISOString() : null,
              }
            : (
                await launchRequest("/api/reto-recupera/activity", {
                  action: "save",
                  activityId: activity.id,
                  answers: snapshot.answers,
                  step: snapshot.step,
                  revision: snapshot.revision,
                  complete,
                })
              ).response;
          draft.current.revision = response.revision;
          draft.current.saved = snapshot.version;
          onSaved(response);
          setStatus(preview ? "Guardado en esta vista previa" : "Guardado");
          return true;
        } catch (e: any) {
          if (e.status === 409) conflict.current = true;
          setError(e.message);
          setStatus("Hay cambios sin guardar");
          return false;
        } finally {
          setBusy(false);
        }
      })();
      running.current = task;
      try {
        return await task;
      } finally {
        if (running.current === task) running.current = null;
      }
    },
    [activity.id, preview, onSaved],
  );
  const flush = useCallback(async () => {
    if (!(await save())) return false;
    return draft.current.version === draft.current.saved || (await save());
  }, [save]);
  useImperativeHandle(ref, () => ({ flush }), [flush]);
  useEffect(() => {
    const timer = setTimeout(() => {
      void save();
    }, 650);
    return () => clearTimeout(timer);
  }, [answers, step, save]);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (draft.current.saved !== draft.current.version) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  function change(key: string, value: string | string[]) {
    const next = { ...draft.current.answers, [key]: value };
    draft.current.answers = next;
    draft.current.version++;
    setAnswers(next);
    setStatus("Guardando cambios…");
  }
  function move(next: number) {
    draft.current.step = next;
    draft.current.version++;
    setStep(next);
  }
  const q = activity.questions[step];
  let valid = false;
  try {
    const subset = Object.fromEntries(
      Object.entries(answers).filter(
        ([k]) => k === q.id || k === `${q.id}Other`,
      ),
    );
    validateAnswers({ ...activity, questions: [q] }, subset, true);
    valid = true;
  } catch {}
  const selected = Array.isArray(answers[q.id])
    ? (answers[q.id] as string[])
    : [answers[q.id] as string];
  function toggle(value: string) {
    if (q.type === "single") return change(q.id, value);
    const current = Array.isArray(answers[q.id])
      ? (answers[q.id] as string[])
      : [];
    const next = current.includes(value)
      ? current.filter((v) => v !== value)
      : value === q.exclusive
        ? [value]
        : [...current.filter((v) => v !== q.exclusive), value];
    if (next.length <= (q.max || 12)) change(q.id, next);
  }
  return (
    <div className="reto-editor">
      <div className="reto-editor-top">
        <span>
          Pregunta {step + 1} de {activity.questions.length}
        </span>
        <span role="status" aria-live="polite">
          {status}
        </span>
      </div>
      <div className="reto-thin-progress">
        <div
          style={{
            width: `${((step + 1) / activity.questions.length) * 100}%`,
          }}
        />
      </div>
      <h2 tabIndex={-1}>{q.title}</h2>
      <p className="reto-muted">
        {q.type === "text"
          ? "Una o dos frases son suficientes. Cuéntalo con tus palabras."
          : q.type === "multi"
            ? q.max
              ? `Puedes elegir hasta ${q.max} opciones.`
              : "Puedes elegir varias opciones."
            : "Elige la opción que mejor encaje contigo."}
      </p>
      {q.type === "text" ? (
        <textarea
          aria-label={q.title}
          maxLength={1200}
          rows={5}
          value={String(answers[q.id] || "")}
          onChange={(e) => change(q.id, e.target.value)}
        />
      ) : (
        <div className="reto-options" role="group" aria-label={q.title}>
          {q.options!.map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={selected.includes(option)}
              onClick={() => toggle(option)}
              className={selected.includes(option) ? "selected" : ""}
            >
              <span>{option}</span>
              <span className="reto-check">
                {selected.includes(option) && <Check size={15} />}
              </span>
            </button>
          ))}
        </div>
      )}
      {q.other && selected.includes(q.other) && (
        <label className="reto-other">
          Cuéntanos cuál
          <input
            value={String(answers[`${q.id}Other`] || "")}
            onChange={(e) => change(`${q.id}Other`, e.target.value)}
            maxLength={1200}
          />
        </label>
      )}
      {error && (
        <div className="reto-error" role="alert">
          <p>{error}</p>
          {!conflict.current && (
            <button type="button" onClick={() => void save()}>
              Reintentar guardado
            </button>
          )}
          {conflict.current && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const fresh: LaunchState =
                    await launchRequest("/api/reto-recupera");
                  const latest = fresh.activities.find(
                    (a) => a.id === activity.id,
                  )?.response;
                  if (!latest)
                    throw new Error(
                      "No hemos podido recuperar la actividad. Conserva tus respuestas y vuelve a intentarlo.",
                    );
                  draft.current = {
                    answers: latest.answers,
                    step: latest.step,
                    revision: latest.revision,
                    version: 0,
                    saved: 0,
                  };
                  conflict.current = false;
                  setAnswers(latest.answers);
                  setStep(latest.step);
                  onSaved(latest);
                  setError("");
                  setStatus("Última versión cargada");
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Descartar mis cambios y cargar la versión guardada
            </button>
          )}
        </div>
      )}
      <div className="reto-editor-footer">
        <button
          className="reto-secondary"
          disabled={step === 0 || busy}
          onClick={() => move(step - 1)}
        >
          <ArrowLeft size={17} /> Atrás
        </button>
        <button
          className="reto-primary"
          disabled={!valid || busy || conflict.current}
          onClick={async () => {
            if (step < activity.questions.length - 1) {
              move(step + 1);
            } else {
              if (await save(true)) onComplete();
            }
          }}
        >
          {step === activity.questions.length - 1
            ? "Completar actividad"
            : "Continuar"}
          <ArrowRight size={17} />
        </button>
      </div>
    </div>
  );
});

function Summary({ state }: { state: LaunchState }) {
  const first = state.activities[0].response?.answers || {};
  const second = state.activities[1].response?.answers || {};
  const third = state.activities[2].response?.answers || {};
  const rows = [
    ["EL MOVIMIENTO QUE QUIERO RECUPERAR", answerText(first, "movement")],
    ["ASÍ ESTOY ENTRENANDO HOY", answerText(first, "training")],
    ["LO QUE ME ESTÁ COSTANDO", answerText(first, "obstacles")],
    ["LO QUE ECHO DE MENOS", answerText(second, "situation")],
    ["ASÍ ME GUSTARÍA VOLVER", answerText(third, "future")],
    ["POR QUÉ ME IMPORTA", answerText(third, "meaning")],
    ["MI PRIMERA PEQUEÑA VICTORIA", answerText(third, "firstWin")],
    ["MI PREGUNTA PARA LA CLASE", answerText(third, "classQuestion")],
  ];
  return (
    <>
      <span className="reto-kicker">ESCRITO POR TI</span>
      <h1>Mi resumen</h1>
      <p className="reto-lede">
        Tu punto de partida y lo que quieres recuperar. Tenlo a mano en la clase
        del jueves.
      </p>
      <div className="reto-summary">
        {rows.map(([label, value]) => (
          <div key={label} className={value ? "" : "empty"}>
            <span>{label}</span>
            <p>
              {value ||
                "Aparecerá aquí cuando respondas a esta parte del reto."}
            </p>
          </div>
        ))}
      </div>
      <p className="reto-muted">
        Este resumen recoge tus respuestas. En la clase trabajaremos cómo
        orientar los siguientes pasos.
      </p>
    </>
  );
}

export function Challenge({
  initial,
  preview = false,
}: {
  initial?: LaunchState;
  preview?: boolean;
}) {
  const [state, setState] = useState<LaunchState | null>(initial || null);
  const [error, setError] = useState("");
  const [active, setActive] = useState("welcome");
  const [editing, setEditing] = useState(false);
  const [switching, setSwitching] = useState(false);
  const editor = useRef<EditorHandle>(null);
  const refresh = useCallback(async () => {
    if (preview) return;
    try {
      setState(await launchRequest("/api/reto-recupera"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [preview]);
  useEffect(() => {
    if (preview) return;
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 30000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [preview, refresh]);
  async function navigate(id: string) {
    setSwitching(true);
    try {
      if (editor.current && !(await editor.current.flush())) return;
      setActive(id);
      setEditing(false);
      setError("");
    } finally {
      setSwitching(false);
    }
  }
  const onSaved = useCallback(
    (response: SavedResponse) =>
      setState((s) =>
        s
          ? {
              ...s,
              activities: s.activities.map((a) =>
                a.id === active ? { ...a, response } : a,
              ),
            }
          : s,
      ),
    [active],
  );
  if (!state)
    return (
      <main className="reto-app reto-loading">
        <p>{error || "Abriendo tu espacio…"}</p>
        {error && <button onClick={refresh}>Reintentar</button>}
      </main>
    );
  const completed =
    state.activities.filter((a) => a.response?.completedAt).length +
    (state.welcomeCompleted ? 1 : 0);
  const activity = state.activities.find((a) => a.id === active);
  const next = state.activities.find(
    (a) => !a.locked && !a.response?.completedAt,
  );
  async function welcomeDone() {
    try {
      if (!preview)
        await launchRequest("/api/reto-recupera/activity", {
          action: "welcome",
        });
      setState((s) => (s ? { ...s, welcomeCompleted: true } : s));
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function previewDay(date: string) {
    if (editor.current && !(await editor.current.flush())) return;
    setActive("welcome");
    setEditing(false);
    setState((s) =>
      s
        ? {
            ...s,
            now: date,
            classOpen: isOpen(CLASS_DATE, new Date(date)),
            activities: s.activities.map((a) => ({
              ...a,
              locked: !isOpen(a.date, new Date(date)),
              questions: ACTIVITIES.find((q) => q.id === a.id)!.questions,
            })),
          }
        : s,
    );
  }
  return (
    <main className="reto-app">
      <header className="reto-header">
        <Link
          href={preview ? "/fisio/contenido/lanzamiento" : "/"}
          className="reto-brand"
        >
          <Image
            src={teamLogo}
            alt="FisioFit Team"
            width={500}
            height={500}
            sizes="(max-width: 760px) 104px, 120px"
            priority
          />
        </Link>
        <span className="reto-edition">
          RECUPERA <span>/</span> ENERO 2027
        </span>
        {state.enrolled && !preview && (
          <button
            className="reto-text-button"
            onClick={async () => {
              if (editor.current && !(await editor.current.flush())) return;
              try {
                await launchRequest("/api/reto-recupera/access", {
                  action: "logout",
                });
                location.href = "/";
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            Salir
          </button>
        )}
      </header>
      {preview && (
        <div className="reto-preview">
          <span>Vista previa · Las respuestas de prueba no se envían</span>
          <div>
            {[
              ["Registro", "2027-01-04T10:00:00+01:00"],
              ["Lunes 11", "2027-01-11T09:00:00+01:00"],
              ["Martes 12", "2027-01-12T09:00:00+01:00"],
              ["Miércoles 13", "2027-01-13T09:00:00+01:00"],
              ["Clase", CLASS_DATE],
            ].map(([label, date]) => (
              <button
                key={label}
                aria-pressed={Date.parse(state.now) === Date.parse(date)}
                onClick={() => void previewDay(date)}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}
      {!state.enrolled ? (
        <Access state={state} onEntered={refresh} />
      ) : (
        <div className="reto-layout">
          <aside className="reto-sidebar">
            <div className="reto-sidebar-intro">
              <span className="reto-kicker">TU ESPACIO</span>
              <h2>
                Mi reto<span>.</span>
              </h2>
              <p>
                Hola, {state.identity?.name.split(" ")[0]} 👋
                <br />
                Cada día, un paso más.
              </p>
            </div>
            <div className="reto-progress-label">
              <span>Tu recorrido</span>
              <strong>{completed} / 4</strong>
            </div>
            <div className="reto-progress">
              <span style={{ width: `${completed * 25}%` }} />
            </div>
            <nav aria-label="Actividades del reto">
              <button
                disabled={switching}
                className={active === "welcome" ? "active" : ""}
                onClick={() => void navigate("welcome")}
              >
                <span className="reto-nav-icon">
                  {state.welcomeCompleted ? (
                    <CheckCircle2 size={20} />
                  ) : (
                    <Play size={19} />
                  )}
                </span>
                <span>
                  <strong>Bienvenida</strong>
                  <small>
                    {state.welcomeCompleted ? "Completada" : "Empieza aquí"}
                  </small>
                </span>
                <ChevronRight size={16} />
              </button>
              {state.activities.map((a, index) => (
                <button
                  key={a.id}
                  disabled={switching}
                  className={`${active === a.id ? "active" : ""} ${a.locked ? "locked" : ""}`}
                  onClick={() => void navigate(a.id)}
                >
                  <span className="reto-nav-icon">
                    {a.locked ? (
                      <LockKeyhole size={19} />
                    ) : a.response?.completedAt ? (
                      <CheckCircle2 size={20} />
                    ) : (
                      `0${index + 1}`
                    )}
                  </span>
                  <span>
                    <strong>{a.title}</strong>
                    <small>
                      {a.locked
                        ? `Se abre el ${formatDate(a.date)}`
                        : a.response?.completedAt
                          ? "Completada"
                          : a.response
                            ? "En curso"
                            : "Disponible"}
                    </small>
                  </span>
                </button>
              ))}
              <button
                disabled={switching}
                className={active === "summary" ? "active" : ""}
                onClick={() => void navigate("summary")}
              >
                <span className="reto-nav-icon">
                  <Target size={19} />
                </span>
                <span>
                  <strong>Mi resumen</strong>
                  <small>Lo que quieres recuperar</small>
                </span>
              </button>
              <button
                disabled={switching}
                className={active === "class" ? "active" : ""}
                onClick={() => void navigate("class")}
              >
                <span className="reto-nav-icon">
                  <Video size={20} />
                </span>
                <span>
                  <strong>La clase contigo</strong>
                  <small>Jueves 14 · 19:30 h</small>
                </span>
              </button>
            </nav>
            <div className="reto-sidebar-bottom">
              <Clock3 size={15} /> Horario de España peninsular
            </div>
          </aside>
          <section className="reto-main" aria-label="Contenido de la actividad">
            {error && (
              <p className="reto-error" role="alert">
                {error}
              </p>
            )}
            {active === "welcome" && (
              <>
                <div className="reto-title-row">
                  <span className="reto-kicker">BIENVENIDA AL RETO</span>
                  <span className="reto-pill">
                    <span /> Disponible desde hoy
                  </span>
                </div>
                <h1>
                  Tu vuelta
                  <br />
                  <em>empieza aquí.</em>
                </h1>
                <p className="reto-lede">
                  Piensa en ese movimiento que ahora estás dejando fuera del
                  WOD. Esta semana vamos a poner orden para que veas cómo
                  orientar tu vuelta.
                </p>
                <VideoSlot
                  url={state.welcomeVideo}
                  title="Te cuento cómo vamos a trabajar"
                />
                <div className="reto-welcome-bottom">
                  <div>
                    <h3>Un rato para ti, cada día.</h3>
                    <p>
                      Escucha la introducción y responde con calma. Puedes salir
                      y seguir después; tus respuestas se quedan guardadas.
                    </p>
                  </div>
                  <button
                    className={
                      state.welcomeCompleted ? "reto-secondary" : "reto-primary"
                    }
                    disabled={state.welcomeCompleted}
                    onClick={welcomeDone}
                  >
                    {state.welcomeCompleted ? (
                      <>
                        <Check size={18} /> Bienvenida completada
                      </>
                    ) : (
                      <>
                        Lo tengo, empezamos <ArrowRight size={17} />
                      </>
                    )}
                  </button>
                </div>
                <div className="reto-next">
                  <Flag size={23} />
                  <div>
                    <span>TU SIGUIENTE PASO</span>
                    <strong>
                      {next
                        ? next.title
                        : state.activities.every((a) => a.response?.completedAt)
                          ? "Ya tienes tu resumen para la clase"
                          : "El 11 de enero abrimos la primera actividad"}
                    </strong>
                    <p>
                      {next
                        ? "Ya la tienes disponible. Puedes empezar cuando quieras."
                        : "Las actividades se abrirán aquí automáticamente. Las anteriores seguirán disponibles."}
                    </p>
                  </div>
                  {next && (
                    <button
                      className="reto-icon-button"
                      aria-label="Ir a la siguiente actividad"
                      onClick={() => void navigate(next.id)}
                    >
                      <ArrowRight />
                    </button>
                  )}
                </div>
              </>
            )}
            {activity &&
              (activity.locked ? (
                <div className="reto-locked-panel">
                  <div className="reto-large-icon">
                    <LockKeyhole size={32} />
                  </div>
                  <span className="reto-kicker">{activity.eyebrow}</span>
                  <h1>{activity.title}</h1>
                  <p className="reto-lede">{activity.description}</p>
                  <div className="reto-open-date">
                    <Clock3 size={19} /> Se abre el {formatDate(activity.date)}{" "}
                    a las 00:00 h
                  </div>
                  <p>
                    Cuando llegue el día, podrás entrar aquí y empezar.
                    <br />
                    Mientras tanto, tienes la bienvenida disponible.
                  </p>
                  <button
                    className="reto-secondary"
                    onClick={() => void navigate("welcome")}
                  >
                    Volver a la bienvenida
                  </button>
                </div>
              ) : (
                <>
                  <span className="reto-kicker">
                    {activity.eyebrow} · {formatDate(activity.date)}
                  </span>
                  <h1 className="reto-activity-title">{activity.title}</h1>
                  {editing ? (
                    <ActivityEditor
                      key={activity.id}
                      ref={editor}
                      activity={activity}
                      preview={preview}
                      onSaved={onSaved}
                      onComplete={() => setEditing(false)}
                    />
                  ) : (
                    <>
                      <p className="reto-lede">{activity.description}</p>
                      {activity.response?.completedAt ? (
                        <div className="reto-completed">
                          <CheckCircle2 size={36} />
                          <h2>Actividad completada</h2>
                          <p>
                            Ya está guardada en tu resumen. Puedes revisar o
                            cambiar tus respuestas cuando quieras.
                          </p>
                          <div className="reto-button-row">
                            <button
                              className="reto-primary"
                              onClick={() => void navigate("summary")}
                            >
                              Ver mi resumen <ArrowRight size={17} />
                            </button>
                            <button
                              className="reto-secondary"
                              onClick={() => setEditing(true)}
                            >
                              Revisar respuestas
                            </button>
                          </div>
                        </div>
                      ) : (
                        <>
                          <VideoSlot
                            url={activity.video}
                            title="Antes de empezar, un minuto contigo"
                          />
                          <div className="reto-start-row">
                            <span>
                              {activity.questions.length} preguntas · A tu ritmo
                            </span>
                            <button
                              className="reto-primary"
                              onClick={() => setEditing(true)}
                            >
                              {activity.response
                                ? "Continuar actividad"
                                : "Empezar actividad"}
                              <ArrowRight size={18} />
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </>
              ))}
            {active === "summary" && <Summary state={state} />}
            {active === "class" && (
              <>
                <span className="reto-kicker">EL SIGUIENTE PASO, JUNTOS</span>
                <h1>
                  La clase
                  <br />
                  <em>contigo.</em>
                </h1>
                <p className="reto-lede">
                  Cómo orientar la vuelta al movimiento de CrossFit que hoy te
                  duele: iremos desde ese objetivo hacia atrás para entender qué
                  pasos pueden acercarte a él.
                </p>
                <div className="reto-class-card">
                  <Video size={36} />
                  <h2>Jueves 14 de enero</h2>
                  <strong>19:30 h · España peninsular</strong>
                  <p>
                    Reserva entre 60 y 90 minutos. Ten tu resumen a mano y trae
                    tu pregunta.
                  </p>
                  {state.classOpen && state.liveUrl ? (
                    <a
                      className="reto-primary"
                      href={state.liveUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Entrar en la clase <ArrowRight size={18} />
                    </a>
                  ) : (
                    <span className="reto-pill">
                      {state.classOpen
                        ? "Publicaremos aquí el enlace de la clase."
                        : "El acceso se activará al comenzar la clase."}
                    </span>
                  )}
                </div>
                <button
                  className="reto-secondary"
                  onClick={() => void navigate("summary")}
                >
                  <Sparkles size={17} /> Preparar mi resumen
                </button>
              </>
            )}
          </section>
        </div>
      )}
      <footer className="reto-footer">
        FisioFit Team · RECUPERA{" "}
        <Link href="/reto-recupera/privacidad">Privacidad</Link>
      </footer>
    </main>
  );
}
