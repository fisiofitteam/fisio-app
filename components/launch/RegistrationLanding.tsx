"use client";

import Image from "next/image";
import { useEffect, useState } from "react";
import {
  ArrowDown,
  ArrowRight,
  CalendarDays,
  Check,
  ChevronDown,
  Clock3,
  MessageCircle,
  Video,
  Target,
  CheckCircle2,
} from "lucide-react";
import type { AgendaLandingCopy } from "@/lib/landing-content";
import teamLogo from "@/public/brand/fisiofitteam.png";
import {
  AUDIENCE_END,
  SEEN_COOKIE,
  type LaunchState,
} from "@/lib/launch/contracts";
import { RegistrationForm, WhatsAppButton } from "./RegistrationForm";
import { launchRequest } from "./request";
import "./launch.css";
import "./registration.css";

type RegistrationState = Pick<
  LaunchState,
  "identity" | "enrolled" | "registrationOpen" | "whatsappUrl"
>;
const examples = [
  {
    name: "Dominadas",
    miss: "Entrenar con mi compi sin tener que turnarnos entre la barra y las anillas.",
    win: "Volver a colgarme de la barra con confianza.",
    question: "¿Cómo paso de una dominada suelta a meterlas en el WOD?",
  },
  {
    name: "Snatch",
    miss: "Hacer la parte de haltero con el grupo en vez de cambiar siempre a clean.",
    win: "Recibir la barra por encima de la cabeza sin pensármelo tanto.",
    question:
      "¿Cómo sé si me conviene recuperar primero la profundidad o el peso?",
  },
  {
    name: "Press",
    miss: "Llegar al box un día de fuerza y hacer el mismo ejercicio que los demás.",
    win: "Volver a levantar la barra por encima de la cabeza.",
    question:
      "Si me va bien en fuerza, ¿por qué se me atraganta en la tercera ronda?",
  },
];
function SummaryExample() {
  const [index, setIndex] = useState(0);
  const example = examples[index];
  return (
    <div className="rr-demo" id="ejemplo">
      <div className="rr-phone">
        <div className="rr-phone-top">
          <span>
            <span className="rr-bolt" /> FISIOFIT
          </span>
          <span>RECUPERA</span>
        </div>
        <div className="rr-phone-title">
          <Target size={23} aria-hidden />
          Mi resumen
        </div>
        <div className="rr-phone-label">El movimiento que quiero recuperar</div>
        <div
          className="rr-examples"
          role="group"
          aria-label="Elige un movimiento para ver un ejemplo"
        >
          {examples.map((item, i) => (
            <button
              type="button"
              key={item.name}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              {item.name}
            </button>
          ))}
        </div>
        <div aria-live="polite" aria-atomic="true" className="rr-example-body">
          <div>
            <span>Lo que echo de menos</span>
            <p>{example.miss}</p>
          </div>
          <div>
            <span>Mi primera pequeña victoria</span>
            <p>{example.win}</p>
          </div>
          <div>
            <span>Mi pregunta para la clase</span>
            <p>{example.question}</p>
          </div>
        </div>
        <div className="rr-home" />
      </div>
      <p>Ejemplo de la app · Toca otro movimiento</p>
    </div>
  );
}

