"use client";
import { useEffect, useRef, useState } from "react";
import { VISIT_SECONDS, VISIT_VERSION } from "@/lib/launch/contracts";
import { launchRequest } from "./request";

const PREF = "ff-recupera-2027-choice";
function preference() {
  return document.cookie
    .split("; ")
    .find((cookie) => cookie.startsWith(PREF + "="))
    ?.split("=")[1];
}
export const acceptsMeasurement = () => preference() === "v1.yes";

export function VisitChoice({
  active,
  preview,
}: {
  active: boolean;
  preview: boolean;
}) {
  const [choice, setChoice] = useState("");
  const [edit, setEdit] = useState(false);
  const [nearForm, setNearForm] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current) return;
    initialized.current = true;
    const saved = preview ? "" : preference();
    if (saved === "v1.yes" || saved === "v1.no") setChoice(saved);
    else setChoice("unknown");
    if (active && saved === "v1.yes") {
      void launchRequest("/api/reto-recupera/visit", {
        consent: true,
        version: VISIT_VERSION,
      }).catch(() => {});
    }
  }, [active, preview]);

  useEffect(() => {
    const form = document.getElementById("inscripcion");
    if (!active || !form || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) =>
      setNearForm(entry.isIntersecting),
    );
    observer.observe(form);
    return () => observer.disconnect();
  }, [active]);

  async function choose(accepted: boolean) {
    const value = accepted ? "v1.yes" : "v1.no";
    setBusy(true);
    setError("");
    if (!preview) {
      document.cookie =
        PREF +
        "=" +
        value +
        "; Path=/reto-recupera/registro; SameSite=Lax; Max-Age=" +
        VISIT_SECONDS +
        (location.protocol === "https:" ? "; Secure" : "");
      try {
        if (accepted)
          await launchRequest("/api/reto-recupera/visit", {
            consent: true,
            version: VISIT_VERSION,
          });
        else if (choice === "v1.yes" || error)
          await launchRequest("/api/reto-recupera/visit", {}, "DELETE");
      } catch {
        if (!accepted)
          setError(
            "Medición desactivada. No pudimos borrar la visita anterior. Vuelve a pulsar Rechazar.",
          );
      }
    }
    setChoice(value);
    setEdit(false);
    setBusy(false);
  }

  if (!choice || (!active && choice === "unknown")) return null;
  const show = edit || !!error || (active && !nearForm && choice === "unknown");
  return (
    <>
      <button className="rr-pref" type="button" onClick={() => setEdit(!edit)}>
        {edit ? "Cerrar preferencias" : "Preferencias de medición"}
      </button>
      {show && (
        <aside className="rr-consent" aria-label="Medición opcional">
          <p>
            ¿Aceptas una cookie para medir visitas e inscripciones? Es opcional.{" "}
            <a
              href="/reto-recupera/privacidad#medicion"
              target="_blank"
              rel="noreferrer"
            >
              Detalles
            </a>
          </p>
          {error && <p role="alert">{error}</p>}
          <div>
            <button
              type="button"
              disabled={busy}
              onClick={() => void choose(false)}
            >
              Rechazar
            </button>
            <button
              type="button"
              disabled={busy || !active}
              onClick={() => void choose(true)}
            >
              {!active && choice === "v1.yes" ? "Aceptada" : "Aceptar"}
            </button>
            {edit && (
              <button type="button" onClick={() => setEdit(false)}>
                Cerrar
              </button>
            )}
          </div>
        </aside>
      )}
    </>
  );
}
