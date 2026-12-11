"use client";
import { useEffect, useRef, useState } from "react";
import { BookOpen, X } from "lucide-react";
import { cardEligible, REVIEW_PROMPT_ID, REVIEW_WORKOUTS, type GuidanceCard as Card, type GuidanceData, type ReviewAnswer } from "@/lib/public-wod/guidance";
import { GuidanceCard } from "./GuidanceCard";

async function request(body?: unknown): Promise<GuidanceData> {
  const response = await fetch("/api/public-wod/guidance", { method: body ? "POST" : "GET", cache: "no-store", headers: { "Content-Type": "application/json" }, ...(body ? { body: JSON.stringify(body) } : {}) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "No hemos podido guardar tu revisión.");
  return data;
}
const answerLabels = { better: "Mejor", same: "Igual", worse: "Peor" };
export function GuidanceCenter({ profileId, refreshKey, context, hasResult, onAction, contactUrl, onContact }: {
  profileId: string; refreshKey: unknown; context: string; hasResult: boolean; onAction: (action: Card["action"]) => void; contactUrl: string; onContact: () => void;
}) {
  const [data, setData] = useState<GuidanceData | null>(null), [active, setActive] = useState<string | null>(null);
  const [library, setLibrary] = useState(false), [reviewOpen, setReviewOpen] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState("");
  const shown = useRef(new Set<string>()), lastAuto = useRef(""), generation = useRef(0), lastLoaded = useRef(0);
  const panel = useRef<HTMLDivElement>(null);
  const visible = ["home", "adapt", "history"].includes(context);
  useEffect(() => {
    const seq = ++generation.current; let cancelled = false;
    request().then(value => { if (!cancelled && seq === generation.current) { setData(value); lastLoaded.current++; setError(""); } }).catch(e => { if (!cancelled) setError(e.message); });
    return () => { cancelled = true; };
  }, [profileId, refreshKey]);
  async function markSeen(id: string) {
    shown.current.add(id);
    // Keep the open card on screen; persistence prevents automatic repetition next visit.
    try { await request({ action: "seen", id }); } catch (e: any) { setError(e.message); }
  }
  useEffect(() => { setActive(null); setReviewOpen(false); setLibrary(false); setMessage(""); }, [context]);
  useEffect(() => {
    if (!data || !visible || library || active || reviewOpen) return;
    const event = `${context}:${lastLoaded.current}:${hasResult}`;
    if (lastAuto.current === event) return;
    lastAuto.current = event;
    if (["home", "history"].includes(context) && data.reviewEnabled && data.progress.completeWorkouts >= REVIEW_WORKOUTS && !data.state.review && !data.state.seen.includes(REVIEW_PROMPT_ID) && !shown.current.has(REVIEW_PROMPT_ID)) {
      setReviewOpen(true); void markSeen(REVIEW_PROMPT_ID); return;
    }
    const card = data.cards.find(card => cardEligible(card, data.progress, data.state) && !data.state.seen.includes(card.id) && !shown.current.has(card.id) &&
      (context === "home" || (card.trigger === "adaptation" && context === "adapt" && hasResult) || (card.trigger === "feedback" && context === "history")));
    if (card) { setActive(card.id); void markSeen(card.id); }
  }, [data, context, hasResult, visible, library, active, reviewOpen]);
  async function answerReview(answer: ReviewAnswer) {
    setBusy(true); setError("");
    try {
      const next = await request({ action: "review", answer });
      ++generation.current; setData(next); setReviewOpen(false); setLibrary(false);
      panel.current?.scrollIntoView({ behavior: "smooth", block: "start" });
      setMessage(`Has indicado que te notas ${answerLabels[answer].toLowerCase()}. Tu respuesta está guardada y puedes revisarla desde Ayuda y vídeos.`);
      const card = next.cards.find(card => card.trigger === "review" && cardEligible(card, next.progress, next.state));
      if (card) { setActive(card.id); void markSeen(card.id); }
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  const selected = data?.cards.find(card => card.id === active && cardEligible(card, data.progress, data.state));
  if (!visible) return null;
  return <div ref={panel} className="pw-guidance">
    {context === "home" && <button className="pw-secondary pw-guidance-library" type="button" aria-expanded={library} onClick={() => { setLibrary(!library); setActive(null); setReviewOpen(false); setMessage(""); }}><BookOpen size={18} />{library ? "Cerrar ayuda y vídeos" : "Ayuda y vídeos"}</button>}
    {error && <div className="pw-notice" role="alert"><p>{error}</p><button className="pw-link" onClick={() => { request().then(value => { setData(value); setError(""); }).catch(e => setError(e.message)); }}>Reintentar ayuda</button></div>}
    {message && <div className="pw-notice" role="status">{message}<button className="pw-link" aria-label="Cerrar confirmación de revisión" onClick={() => setMessage("")}><X size={18} /></button></div>}
    {data && library && <section className="pw-card pw-guidance-library-panel"><h2>Ayuda y vídeos</h2><p className="pw-muted">Vuelve a estas explicaciones cuando lo necesites. Los vídeos se reproducen cuando tú los abres.</p>
      {data.reviewEnabled && <div className="pw-guidance-checkpoint"><h3>Tu revisión de los seis entrenamientos</h3>{data.progress.completeWorkouts < REVIEW_WORKOUTS ? <p>{data.progress.completeWorkouts} de {REVIEW_WORKOUTS} entrenamientos con registro completo. Incluye las sensaciones posteriores y las del día siguiente.</p> : <><p>{data.state.review ? `En tu revisión indicaste: ${answerLabels[data.state.review.answer]}.` : "Ya tienes seis entrenamientos completos. Cuéntanos cómo notas tu evolución."}</p><button className="pw-secondary" onClick={() => { setLibrary(false); setReviewOpen(true); panel.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}>{data.state.review ? "Revisar mi respuesta" : "Hacer mi revisión"}</button></>}</div>}
      {data.cards.filter(card => card.trigger !== "review" || cardEligible(card, data.progress, data.state)).map(card => <GuidanceCard key={card.id} card={card} onAction={onAction} contactUrl={contactUrl} onContact={onContact} />)}
    </section>}
    {data && reviewOpen && <section className="pw-card pw-guidance-review" aria-label="Revisión de seis entrenamientos"><div className="pw-eyebrow">Tu evolución al entrenar</div><h2>Llevas seis entrenamientos registrados.</h2><p>¿Cómo notas tu evolución al entrenar?</p><p className="pw-muted">Piensa en el conjunto de estos entrenamientos. Queremos saber cómo lo estás viviendo tú.</p><div className="pw-actions">{(["better", "same", "worse"] as const).map(answer => <button key={answer} type="button" className="pw-secondary" disabled={busy} onClick={() => answerReview(answer)}>{answerLabels[answer]}</button>)}</div><button className="pw-link" disabled={busy} onClick={() => setReviewOpen(false)}>Ahora no · Lo veré en Ayuda y vídeos</button></section>}
    {!library && selected && <GuidanceCard key={selected.id} card={selected} onClose={() => setActive(null)} onAction={onAction} contactUrl={contactUrl} onContact={onContact} />}
  </div>;
}