const questions = [
  [
    "¿Y si ahora mismo ni siquiera estoy yendo al box?",
    "También puedes participar. Solo necesitas elegir un movimiento que quieras recuperar. Las tres actividades son preguntas sobre tu experiencia. Puedes hacerlas desde el sofá, sin material ni pruebas físicas.",
  ],
  [
    "¿Cuánto tiempo me llevará?",
    "Calcula entre 5 y 10 minutos al día de lunes a miércoles. Si te saltas un día, la actividad se queda abierta y puedes retomarla. Reserva como máximo una hora y media para la clase del jueves.",
  ],
  [
    "¿Qué recibiré por WhatsApp?",
    "Te avisaré de cada actividad y te recordaré la hora de la clase. Las respuestas se quedan en tu espacio de FisioFit. Si ya estás en Hombro Antifrágil, apúntate igualmente para acceder al grupo específico de este reto.",
  ],
  [
    "¿Hace falta descargar la app o pagar algo?",
    "Es gratis y puedes entrar desde el navegador del móvil. Si ya tienes cuenta de paciente o del adaptador de WOD, usa «Ya tengo cuenta» para confirmar tu inscripción con tu acceso habitual.",
  ],
  [
    "¿Voy a recuperar el movimiento en cuatro días?",
    "Cada hombro lleva sus tiempos. En estos cuatro días vas a concretar tu objetivo y aprender cómo plantear la vuelta con ejemplos del box. El reto es educativo y no incluye una valoración individual ni una rutina personalizada.",
  ],
];
function Confirmation({
  url,
  preview,
  restart,
}: {
  url: string;
  preview: boolean;
  restart: () => void;
}) {
  const [tested, setTested] = useState(false);
  const hasGroup = preview || !!url;
  return (
    <section className="rr-done">
      <div className="rr-done-box">
        <span className="rr-confirmed">
          <CheckCircle2 size={19} />
          Inscripción confirmada
        </span>
        {hasGroup ? (
          <>
            <h1>
              Ya tienes tu plaza.
              <br />
              <em>Entra en el grupo.</em>
            </h1>
            <p>
              Por WhatsApp te avisaré cuando se abra cada actividad y te
              recordaré la clase del jueves 14 a las 19:30 h, hora peninsular
              española.
            </p>
            {preview ? (
              <button
                className="reto-primary reto-whatsapp"
                onClick={() => setTested(true)}
              >
                <MessageCircle size={21} />
                Entrar al grupo de WhatsApp
                <ArrowRight size={18} />
              </button>
            ) : (
              <WhatsAppButton url={url} />
            )}
            {tested && (
              <p className="reto-note" role="status">
                En el registro real se abrirá la invitación que guardes en el
                panel. Esta prueba no abre WhatsApp ni suma clics.
              </p>
            )}
            <small>
              Al abrir WhatsApp, pulsa «Unirme al grupo». Tu número puede ser
              visible para los demás miembros. Tus respuestas del reto se quedan
              en la app.
            </small>
            <a
              className="rr-plain"
              href={preview ? "/reto-recupera/preview" : "/reto-recupera"}
            >
              Ir a mi bienvenida <ArrowRight size={17} />
            </a>
          </>
        ) : (
          <>
            <h1>
              Ya tienes <em>tu plaza.</em>
            </h1>
            <p>
              Ya puedes ver la bienvenida. En cuanto esté disponible la
              invitación al grupo de WhatsApp, también la encontrarás ahí.
            </p>
            <a className="reto-primary" href="/reto-recupera">
              Ir a mi bienvenida <ArrowRight size={18} />
            </a>
          </>
        )}
        {preview && (
          <button className="reto-text-button" onClick={restart}>
            Volver a probar el registro
          </button>
        )}
      </div>
    </section>
  );
}

type TeamInfo = Pick<AgendaLandingCopy, "groupImageUrl" | "stats">;

