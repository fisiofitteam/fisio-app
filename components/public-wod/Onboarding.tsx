"use client";
import { PasswordInput } from "./PasswordInput";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { signupIssue, signupPhone, type SignupFields, type SignupIssue } from "@/lib/public-wod/signup";
import { SHOULDER_CATEGORIES, type Calibration } from "@/lib/public-wod/calibration";
import { EQUIPMENT, EQUIPMENT_LABELS, GROUPS, SAFETY_FLAGS, type ShoulderProfile } from "@/lib/public-wod/contracts";

export function Onboarding({ initial, onSave, onCancel, busy, initialStep = 0, saveError, onLogin }: { saveError?: string; onLogin?: (email: string) => void; initialStep?: number; initial?: ShoulderProfile; onSave: (data: { profile: ShoulderProfile; name: string; phone: string; marketingConsent: boolean; healthConsent: boolean; email?: string; password?: string }) => void; onCancel: () => void; busy: boolean }) {
  const [step, setStep] = useState(initialStep);
  const [health, setHealth] = useState(!!initial);
  const [adult, setAdult] = useState(!!initial);
  const [none, setNone] = useState(initial?.safetyFlags.length === 0);
  const [flags, setFlags] = useState<string[]>(initial?.safetyFlags || []);
  const [side, setSide] = useState(initial?.side || "");
  const [duration, setDuration] = useState(initial?.duration || "");
  const [onset, setOnset] = useState(initial?.onset || "");
  const [timing, setTiming] = useState<string[]>(initial?.timing || []);
  const [diagnosis, setDiagnosis] = useState(initial?.diagnosis || "");
  const [restrictions, setRestrictions] = useState(initial?.restrictions || "");
  const [restrictionScope, setRestrictionScope] = useState<ShoulderProfile["restrictionScope"]>(initial?.restrictionScope || (initial?.restrictions !== "none" ? "unsure" : undefined));
  const [restrictedGroups, setRestrictedGroups] = useState<string[]>(initial?.restrictedGroups || []);
  const [calibration, setCalibration] = useState<Calibration>(initial?.calibration || {});
  const [restrictionNotes, setRestrictionNotes] = useState(initial?.restrictionNotes || "");
  const [trainingDays, setTrainingDays] = useState(initial?.trainingDays?.toString() || "");
  const [experience, setExperience] = useState(initial?.experience || "");
  const [equipment, setEquipment] = useState<string[]>(initial?.equipment || []);
  const [goal, setGoal] = useState(initial?.goal || "");
  const [tried, setTried] = useState(initial?.tried || "");
  const [intent, setIntent] = useState(initial?.intent || "");
  const [email,setEmail]=useState(""),[password,setPassword]=useState(""),[confirmPassword,setConfirmPassword]=useState("");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [issue, setIssue] = useState<SignupIssue | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);
  const section = useRef<HTMLElement>(null);
  useEffect(() => {
    section.current?.scrollIntoView({ block: "start" });
  }, [step]);
  useEffect(() => {
    if (saveError && step === 4 && !busy) {
      errorRef.current?.focus({ preventScroll: true });
      errorRef.current?.scrollIntoView({ block: "center" });
    }
  }, [saveError, step, busy]);
  const [marketing, setMarketing] = useState(false);
  const titles = ["Primero, tu situación", "Cuéntanos qué notas", "Cómo responde tu hombro", "Tu entrenamiento", initial ? "Tu objetivo" : "Crea tu cuenta"];
  const toggle = (values: string[], value: string) => values.includes(value) ? values.filter(v => v !== value) : [...values, value];
  const valid = [health && adult && (none || flags.length > 0) && !flags.length, !!side && !!duration && !!onset && timing.length > 0 && !!restrictions && (restrictions === "none" || restrictionScope !== "movements" || restrictedGroups.length > 0),
    SHOULDER_CATEGORIES.every(c => !!calibration[c.slug]), trainingDays !== "" && !!experience, true][step];

  function binding(field: keyof SignupFields) {
    return { name: field, "aria-invalid": issue?.field === field, "aria-describedby": issue?.field === field ? "pw-signup-issue" : undefined };
  }
  function hint(field: keyof SignupFields) {
    return issue?.field === field && <span id="pw-signup-issue" className="pw-field-error" role="alert">{issue.message}</span>;
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy || !valid) return;
    if (step < 4) { setStep(step + 1); return; }
    // Read the submitted controls, including autofill that did not emit a React change.
    const form = e.currentTarget;
    const values = new FormData(form);
    const field = (key: keyof SignupFields) => String(values.get(key) ?? "");
    const data = {
      goal: field("goal").trim(), intent: field("intent"), name: field("name").trim(),
      phone: signupPhone(field("phone")), email: field("email").trim(),
      password: field("password"), confirmPassword: field("confirmPassword"),
    };
    setName(data.name); setPhone(data.phone); setEmail(data.email);
    setPassword(data.password); setConfirmPassword(data.confirmPassword);
    const problem = signupIssue(data, !!initial);
    setIssue(problem);
    if (problem) {
      const control = form.elements.namedItem(problem.field);
      if (control instanceof HTMLElement) {
        control.focus({ preventScroll: true });
        requestAnimationFrame(() => control.scrollIntoView({ block: "center" }));
      }
      return;
    }
    const profile = { adult: true, side, duration, onset, timing, diagnosis, restrictions, restrictionScope, restrictedGroups, restrictionNotes, calibration, groups: Object.fromEntries(GROUPS.map(g => { const answers = SHOULDER_CATEGORIES.filter(c => c.group === g.id).map(c => calibration[c.slug]); return [g.id, answers.includes("none") ? "pain" : answers.includes("unknown") ? "unknown" : answers.every(a => a === "comfortable") ? "comfortable" : "dose"]; })), trainingDays: Number(trainingDays), experience, equipment, goal: data.goal, tried, intent: data.intent, safetyFlags: flags, safetyReviewed: true } as ShoulderProfile;
    onSave({ profile, name: data.name, phone: data.phone, marketingConsent: marketing, healthConsent: health,
      ...(!initial ? { email: data.email, password: data.password } : {}) });
  }
  return <section ref={section} className="pw-card pw-onboarding">
    <div className="pw-eyebrow">{initial ? "Actualizar perfil" : "Tu perfil de hombro"} · Paso {step + 1} de {titles.length}</div>
    <div className="pw-progress" aria-label={`Paso ${step + 1} de ${titles.length}`}><span style={{ width: `${(step + 1) / titles.length * 100}%` }} /></div>
    <h2>{titles[step]}</h2>
    <form noValidate={step === 4} onSubmit={submit} onChange={e => {
      if (issue && (e.target as HTMLInputElement).name === issue.field) setIssue(null);
    }}>
      {step === 0 && <>
        <p>Esta herramienta orienta sobre el entrenamiento. Hay situaciones que necesitan valoración antes de empezar.</p>
        <label className="pw-check"><input type="checkbox" checked={adult} onChange={e => setAdult(e.target.checked)} /> Tengo 18 años o más.</label>
        <label className="pw-check"><input type="checkbox" checked={health} onChange={e => setHealth(e.target.checked)} /> Consiento que FisioFit trate mis respuestas de salud y registros para personalizar las propuestas y conservar mi historial. Puedo borrar mi perfil cuando quiera. <a href="/adaptador-wod/privacidad" target="_blank" rel="noreferrer">Información sobre mis datos</a>.</label>
        {health && adult && <fieldset><legend>¿Te ocurre alguna de estas situaciones ahora?</legend>
          {SAFETY_FLAGS.map(flag => <label className="pw-check" key={flag.id}><input type="checkbox" checked={flags.includes(flag.id)} onChange={() => { setFlags(toggle(flags, flag.id)); setNone(false); }} />{flag.label}</label>)}
          <label className="pw-check"><input type="checkbox" checked={!!none} onChange={e => { setNone(e.target.checked); setFlags([]); }} />Ninguna de las anteriores.</label>
        </fieldset>}
        {!!flags.length && <div className="pw-notice pw-danger" role="alert">{flags.includes("chest") ? "Deja el entrenamiento y llama al 112. No esperes una respuesta por WhatsApp." : "Antes de entrenar, busca valoración sanitaria urgente para estas señales. No hagas las pruebas ni esperes una respuesta por WhatsApp."}</div>}
      </>}
      {step === 1 && <>
        <label>¿Qué hombro te molesta?<select value={side} onChange={e => setSide(e.target.value as typeof side)} required><option value="">Selecciona</option><option value="right">Derecho</option><option value="left">Izquierdo</option><option value="both">Ambos</option></select></label>
        <label>¿Desde cuándo?<select value={duration} onChange={e => setDuration(e.target.value as typeof duration)} required><option value="">Selecciona</option><option value="under2w">Menos de 2 semanas</option><option value="2w3m">Entre 2 semanas y 3 meses</option><option value="3m12m">Entre 3 meses y un año</option><option value="over1y">Más de un año</option></select></label>
        <label>¿Cómo empezó?<select value={onset} onChange={e => setOnset(e.target.value as typeof onset)} required><option value="">Selecciona</option><option value="gradual">Poco a poco</option><option value="movement">Con un movimiento concreto</option><option value="trauma">Tras un golpe o lesión ya valorados</option><option value="unknown">No lo sé</option></select></label>
        <fieldset><legend>¿Cuándo lo notas? Puedes marcar varias.</legend><div className="pw-options">{[["during", "Durante el entrenamiento"], ["after", "Después"], ["nextday", "Al día siguiente"], ["rest", "También en reposo"]].map(([value, label]) => <label key={value} className="pw-check"><input type="checkbox" checked={timing.includes(value)} onChange={() => setTiming(toggle(timing, value))} />{label}</label>)}</div></fieldset>
        <label>¿Te han dado algún diagnóstico? <span className="pw-muted">Opcional</span><input maxLength={600} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} placeholder="Si no tienes diagnóstico, puedes dejarlo vacío" /></label>
        <label>¿Qué te ha indicado tu profesional sobre entrenar?<select value={restrictions === "none" ? "none" : restrictions ? restrictionScope || "unsure" : ""} onChange={e => { setRestrictions(e.target.value === "none" ? "none" : "yes"); setRestrictionScope(e.target.value === "none" ? undefined : e.target.value as ShoulderProfile["restrictionScope"]); }} required><option value="">Selecciona</option><option value="none">No tengo indicaciones concretas</option><option value="advice">Puedo entrenar, ajustando carga o molestias</option><option value="movements">Debo evitar algunos movimientos concretos</option><option value="pause">Me ha indicado parar de entrenar de momento</option><option value="unsure">Tengo indicaciones, pero no sé cómo aplicarlas</option></select></label>
        {restrictions && restrictions !== "none" && <>
          {restrictionScope === "movements" && <fieldset><legend>¿Qué grupos te ha indicado evitar?</legend>{GROUPS.map(g => <label className="pw-check" key={g.id}><input type="checkbox" checked={restrictedGroups.includes(g.id)} onChange={() => setRestrictedGroups(toggle(restrictedGroups,g.id))} />{g.name}</label>)}</fieldset>}
          <label>Cuéntanos la indicación <span className="pw-muted">Opcional</span><textarea maxLength={600} value={restrictionNotes} onChange={e => setRestrictionNotes(e.target.value)} placeholder="Por ejemplo: bajar cargas, evitar un gesto concreto…" /></label>
          <p className="pw-muted">{restrictionScope === "pause" ? "Respetaremos esa pausa. Puedes guardar tu perfil y volver cuando te permitan entrenar." : "Puedes seguir usando el adaptador. Las recomendaciones habituales no bloquean tu acceso; respeta siempre las limitaciones concretas de tu profesional."}</p>
        </>}
      </>}
      {step === 2 && <><p>Elige lo que ya haces y toleras en cada tipo de ejercicio. No necesitas probar nada ahora. Si dudas entre dos opciones, elige la más sencilla.</p>
        {SHOULDER_CATEGORIES.map(category => <fieldset key={category.slug} className="pw-pattern"><legend>{category.name}</legend><p className="pw-muted">{category.examples}</p>
          <label>¿Qué puedes hacer actualmente?<select value={calibration[category.slug] || ""} onChange={e => setCalibration({...calibration,[category.slug]:e.target.value})} required><option value="">Selecciona tu punto de partida</option>{category.options.map(option => <option value={option.id} key={option.id}>{option.label}</option>)}<option value="comfortable">Todo este grupo, sin molestias ni limitaciones</option><option value="none">Todavía me molesta incluso la variante más sencilla</option><option value="unknown">No lo hago / no sé qué variante tolero</option></select></label>
          {category.options.filter(o => o.id === calibration[category.slug]).map(o => <p className="pw-calibration-detail" key={o.id}>{o.detail}</p>)}
        </fieldset>)}<p className="pw-muted">Estas respuestas eligen pautas de entrenamiento de nuestra biblioteca. No equivalen a una valoración clínica.</p></>}
      {step === 3 && <>
        <label>¿Cuántos días entrenas a la semana?<select value={trainingDays} onChange={e => setTrainingDays(e.target.value)} required><option value="">Selecciona</option>{Array.from({ length: 8 }, (_, n) => <option value={n} key={n}>{n === 0 ? "Ahora no estoy entrenando" : n}</option>)}</select></label>
        <label>¿Cuánto tiempo llevas haciendo crosstraining?<select value={experience} onChange={e => setExperience(e.target.value as typeof experience)} required><option value="">Selecciona</option><option value="new">Menos de un año</option><option value="1to3">Entre uno y tres años</option><option value="over3">Más de tres años</option></select></label>
        <fieldset><legend>¿Qué material tienes disponible?</legend><div className="pw-options">{EQUIPMENT.map(item => <label className="pw-check" key={item}><input type="checkbox" checked={equipment.includes(item)} onChange={() => setEquipment(toggle(equipment, item))} />{EQUIPMENT_LABELS[item]}</label>)}</div><p className="pw-muted">Puedes dejarlo vacío si solo entrenas con tu peso corporal.</p></fieldset>
      </>}
      {step === 4 && <>
        <label>¿Qué te gustaría volver a hacer con confianza?<textarea {...binding("goal")} value={goal} onChange={e => setGoal(e.target.value)} maxLength={400} minLength={3} required placeholder="Por ejemplo: volver a hacer snatch sin estar pendiente del hombro" />{hint("goal")}</label>
        <label>¿Qué has probado hasta ahora? <span className="pw-muted">Opcional</span><textarea value={tried} onChange={e => setTried(e.target.value)} maxLength={600} /></label>
        <label>¿Qué necesitas en este momento?<select {...binding("intent")} value={intent} onChange={e => setIntent(e.target.value as typeof intent)} required><option value="">Selecciona</option><option value="adapt">Orientarme con mis entrenamientos</option><option value="help">También quiero que me contactéis para hablar de mi recuperación</option><option value="unsure">Todavía no lo sé</option></select>{hint("intent")}</label>
        {!initial && <><div className="pw-divider" /><p>Crea tu cuenta para guardar tus WODs y entrar desde la web o la app. Tu email será tu usuario.</p>
          <label>Tu nombre<input {...binding("name")} autoComplete="given-name" value={name} onChange={e => setName(e.target.value)} minLength={2} maxLength={100} required />{hint("name")}</label>
          <label>Tu WhatsApp<input {...binding("phone")} type="tel" inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="600 111 222" required />
            {hint("phone")}<span className="pw-muted">Si tu número es español, basta con las 9 cifras. Para otros países, añade el prefijo internacional.</span>
          </label>
          <label>Tu email<input {...binding("email")} type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} />{hint("email")}</label>
          <PasswordInput name="password" invalid={issue?.field === "password"} value={password} onChange={setPassword} creating />
          {hint("password")}
          <label>Repite la contraseña<input {...binding("confirmPassword")} type="password" autoComplete="new-password" required maxLength={128} value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} />{hint("confirmPassword")}</label>
          <p className="pw-muted">Usaremos este contacto si pides ayuda. El número no se utiliza como contraseña ni se verifica por SMS.</p>
          <label className="pw-check"><input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} />Quiero recibir seguimiento y comunicaciones de FisioFit sobre sus servicios por WhatsApp. Opcional; puedo retirarlo desde mi perfil.</label>
        </>}
      </>}
      {step === 4 && saveError && !issue && !busy && <div ref={errorRef} tabIndex={-1} role="alert" className="pw-notice pw-danger">
        <p>{saveError}</p>
        {onLogin && <button className="pw-secondary" type="button" onClick={() => onLogin(email.trim())}>Iniciar sesión o recuperar contraseña</button>}
      </div>}
      <div className="pw-actions"><button type="button" className="pw-secondary" disabled={busy} onClick={() => { setIssue(null); step ? setStep(step - 1) : onCancel(); }}>{step ? "Anterior" : "Volver"}</button><button type="submit" disabled={!valid || busy}>{busy ? "Guardando…" : step === 4 ? initial ? "Guardar mi perfil" : "Crear mi cuenta" : "Continuar"}</button></div>
    </form>
  </section>;
}
