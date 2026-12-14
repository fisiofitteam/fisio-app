"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, MessageCircle } from "lucide-react";
import type { LaunchState } from "@/lib/launch/contracts";
import { acceptsMeasurement } from "./VisitChoice";
import { launchRequest } from "./request";

export function WhatsAppButton({ url }: { url: string }) {
  if (!url) return null;
  return (
    <a
      className="reto-primary reto-whatsapp"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => {
        // Keep the destination a direct link even when analytics are unavailable.
        void fetch("/api/reto-recupera/activity", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "whatsapp" }),
          keepalive: true,
        }).catch(() => {});
      }}
    >
      <MessageCircle size={21} aria-hidden />
      Entrar al grupo de WhatsApp
      <ArrowRight size={18} aria-hidden />
    </a>
  );
}

export function RegistrationForm({
  state,
  onEntered,
  preview = false,
  landing = false,
}: {
  state: Pick<LaunchState, "identity" | "registrationOpen">;
  preview?: boolean;
  landing?: boolean;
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
    if (!landing || preview || mode !== "login" || state.identity) return;
    // The patient code flow finishes in a separate tab.
    const resume = async () => {
      try {
        const session = await launchRequest("/api/reto-recupera");
        if (session.identity) await onEntered();
      } catch {
        setError(
          "No hemos podido comprobar tu sesión. Vuelve a cargar la página.",
        );
      }
    };
    window.addEventListener("focus", resume);
    return () => window.removeEventListener("focus", resume);
  }, [mode, state.identity, landing, preview, onEntered]);
  useEffect(() => {
    if (preview || landing) return;
    if (location.hash === "#entrar" && !state.identity) {
      setMode("login");
      document
        .querySelector(".reto-access-form")
        ?.scrollIntoView({ block: "start" });
      return;
    }
    const hash = new URLSearchParams(location.hash.slice(1));
    const value = hash.get("clave");
    if (value) {
      setKey(value);
      setMode("reset");
      history.replaceState(null, "", location.pathname);
    }
  }, [landing, preview]);
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (preview) {
      await onEntered();
      return;
    }
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const origin = landing
        ? { landing: true, measure: acceptsMeasurement() }
        : {};
      const body =
        mode === "reset"
          ? { action: "reset", key, password }
          : state.identity
            ? { action: "enroll", consent, ...origin }
            : mode === "register"
              ? { action: mode, name, email, password, consent, ...origin }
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
      } else if (
        !landing &&
        (body.action === "register" || body.action === "enroll")
      ) {
        window.location.assign("/reto-recupera/registro");
      } else await onEntered();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form
      className="reto-access-form"
      onSubmit={submit}
      autoComplete={preview ? "off" : undefined}
      method="post"
    >
      {preview && (
        <p className="reto-note">
          Vista previa con datos de ejemplo. Puedes probar el siguiente paso sin
          crear una cuenta.
        </p>
      )}
      <span className="reto-kicker">
        {landing ? "RETO RECUPERA · GRATIS" : "TU ESPACIO EN EL RETO"}
      </span>
      <h2>
        {mode === "reset"
          ? "Elige tu nueva contraseña"
          : state.identity
            ? `Hola, ${state.identity.name.split(" ")[0]}`
            : mode === "request-reset"
              ? "Recupera tu acceso"
              : mode === "login"
                ? "Qué bien verte de nuevo"
                : landing
                  ? "Apúntate al reto"
                  : "Empieza por aquí"}
      </h2>
      {!state.registrationOpen && mode === "register" && (
        <p className="reto-note">
          Las inscripciones aún no están abiertas. Si ya te registraste, puedes
          entrar en tu cuenta.
        </p>
      )}
      {state.identity && mode !== "reset" ? (
        <p>
          Ya tienes cuenta. Solo falta confirmar tu inscripción en esta edición.
        </p>
      ) : (
        <>
          {mode === "register" && (
            <label>
              Nombre y apellidos
              <input
                value={preview ? "Alex García" : name}
                minLength={2}
                readOnly={preview}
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
                value={preview ? "alex@example.test" : email}
                readOnly={preview}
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
                value={preview ? "Ejemplo de prueba" : password}
                readOnly={preview}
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
            checked={preview || consent}
            disabled={preview}
            onChange={(e) => setConsent(e.target.checked)}
            required
          />
          <span>
            Acepto el tratamiento de mis respuestas sobre salud para participar
            en el reto y que las revise el equipo autorizado de FisioFit.{" "}
            <Link href="/reto-recupera/privacidad" target="_blank">
              Información de privacidad
            </Link>
            .
          </span>
        </label>
      )}
      {landing && (state.identity || mode === "register") && (
        <p className="reto-muted">
          La bienvenida estará disponible al apuntarte. Los avisos de cada día
          se compartirán en el grupo de WhatsApp del reto.
        </p>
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
              ? "Confirmar mi inscripción"
              : mode === "login"
                ? "Entrar"
                : mode === "request-reset"
                  ? "Enviar enlace"
                  : "Apuntarme gratis"}
        <ArrowRight size={18} />
      </button>
      {!state.identity && !preview && (
        <div className="reto-access-links">
          <button
            type="button"
            onClick={() => {
              setMode(mode === "login" ? "register" : "login");
              setPassword("");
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
  );
}