function Team({ groupImageUrl, stats }: TeamInfo) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const showPhoto = groupImageUrl && !photoFailed;
  return (
    <section
      className={`rr-wrap rr-section rr-team${showPhoto ? "" : " rr-team-text"}`}
      aria-labelledby="equipo"
    >
      <h2 id="equipo">
        Somos <em>FisioFit Team.</em>
      </h2>
      {showPhoto && (
        <Image
          className="rr-team-photo"
          src={groupImageUrl}
          alt="El equipo de FisioFit Team en el box"
          width={1672}
          height={941}
          sizes="(max-width: 760px) 90vw, (max-width: 1280px) 45vw, 580px"
          unoptimized={!groupImageUrl.includes(".public.blob.vercel-storage.com/")}
          onError={() => setPhotoFailed(true)}
        />
      )}
      <div className="rr-team-copy">
        <p>
          Entrenamos en el box y somos fisios especializados en CrossFit.
          Cuando nos dices “quiero volver a hacer dominadas”, lo primero
          que te preguntamos es…
        </p>
        <p>
          <strong>
            ¿Una estricta o diez seguidas con kipping en la última ronda del
            WOD?
          </strong>{" "}
          Porque la vuelta no se prepara igual.
        </p>
        <ul className="rr-stats">
          {stats.map(({ value, label }, i) => (
            <li key={i}>
              <strong>{value}</strong>
              {label}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function RegistrationLanding({
  initial,
  team,
  markSeen = false,
  preview = false,
}: {
  initial: RegistrationState;
  team: TeamInfo | null;
  markSeen?: boolean;
  preview?: boolean;
}) {
  const [state, setState] = useState(initial);
  const open = state.registrationOpen;
  const showSignup = open && !state.enrolled;
  useEffect(() => {
    if (!markSeen || preview) return;
    try {
      // The exact same flag and fixed expiry for everyone. Only sent to the
      // landing path, never to the registration API or other campaigns.
      document.cookie =
        SEEN_COOKIE +
        "=1; Path=/reto-recupera/registro; SameSite=Lax; Expires=" +
        new Date(AUDIENCE_END).toUTCString() +
        (location.protocol === "https:" ? "; Secure" : "");
    } catch {
      // Blocked storage must not interrupt signup.
    }
  }, [markSeen, preview]);
  const enter = async () => {
    if (preview) {
      setState({ ...state, enrolled: true });
    } else {
      const { identity, enrolled, registrationOpen, whatsappUrl }: LaunchState =
        await launchRequest("/api/reto-recupera");
      if (!identity)
        throw new Error(
          "No hemos podido abrir tu sesión. Entra con tu email y contraseña para continuar.",
        );
      setState({ identity, enrolled, registrationOpen, whatsappUrl });
      if (!enrolled) {
        document.getElementById("inscripcion")?.scrollIntoView();
        return;
      }
    }
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    window.scrollTo(0, 0);
  };
  const cta = (
    <a className="reto-primary rr-cta" href="#inscripcion">
      Quiero apuntarme gratis <ArrowRight size={20} aria-hidden />
    </a>
  );
  return (
    <main className="reto-app rr">
      <div>
        <header className={showSignup ? "rr-sticky" : undefined}>
          <div className="rr-wrap rr-header">
            <div className="reto-brand">
              <Image
                src={teamLogo}
                alt="FisioFit Team"
                width={500}
                height={500}
                sizes="(max-width:760px) 104px,120px"
                priority
              />
            </div>
            {preview && (
              <span className="rr-preview">Vista previa · Sin envíos</span>
            )}
            {!state.enrolled && (
              <a
                className="rr-plain"
                href={
                  preview ? "/reto-recupera/preview" : "/reto-recupera#entrar"
                }
              >
                <span className="rr-access-label">Ya tengo acceso</span>
                <span className="rr-access-short">Entrar</span>
                <ArrowRight size={17} aria-hidden />
              </a>
            )}
            {showSignup && (
              <a className="reto-primary rr-header-cta" href="#inscripcion">
                Apuntarme gratis <ArrowRight size={17} aria-hidden />
              </a>
            )}
          </div>
        </header>
        {state.enrolled ? (
          <Confirmation
            url={state.whatsappUrl}
            preview={preview}
            restart={() => {
              setState(initial);
              window.scrollTo(0, 0);
            }}
          />
        ) : (
          <>
            <section className="rr-hero rr-wrap">
              <div className="rr-intro">
                <h1>
                  ¿Otro WOD adaptado <em>por el hombro?</em>
                </h1>
                <p>
                  Ves dominadas en la pizarra y te vas directo a las anillas a
                  hacer remo.{" "}
                  <strong>¿Cuántos meses llevas ya así?</strong>
                </p>
                <p>
                  En <strong>RECUPERA</strong>, el reto gratuito para atletas de
                  CrossFit con dolor de hombro, te enseñaré a volver a meter en
                  el WOD ese movimiento que tanto echas de menos.
                </p>
                <div className="rr-date">
                  <CalendarDays size={19} aria-hidden />
                  Del 11 al 14 de enero de 2027 · Online
                </div>
                {open ? (
                  cta
                ) : (
                  <a className="reto-primary rr-cta" href="#programa">
                    Ver cómo funciona <ArrowDown size={18} />
                  </a>
                )}
                <small>
                  {open
                    ? "Incluye acceso a la app y al grupo de WhatsApp del reto."
                    : "Las inscripciones aún no están abiertas."}
                </small>
              </div>
              <SummaryExample />
            </section>
            <div className="rr-strip">
              <div className="rr-wrap">
                <span>
                  <Clock3 />3 actividades de 5–10 min
                </span>
                <span>
                  <MessageCircle />
                  Avisos por WhatsApp
                </span>
                <span>
                  <Video />
                  Clase en directo con Ales Faus
                </span>
              </div>
            </div>
            <section className="rr-wrap rr-section rr-plan" id="programa">
              <h2>
                Ya sabes qué evitar para que no te duela el hombro.{" "}
                <em>¿Y cómo vuelves a entrenar sin miedo?</em>
              </h2>
              <div>
                <p>
                  En RECUPERA elegirás un movimiento que hoy no haces porque te
                  duele el hombro o por miedo a que vuelva el dolor.
                </p>
                <p>
                  <strong>Juntos trazaremos un plan para volver a hacerlo.</strong>{" "}
                  Aprenderás con qué variante empezar y en qué fijarte para
                  subir el peso o sumar repeticiones.
                </p>
                <p>
                  El objetivo es que, cuando lo veas en la pizarra, puedas
                  hacerlo <strong>sin dolor y sin miedo.</strong>
                </p>
                {open && cta}
              </div>
            </section>
            <section className="rr-wrap rr-live" id="clase">
              <div className="rr-live-copy">
                <h2>
                  Vamos a coger el snatch <em>y a desmontarlo.</em>
                </h2>
                <p>
                  Imagina que quieres volver a hacer squat snatch. ¿Qué pasa si
                  recibes la barra más arriba? ¿Y si puedes hacer una repetición,
                  pero en la tercera ronda el hombro te pasa factura?
                </p>
                <p>
                  En la clase en directo te enseñaré a ajustar el peso, el
                  recorrido y las repeticiones, y a aplicar ese mismo criterio
                  al movimiento que tú hayas elegido.
                </p>
              </div>
              <figure className="rr-presenter">
                <Image
                  src="/brand/ales-faus.webp"
                  alt="Ales Faus"
                  width={2048}
                  height={2048}
                  unoptimized
                />
                <figcaption>
                  <strong>Ales Faus</strong>
                  Fisioterapeuta y fundador de FisioFit Team
                </figcaption>
              </figure>
              <div className="rr-live-info">
                <div>
                  <Video size={24} aria-hidden />
                  <time dateTime="2027-01-14T19:30:00+01:00">
                    Jueves 14 de enero · 19:30 h
                  </time>
                  <small>Hora peninsular española · Hasta 90 minutos</small>
                </div>
                {open ? (
                  cta
                ) : (
                  <a href="#inscripcion" className="rr-plain">
                    Ver inscripción <ArrowDown size={16} />
                  </a>
                )}
              </div>
            </section>
            {team && <Team {...team} />}
            <section className="rr-wrap rr-section rr-faq">
              <div>
                <h2>
                  ¿Te queda <em>alguna duda?</em>
                </h2>
              </div>
              <div>
                {questions.map(([question, answer]) => (
                  <details key={question}>
                    <summary>
                      {question}
                      <ChevronDown size={20} aria-hidden />
                    </summary>
                    <p>{answer}</p>
                  </details>
                ))}
              </div>
            </section>
          </>
        )}
      </div>
      {!state.enrolled && (
        <section className="rr-signup">
          <div className="rr-wrap rr-section rr-signup-grid">
            <div>
              <h2>
                ¿Qué movimiento te haría ilusión <em>volver a hacer?</em>
              </h2>
              <ul>
                <li>
                  <Check />
                  Identifica qué te frena cada vez que intentas volver.
                </li>
                <li>
                  <Check />
                  Aprende a elegir por dónde empezar, aunque hoy no puedas hacer ni una repetición.
                </li>
                <li>
                  <Check />
                  Descubre cómo pasar de una repetición suelta a hacer varias rondas.
                </li>
              </ul>
            </div>
            <div id="inscripcion" tabIndex={-1}>
              {open ? (
                <RegistrationForm
                  landing
                  state={state}
                  onEntered={enter}
                  preview={preview}
                />
              ) : (
                <div className="reto-access-form">
                  <h2>Inscripciones cerradas</h2>
                  <p>
                    Cuando abramos las inscripciones, podrás apuntarte aquí. Si
                    ya tienes tu plaza, puedes volver a tu espacio.
                  </p>
                  <a className="reto-primary" href="/reto-recupera#entrar">
                    Entrar en mi reto <ArrowRight size={18} />
                  </a>
                </div>
              )}
            </div>
          </div>
        </section>
      )}
      <footer className="rr-wrap rr-footer">
        <span>FisioFit Team · RECUPERA</span>
        <a href="/reto-recupera/privacidad" target="_blank" rel="noreferrer">
          Privacidad
        </a>
      </footer>
    </main>
  );
}
