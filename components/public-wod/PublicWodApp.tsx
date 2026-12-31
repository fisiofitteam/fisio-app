"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ArrowLeft, Camera, Check, MessageCircle } from "lucide-react";
import teamLogo from "@/public/brand/fisiofitteam.png";
import { ALTERNATIVES, WHATSAPP_NUMBER, type AdaptInput, type AlternativeId, type EntryDTO, type Feedback, type ProfileDTO, type SelfTest, type ShoulderProfile } from "@/lib/public-wod/contracts";
import { clinicalGate } from "@/lib/public-wod/engine";
import { Onboarding } from "./Onboarding";
import { FeedbackForm } from "./FeedbackForm";
import { SelfTestForm } from "./SelfTestForm";
import "./public-wod.css";
import { AppGuide } from "./AppGuide";
import { GuidanceCenter } from "./GuidanceCenter";
import { HomeActions } from "./HomeActions";
import { AccountSetup } from "./AccountSetup";
import { AccessLogin } from "./AccessLogin";
import { parsePublicAccessLink } from "@/lib/public-wod/access-link";
import { AccessPanel } from "./AccessPanel";
import { WodLanding } from "./WodLanding";
import type { PublicAccessConfig } from "@/lib/public-wod/access";
async function api(path: string, method = "GET", body?: unknown) {
  const signup = path === "profile" && method === "POST";
  const controller = signup ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), 25000) : undefined;
  let res: Response, data;
  try {
    res = await fetch(`/api/public-wod/${path}`, { method, signal: controller?.signal, cache: "no-store", headers: body instanceof FormData ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : body instanceof FormData ? body : JSON.stringify(body) });
    data = await res.json().catch(() => {
      if (res.ok) throw new Error("No hemos podido confirmar la respuesta. Vuelve a intentarlo.");
      return { error: "No hemos podido conectar. Vuelve a intentarlo." };
    });
  } catch (e) {
    if (signup) throw new Error("No hemos podido confirmar el alta. Revisa tu conexión y vuelve a intentarlo. Si ya tienes cuenta, inicia sesión con tu email.");
    throw e;
  } finally { clearTimeout(timer); }
  if (!res.ok) throw Object.assign(new Error(data.error || "No se ha podido completar la acción."), { status: res.status });
  return data;
}
const labels = { context: "Formato", keep: "Mantener", adjust: "Ajustar carga o volumen", replace: "Cambiar de variante", confirm: "Confirma una alternativa", review: "Necesita aclaración" };
const readyOptions = [
  { value: "RED", title: "Hoy estoy peor", detail: "Más molestias, rigidez o fatiga." },
  { value: "AMBER", title: "Como habitualmente", detail: "Me mantengo estable." },
  { value: "GREEN", title: "Hoy estoy mejor", detail: "Menos molestias y más descanso." },
] as const;
export function PublicWodApp({ videos, accessConfig, entryOnly = false }: { entryOnly?: boolean; videos: Record<string, string>; accessConfig: PublicAccessConfig }) {
  const [resetKey,setResetKey]=useState("");
  const [communityKey, setCommunityKey] = useState("");
  const [purchaseRequested, setPurchaseRequested] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginOpen, setLoginOpen] = useState(entryOnly);
  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [screen, setScreen] = useState<"loading" | "welcome" | "onboarding" | "app">("loading");
  const [tab, setTab] = useState<"home" | "adapt" | "history" | "profile" | "test" | "edit">("home");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [notice, setNotice] = useState("");
  const [raw, setRaw] = useState("");
  const [readiness, setReadiness] = useState<AdaptInput["readiness"] | "">("");
  const [painBefore, setPainBefore] = useState("");
  const [safety, setSafety] = useState<"none" | "new" | "">("");
  const [confirmed, setConfirmed] = useState(false);
  const [result, setResult] = useState<EntryDTO | null>(null);
  const [currentInput, setCurrentInput] = useState<AdaptInput | null>(null);
  const [feedbackId, setFeedbackId] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [historyOffset, setHistoryOffset] = useState(0);
  const started = useRef(false);
  const busyRef = useRef(false);
  const requestIdRef = useRef<string | null>(null);
  const dayRef = useRef(new Date().toLocaleDateString());
  function invalidateResult() { setResult(null); setCurrentInput(null); requestIdRef.current = null; }
  useEffect(() => {
    const checkDay = () => { const day = new Date().toLocaleDateString(); if (day !== dayRef.current) { dayRef.current = day; setReadiness(""); setPainBefore(""); setSafety(""); setConfirmed(false); invalidateResult(); } };
    window.addEventListener("focus", checkDay); document.addEventListener("visibilitychange", checkDay);
    return () => { window.removeEventListener("focus", checkDay); document.removeEventListener("visibilitychange", checkDay); };
  }, []);
  const resultRef = useRef<HTMLDivElement>(null);
  const feedbackRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (feedbackId) feedbackRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [feedbackId, tab]);
  useEffect(() => {
    if (started.current) return; started.current = true;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const key = fragment.get("acceso"), community = fragment.get("comunidad"), recovery = fragment.get("recuperar");
    const search = new URLSearchParams(window.location.search), payment = search.get("pago");
    if (community) setCommunityKey(community.trim());
    const passwordReset = fragment.get("clave");
    if (passwordReset) { setResetKey(passwordReset); setLoginOpen(true); setScreen("welcome"); window.history.replaceState(null,"",window.location.pathname); return; }
    if (search.get("compra") === "cancelada") setNotice("La compra no se ha completado. Puedes volver a intentarlo o utilizar tu código de la comunidad.");
    if (key || community || recovery || payment) { search.delete("pago"); window.history.replaceState(null, "", window.location.pathname + (search.toString() ? `?${search}` : "")); }
    (async () => {
      try {
        let current: ProfileDTO;
        if (recovery) { const restored = await api("recover", "POST", { action: "redeem", key: recovery }); current = restored.profile; setNotice("Perfil recuperado. Crea tu contraseña para entrar fácilmente la próxima vez."); }
        else current = key ? await api("session", "POST", { action: "restore", key }) : await api("profile");
        setProfile(current); setScreen("app");
        if (payment) {
          try { const confirmed = await api("confirm-payment", "POST", { sessionId: payment }); setProfile(confirmed.profile); setNotice(confirmed.paid ? "Pago confirmado. Tu acceso de por vida está activo." : "El pago aún no está confirmado. Puedes comprobarlo de nuevo desde tu perfil."); }
          catch (e: any) { setError(e.message); }
        }
      } catch (e: any) { if (e.status !== 401 || key || recovery) setError(e.message); setScreen("welcome"); }
    })();
  }, []);
  async function work<T>(fn: () => Promise<T>): Promise<T | undefined> {
    if (busyRef.current) return; busyRef.current = true; setBusy(true); setError(""); setNotice("");
    try { return await fn(); } catch (e: any) { setError(e.message || "Ha ocurrido un error. Inténtalo de nuevo."); if (e.status === 402) { try { setProfile(await api("profile")); } catch { /* preserve the original error */ } } } finally { busyRef.current = false; setBusy(false); }
  }
  function openSignupLogin(email: string) {
    setLoginEmail(email); setError(""); setNotice(""); setLoginOpen(true); setScreen("welcome");
    window.scrollTo({ top: 0 });
  }
  function startSignup() {
    setError(""); setNotice(""); setLoginOpen(false); setScreen("onboarding");
  }
  async function saveProfile(data: { profile: ShoulderProfile; name: string; phone: string; marketingConsent: boolean; healthConsent: boolean; email?: string; password?: string }) {
    await work(async () => {
      if (profile) { const updated = await api("profile", "PATCH", { profile: data.profile }); setProfile(updated); setTab("profile"); invalidateResult(); setNotice("Perfil actualizado. Las próximas propuestas usarán estas respuestas."); }
      else {
        const params = new URLSearchParams(window.location.search);
        const created = await api("profile", "POST", { ...data, source: { source: (params.get("utm_source") || "directo").slice(0, 100), medium: (params.get("utm_medium") || "").slice(0, 100), campaign: (params.get("utm_campaign") || "").slice(0, 100) } });
        if (!created.profile?.access) throw new Error("No hemos podido confirmar el alta. Vuelve a intentarlo o inicia sesión.");
        setProfile(created.profile); setScreen("app"); setTab("home"); setNotice(created.profile.access.allowed ? "Tu cuenta está lista." : communityKey ? "" : "Tu cuenta está creada. Activa tu acceso para empezar con el primer WOD.");
      }
    });
  }
  function upsertEntry(entry: EntryDTO) {
    setProfile(previous => previous ? { ...previous, entries: [entry, ...previous.entries.filter(e => e.id !== entry.id)] } : previous);
  }
  async function adapt(alternative?: AlternativeId) {
    await work(async () => {
      const input: AdaptInput = alternative && currentInput && result ? { ...currentInput, entryId: result.id, confirmedAlternatives: Array.from(new Set([...currentInput.confirmedAlternatives, alternative])) }
        : { rawText: raw, readiness: readiness as AdaptInput["readiness"], painBefore: Number(painBefore), safetyToday: safety as "none" | "new", confirmedText: true, confirmedAlternatives: [], requestId: requestIdRef.current || (requestIdRef.current = crypto.randomUUID()) };
      const entry = await api("adapt", "POST", input); setCurrentInput(input); setResult(entry); upsertEntry(entry); setFeedbackId(null);
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 100);
    });
  }
  async function readImage(file?: File) {
    if (!file) return;
    await work(async () => {
      if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error("Elige una imagen JPG, PNG, WEBP o GIF. Para HEIC, usa una captura de pantalla.");
      if (file.size > 15 * 1024 * 1024) throw new Error("La foto es demasiado grande. Usa una captura de pantalla.");
      const bitmap = await createImageBitmap(file);
      const factor = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas"); canvas.width = Math.round(bitmap.width * factor); canvas.height = Math.round(bitmap.height * factor);
      const context = canvas.getContext("2d"); if (!context) throw new Error("No se pudo preparar la imagen.");
      context.fillStyle = "white"; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(bitmap, 0, 0, canvas.width, canvas.height); bitmap.close();
      const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/jpeg", .86));
      if (!blob) throw new Error("No se pudo preparar la imagen.");
      const form = new FormData(); form.append("image", blob, "wod.jpg");
      const data = await api("from-image", "POST", form); setRaw(data.text); setConfirmed(false); invalidateResult(); setNotice("Revisa ejercicios, repeticiones y cargas antes de continuar. Puedes corregir el texto.");
    });
  }
  function contact(kind: "question" | "case") {
    if (profile) api("contact", "POST", { kind }).catch(() => {});
    const message = `Hola, soy ${profile?.name || ""}. ${kind === "question" ? "Tengo una duda sobre mi adaptación del WOD." : "Me gustaría hablar con un fisio sobre mi caso."}${profile ? ` Mi referencia en el adaptador es ${profile.id}.` : ""}${kind === "question" && result ? ` WOD: ${result.id}.` : ""}`;
    return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(message)}`;
  }
  const wa = (kind: "question" | "case") => `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(`Hola, soy ${profile?.name || ""}. ${kind === "question" ? "Tengo una duda sobre mi adaptación del WOD." : "Me gustaría hablar con un fisio sobre mi caso."}${profile ? ` Referencia: ${profile.id}.` : ""}${kind === "question" && result ? ` WOD: ${result.id}.` : ""}`)}`;
  async function restoreAccess(link: string) {
    await work(async () => { const {action,key} = parsePublicAccessLink(link); const restored = await api(action === "restore" ? "session" : "recover", "POST", {action,key}); setProfile(action === "restore" ? restored : restored.profile); setScreen("app"); setTab("home"); setLoginOpen(false); setNotice("Tu perfil e historial ya están aquí."); });
  }
  async function loginAccount(email: string,password: string) {
    await work(async()=>{ const data=await api("account","POST",{action:"login",email,password}); setProfile(data.profile); setScreen("app"); setTab("home"); setResult(null); setHistoryOffset(0); setLoginOpen(false); setLoginEmail(""); });
  }
  async function setupAccount(email: string,password: string) {
    await work(async()=>{const data=await api("account","POST",{action:"setup",email,password});setProfile(data.profile);setNotice("Contraseña guardada. Ya puedes entrar con tu email desde cualquier dispositivo.");});
  }
  async function requestPasswordReset(email: string) { await work(async()=>{ const data=await api("account","POST",{action:"request-reset",email});setNotice(data.message); }); }
  async function resetPassword(password: string) { await work(async()=>{const data=await api("account","POST",{action:"reset",key:resetKey,password});setResetKey("");setNotice(data.message);}); }
  async function emailAccess(email: string) { await work(async () => { const result = await api("recover", "POST", {action:"request",email}); setNotice(result.message); }); }
  function goToTab(next: typeof tab) { setTab(next); setFeedbackId(null); window.scrollTo({top:0,behavior:"smooth"}); }
  async function saveFeedback(feedback: Feedback) {
    await work(async () => { const entry = await api("feedback", "POST", feedback); upsertEntry(entry); if (result?.id === entry.id) setResult(entry); requestIdRef.current = null; setCurrentInput(null); setFeedbackId(null); setNotice("Registro guardado. Se tendrá en cuenta en tus próximas propuestas."); });
  }
  async function purchase() {
    await work(async () => { const data = await api("checkout", "POST", {});
      if (data.active) { setProfile(await api("profile")); return; }
      if (data.confirmSession) { const verified = await api("confirm-payment", "POST", { sessionId: data.confirmSession }); setProfile(verified.profile); setNotice(verified.paid ? "Acceso de por vida activado." : "El pago todavía no está confirmado."); return; }
      if (data.url && new URL(data.url).hostname === "checkout.stripe.com") window.location.assign(data.url);
    });
  }
  const attemptedLink = useRef("");
  const [claiming, setClaiming] = useState(false);
  async function claimCommunity(email: string, key: string) {
    await work(async () => {
      setClaiming(true);
      try {
        const updated: ProfileDTO = await api("community", "POST", { key: key.trim(), email });
        if (!updated.access.permanent || !updated.access.allowed) throw new Error("No hemos podido confirmar el acceso. Vuelve a intentarlo.");
        setProfile(updated);
        setCommunityKey("");
        invalidateResult();
        setNotice("Tu acceso gratuito de por vida ya está activo.");
      } catch (e: any) {
        // An invalid link must not hide the manual code field.
        if (e.status === 400) setCommunityKey("");
        throw e;
      } finally {
        setClaiming(false);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }
  useEffect(() => {
    if (!communityKey || screen !== "app" || !profile || busy || busyRef.current) return;
    if (profile.access.permanent || !accessConfig.enabled) { setCommunityKey(""); return; }
    const email = profile.loginEmail;
    if (!email || attemptedLink.current === profile.id) return;
    // Redeem once per profile, only after the authenticated session is ready.
    attemptedLink.current = profile.id;
    void claimCommunity(email, communityKey);
  }, [communityKey, screen, profile, busy, accessConfig.enabled]);

  const gate = profile ? clinicalGate(profile.profile, "none") : null;
  const pendingFeedback = profile?.entries.find(e => e.result.gate === "none" && (!e.feedback || e.feedback.nextDay === "pending"));
  function openFeedback() {
    goToTab("history");
    const entry = pendingFeedback || profile?.entries.find(e => e.result.gate === "none");
    setFeedbackId(entry?.id || null);
  }
  const sectionTitles = { home: "Inicio", adapt: "Adaptar mi WOD", history: "Mi historial", profile: "Mi perfil", test: "Autotest de hombro", edit: "Mis movimientos" };
  function renderEntry(entry: EntryDTO, interactive: boolean) {
    return <article key={entry.id} className="pw-card pw-result">
      <div className="pw-row"><div><div className="pw-eyebrow">{new Date(entry.createdAt).toLocaleDateString("es-ES", { day: "numeric", month: "long" })} · Dolor previo {entry.painBefore}/10</div><h2>{entry.result.gate === "none" ? "Tu propuesta para este WOD" : "Antes de entrenar"}</h2></div><span className={`pw-dot ${entry.readiness.toLowerCase()}`}>{entry.readiness === "RED" ? "Peor" : entry.readiness === "GREEN" ? "Mejor" : "Estable"}</span></div>
      <p className={entry.result.gate === "none" ? "pw-muted" : "pw-notice pw-danger"}>{entry.result.message}</p>
      <p className="pw-notice">{entry.result.dailyAdvice}</p>
      {entry.result.lines.map(line => <div key={line.key} className={`pw-result-line ${line.status}`}><span className="pw-tag">{labels[line.status]}</span><h3>{line.original}</h3>{line.status !== "context" && <><p className="pw-prescription">{line.instruction}</p>{line.dose && <div className="pw-dose"><strong>Carga y volumen</strong><p>{line.dose}</p></div>}{line.warning && <p className="pw-coach-note"><strong>Ten en cuenta:</strong> {line.warning}</p>}</>}
        {interactive && !entry.feedback && !!line.alternatives?.length && <div className="pw-alternatives"><p>Confirma solo una opción que ya hayas realizado sin empeorar durante ni después. No la pruebes ahora para poder marcarla.</p>{line.alternatives.map(id => <button type="button" className="pw-secondary" disabled={busy} key={id} onClick={() => adapt(id)}>Ya tolero: {ALTERNATIVES.find(a => a.id === id)!.name}</button>)}</div>}
      </div>)}
      {entry.feedback && <div className="pw-summary"><strong>Tu registro</strong><p>Dolor antes: {entry.painBefore}/10 · Después: {entry.feedback.painAfter ?? "pendiente"}{entry.feedback.painAfter !== null ? "/10" : ""} · Día siguiente: {entry.feedback.painNextDay ?? "pendiente"}{entry.feedback.painNextDay !== null ? "/10" : ""}</p><p>{entry.feedback.exercises.filter(e => e.hurt).length} ejercicios con molestias registradas.</p></div>}
      <div className="pw-actions">{entry.result.gate === "none" && <button className="pw-secondary" disabled={busy} onClick={() => setFeedbackId(feedbackId === entry.id ? null : entry.id)}>{entry.feedback ? "Ver / actualizar sensaciones" : "Registrar cómo ha ido"}</button>}<a className="pw-button" href={wa("case")} target="_blank" rel="noreferrer" onClick={() => contact("case")}>Hablar con un fisio sobre mi caso</a></div>
      {feedbackId === entry.id && <div ref={feedbackRef} className="pw-feedback-target"><FeedbackForm key={entry.id} entry={entry} onSave={saveFeedback} busy={busy} /></div>}
    </article>;
  }
  return <div className={`pw-shell${screen === "welcome" || screen === "loading" ? " pw-landing-shell" : ""}`}><header className="pw-header"><a href="/adaptador-wod" className="pw-brand"><Image src={teamLogo} alt="FisioFit Team" width={500} height={500} sizes="(max-width: 650px) 104px, 120px" priority /></a><span className="pw-free">{claiming ? "Activando…" : profile?.access?.permanent ? "Acceso de por vida activo" : profile && !profile.access.allowed ? "Acceso pendiente" : accessConfig.enabled ? accessConfig.trialDays === 7 ? "Pruébalo 7 días gratis" : "Acceso de por vida" : "Herramienta gratuita"}</span></header>
    <main className="pw-main">
      {(screen === "welcome" || (screen === "app" && tab === "home")) && <AppGuide />}
      {error && screen !== "onboarding" && tab !== "edit" && <div className="pw-notice pw-danger" role="alert">{error}<button className="pw-link" onClick={() => setError("")}>Cerrar aviso</button></div>}
      {notice && <div className="pw-notice pw-success" role="status"><Check size={18} />{notice}</div>}
      {screen === "loading" && <p className="pw-loading" role="status">Cargando tu espacio…</p>}
      {screen === "welcome" && (loginOpen ? <AccessLogin initialEmail={loginEmail} key={resetKey || "login"} resetKey={resetKey} onLogin={loginAccount} onRequestReset={requestPasswordReset} onReset={resetPassword} busy={busy} onRestore={restoreAccess} onEmail={emailAccess} onStart={startSignup} /> : <><div className="pw-return"><span>¿Ya tienes tu perfil?</span><button className="pw-secondary" onClick={() => setLoginOpen(true)}>Iniciar sesión</button></div><WodLanding config={accessConfig} communityKey={communityKey} onStart={startSignup} onBuy={() => { setPurchaseRequested(true); startSignup(); }} /></>)}
      {screen === "onboarding" && <Onboarding saveError={error} onLogin={openSignupLogin} onSave={saveProfile} onCancel={() => { setError(""); setScreen("welcome"); }} busy={busy} />}
      {screen === "app" && profile && <>
        {tab === "home" ? <div className="pw-dashboard-heading"><div className="pw-eyebrow">Tu espacio de entrenamiento</div><h1>Hola, {profile.name.split(" ")[0]}.</h1><p className="pw-muted">¿Qué quieres hacer hoy?</p></div> : <div className="pw-dashboard-heading pw-section-heading"><button type="button" className="pw-back" onClick={() => goToTab("home")}><ArrowLeft size={18} aria-hidden="true" />Volver al inicio</button><h1>{sectionTitles[tab]}</h1></div>}
        <GuidanceCenter key={profile.id} profileId={profile.id} refreshKey={profile.entries} context={tab} hasResult={!!result} onAction={action => { if (action === "adapt") goToTab("adapt"); else if (action === "feedback") openFeedback(); }} contactUrl={wa("case")} onContact={() => { contact("case"); }} />
        {(tab === "home" || tab === "profile") && !profile.hasPassword && <AccountSetup email={profile.accessEmail} busy={busy} onSave={setupAccount} />}
        {tab === "home" && <>
          <HomeActions hasPendingFeedback={!!pendingFeedback} onAdapt={() => goToTab("adapt")} onFeedback={openFeedback} onHistory={() => goToTab("history")} onProfile={() => goToTab("profile")} />
          {!profile.profile.calibration && <div className="pw-test-banner"><div><strong>Ahora adaptamos por tipo de ejercicio</strong><p>Actualiza qué variantes toleras para usar las pautas de nuestra biblioteca.</p></div><button onClick={() => goToTab("edit")}>Afinar mis movimientos</button></div>}
          {!profile.access.allowed && (claiming ? <p role="status">Activando tu acceso gratuito…</p> : <AccessPanel profile={profile} config={accessConfig} communityKey={communityKey} requested={purchaseRequested} busy={busy} onPurchase={purchase} onClaim={claimCommunity} />)}
          <ol className="pw-howto"><li><span>1</span><div><strong>Antes: tu WOD y tu hombro</strong><p>Indica cómo estás y sube una foto o pega el texto.</p></div></li><li><span>2</span><div><strong>Entrena con tu adaptación</strong><p>Consulta la variante, las repeticiones y la carga de cada ejercicio.</p></div></li><li><span>3</span><div><strong>Después: guarda tus sensaciones</strong><p>Registra el dolor y qué ejercicios molestaron. Vuelve al día siguiente para completar la respuesta.</p></div></li></ol>

        </>}
        {tab === "edit" && <Onboarding saveError={error} initialStep={profile.profile.calibration ? 0 : 2} initial={profile.profile} onSave={saveProfile} onCancel={() => { setError(""); goToTab("profile"); }} busy={busy} />}
        {tab === "test" && <SelfTestForm initial={profile.selfTest} videos={videos} busy={busy} onCancel={() => goToTab("profile")} onSave={test => { work(async () => { setProfile(await api("profile", "PATCH", { selfTest: test })); invalidateResult(); setHistoryOffset(0); setTab("adapt"); setNotice("Respuestas guardadas para las próximas propuestas."); }); }} />}
        {tab === "adapt" && <>
          {!profile.access.allowed && (claiming ? <p role="status">Activando tu acceso gratuito…</p> : <AccessPanel profile={profile} config={accessConfig} communityKey={communityKey} requested={purchaseRequested} busy={busy} onPurchase={purchase} onClaim={claimCommunity} />)}
          {gate?.gate !== "none" ? <section className="pw-card"><h2>Antes de adaptar</h2><p className="pw-notice">{gate?.message}</p><button onClick={() => goToTab("edit")}>Revisar mis respuestas</button></section> : profile.access.allowed ? <section className="pw-card"><div className="pw-eyebrow">Paso 1 · Antes de entrenar</div><h2>¿Cómo está tu hombro hoy?</h2>
            <div className="pw-readiness">{readyOptions.map(option => <label key={option.value} className={`pw-readiness-option ${option.value.toLowerCase()} ${readiness === option.value ? "selected" : ""}`}><input type="radio" name="readiness" value={option.value} checked={readiness === option.value} disabled={busy} onChange={() => { setReadiness(option.value); invalidateResult(); }} /><strong>{option.title}</strong><span>{option.detail}</span></label>)}</div>
            <div className="pw-grid"><label>Dolor antes de entrenar (0–10)<select disabled={busy} value={painBefore} onChange={e => { setPainBefore(e.target.value); invalidateResult(); }}><option value="">Selecciona</option>{Array.from({ length: 11 }, (_, n) => <option key={n} value={n}>{n === 0 ? "0 · Sin dolor" : n === 10 ? "10 · Máximo dolor imaginable" : n}</option>)}</select></label><label>¿Hay alguna señal nueva de alarma?<select disabled={busy} value={safety} onChange={e => { setSafety(e.target.value as typeof safety); invalidateResult(); }}><option value="">Selecciona</option><option value="none">No</option><option value="new">Sí / tengo dudas</option></select></label></div>
            <p className="pw-muted">Señales: lesión reciente sin valorar, dolor intenso repentino, pérdida de fuerza o sensibilidad, fiebre, presión en el pecho o falta de aire.</p>
            {safety === "new" && <div className="pw-notice pw-danger">Busca valoración sanitaria antes de entrenar. Con presión en el pecho o falta de aire, llama al 112. No esperes una respuesta por WhatsApp.</div>}
            <div className="pw-divider" /><div className="pw-row"><div><div className="pw-eyebrow">Paso 2 · Tu entrenamiento</div><h2>Sube o escribe tu WOD</h2></div><label className={`pw-upload ${busy ? "disabled" : ""}`}><Camera size={18} />Subir foto o captura<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={busy || safety === "new"} onChange={e => { readImage(e.target.files?.[0]); e.target.value = ""; }} /></label></div>
            <label>WOD original<textarea disabled={busy} className="pw-wod-input" maxLength={6000} value={raw} onChange={e => { setRaw(e.target.value); setConfirmed(false); invalidateResult(); }} placeholder={"AMRAP 12 min\n10 thrusters 30 kg\n8 pull-ups\n200 m run"} /></label>
            <label className="pw-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e => setConfirmed(e.target.checked)} />He revisado los movimientos, las repeticiones y las cargas. Cada movimiento está en una línea.</label>
            <button disabled={busy || !readiness || painBefore === "" || !safety || safety === "new" || !confirmed || raw.trim().length < 3} onClick={() => adapt()}>{busy ? "Preparando…" : "Adaptar mi WOD"}</button>
          </section> : null}
          <div ref={resultRef}>{result && renderEntry(result, true)}</div>
        </>}
        {tab === "history" && <section><div className="pw-row"><h2>Entrenamientos guardados</h2><span className="pw-muted">Guardado solo para ti</span></div>{!profile.entries.length && <div className="pw-card"><p>Aquí aparecerán tus WODs y sensaciones. Empieza con tu primer entrenamiento.</p><button onClick={() => goToTab("adapt")}>Adaptar un WOD</button></div>}{profile.entries.map(entry => renderEntry(entry, false))}{profile.hasMore && <button disabled={busy} className="pw-secondary" onClick={() => work(async () => { const next = historyOffset + 20; const page = await api(`profile?offset=${next}`); setProfile({ ...profile, entries: [...profile.entries, ...page.entries.filter((e: EntryDTO) => !profile.entries.some(p => p.id === e.id))], hasMore: page.hasMore }); setHistoryOffset(next); })}>Cargar más registros</button>}</section>}
        {tab === "profile" && <section className="pw-card"><h2>Tus datos</h2><p><strong>{profile.name}</strong> · {profile.phone}</p><p>Tu objetivo: {profile.profile.goal}</p><div className="pw-actions"><button onClick={() => goToTab("edit")}>Actualizar mis respuestas</button>{gate?.gate === "none" && <button className="pw-secondary" onClick={() => goToTab("test")}>{profile.selfTest ? "Revisar autotest" : "Autotest opcional"}</button>}</div><div className="pw-divider" /><h3>Acceso y privacidad</h3>{!profile.hasPassword && profile.accessEmail && <p>Email de recuperación: {profile.accessEmail}</p>}{accessConfig.enabled && !profile.access.permanent && <button className="pw-secondary" disabled={busy} onClick={() => work(async () => { const data = await api("confirm-payment", "POST", {}); setProfile(data.profile); setNotice(data.paid ? "Compra confirmada. Acceso permanente activo." : "El pago no está confirmado todavía."); })}>Comprobar una compra pendiente</button>}{profile.hasPassword ? <><p>Tu usuario: <strong>{profile.loginEmail}</strong></p><p>Entra con este email y tu contraseña en la web o en FisioFit App.</p><button className="pw-secondary" disabled={busy} onClick={()=>requestPasswordReset(profile.loginEmail!)}>Cambiar mi contraseña por email</button></> : <p>Crea tu contraseña arriba para volver a entrar fácilmente.</p>}
          <label className="pw-check"><input type="checkbox" disabled={busy} checked={profile.marketingConsent} onChange={e => { const consent = e.target.checked; work(async () => { setProfile(await api("profile", "PATCH", { marketingConsent: consent })); setNotice(consent ? "Preferencia guardada." : "Has retirado el permiso de seguimiento comercial."); }); }} />Quiero recibir seguimiento y comunicaciones comerciales por WhatsApp.</label><p className="pw-muted">Retirar este permiso no afecta a tu acceso ni a las respuestas a las consultas que solicites.</p>
          <div className="pw-actions"><button className="pw-secondary" disabled={busy} onClick={() => work(async () => { await api("session", "POST", { action: "logout" }); setCommunityKey(""); setProfile(null); setResult(null); setScreen("welcome"); setLoginOpen(true); setHistoryOffset(0); })}>Cerrar sesión</button><button className="pw-link" onClick={() => setDeleteConfirm(true)}>Borrar mi perfil y registros</button></div>
          {deleteConfirm && <div className="pw-notice pw-danger"><p>Se eliminarán tu perfil, respuestas, historial y el acceso asociado. Si compraste el adaptador, conserva tu recibo y contacta con nosotros antes de borrar si necesitas recuperar tu compra posteriormente. Esta acción no se puede deshacer.</p><div className="pw-actions"><button disabled={busy} onClick={() => work(async () => { await api("profile", "DELETE"); setProfile(null); setResult(null); setScreen("welcome"); setDeleteConfirm(false); setNotice("Tu perfil y sus registros se han eliminado."); })}>Confirmar borrado</button><button className="pw-secondary" onClick={() => setDeleteConfirm(false)}>Cancelar</button></div></div>}
        </section>}
      </>}
      <footer className="pw-footer"><span>FisioFit Team · Entrena con contexto.</span><a href="/adaptador-wod/privacidad">Privacidad</a><a href="/adaptador-wod/condiciones">Condiciones</a></footer>
    </main>
    {screen === "app" && <a className="pw-contact" href={wa("question")} target="_blank" rel="noreferrer" onClick={() => contact("question")}><MessageCircle size={20} />Tengo dudas sobre mi adaptación</a>}
  </div>;
}
