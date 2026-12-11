"use client";
import { useEffect, useState } from "react";
import { GUIDANCE_ACTIONS, GUIDANCE_TRIGGERS, guidanceConfigSchema, guidanceVideo, type GuidanceCard as Card, type GuidanceConfig } from "@/lib/public-wod/guidance";

export function GuidanceSettings() {
  const [config, setConfig] = useState<GuidanceConfig | null>(null), [busy, setBusy] = useState(false), [message, setMessage] = useState(""), [error, setError] = useState(""), [preview, setPreview] = useState<string | null>(null);
  async function load() {
    try { const response = await fetch("/api/wod-leads/guidance", { cache: "no-store" }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setConfig(body); setError(""); } catch (e: any) { setError(e.message); }
  }
  useEffect(() => { void load(); }, []);
  function change(id: string, patch: Partial<Card>) { setConfig(previous => previous ? { cards: previous.cards.map(card => card.id === id ? { ...card, ...patch } : card) } : null); setMessage(""); }
  async function save() {
    setError(""); setMessage("");
    const parsed = guidanceConfigSchema.safeParse(config);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message || "Revisa los campos."); return; }
    setBusy(true);
    try { const response = await fetch("/api/wod-leads/guidance", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) }); const body = await response.json(); if (!response.ok) throw new Error(body.error); setConfig(body); setMessage("Vídeos y avisos guardados. Se aplicarán al abrir la herramienta o actualizar los registros."); }
    catch (e: any) { setError(e.message); } finally { setBusy(false); }
  }
  return <details className="card my-5"><summary className="font-semibold cursor-pointer">Vídeos y acompañamiento · Revisión de 6 entrenamientos</summary><p className="text-sm my-4">Cada tarjeta se presenta automáticamente una vez por persona y se puede volver a consultar en Ayuda y vídeos. Si no añades vídeo, se muestra el texto y su botón. Editar la tarjeta no vuelve a lanzar avisos ya vistos.</p>
    <p className="text-sm my-4">La revisión cuenta seis entrenamientos distintos con sensaciones posteriores y del día siguiente completas. Pregunta «Mejor / Igual / Peor»; la tarjeta de revisión aparece si la persona responde igual o peor. Esa respuesta no modifica los niveles ni concede permiso de contacto comercial.</p>
    {!config && !error && <p>Cargando configuración…</p>}
    {config && <form onSubmit={e => { e.preventDefault(); void save(); }}><fieldset disabled={busy}>
      {config.cards.map((card, index) => { const video = guidanceVideo(card.videoUrl); return <section key={card.id} className="border rounded-xl p-4 my-4 bg-white"><div className="flex justify-between gap-3 items-center"><h3 className="font-semibold">{index + 1}. {card.title}</h3><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={card.enabled} onChange={e => change(card.id, { enabled: e.target.checked })} />Activa</label></div>
        <div className="grid md:grid-cols-2 gap-4 my-4"><label className="text-sm">Cuándo aparece<select className="input mt-1" value={card.trigger} onChange={e => change(card.id, { trigger: e.target.value as Card["trigger"] })}>{Object.entries(GUIDANCE_TRIGGERS).map(([key, label]) => <option value={key} key={key}>{label}</option>)}</select></label><label className="text-sm">Título<input className="input mt-1" required minLength={3} maxLength={120} value={card.title} onChange={e => change(card.id, { title: e.target.value })} /></label></div>
        <label className="block text-sm my-3">Texto de la tarjeta<textarea className="input mt-1" required minLength={3} maxLength={1200} rows={3} value={card.text} onChange={e => change(card.id, { text: e.target.value })} /></label>
        <label className="block text-sm my-3">Enlace del vídeo (opcional)<input className="input mt-1" type="url" maxLength={1200} value={card.videoUrl} onChange={e => { change(card.id, { videoUrl: e.target.value }); setPreview(null); }} placeholder="https://www.youtube.com/watch?v=…" /></label><p className="text-xs text-neutral-500">YouTube público u oculto, Vimeo, Loom o enlace directo HTTPS a MP4/WebM. Comprueba que se puede ver sin iniciar sesión y que permite insertarse.</p>
        <div className="grid md:grid-cols-2 gap-4 my-4"><label className="text-sm">Acción del botón<select className="input mt-1" value={card.action} onChange={e => change(card.id, { action: e.target.value as Card["action"] })}>{Object.entries(GUIDANCE_ACTIONS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}</select></label>{card.action !== "none" && <label className="text-sm">Texto del botón<input className="input mt-1" required maxLength={80} value={card.buttonLabel} onChange={e => change(card.id, { buttonLabel: e.target.value })} /></label>}</div>
        {video && <button className="btn" type="button" onClick={() => setPreview(preview === card.id ? null : card.id)}>{preview === card.id ? "Cerrar vista previa" : "Comprobar vídeo"}</button>}{preview === card.id && video && (video.kind === "file" ? <video className="w-full aspect-video rounded-lg mt-3" src={video.src} controls playsInline preload="metadata" /> : <iframe className="w-full aspect-video rounded-lg mt-3" title={`Vista previa: ${card.title}`} src={video.src} referrerPolicy="no-referrer" allowFullScreen />)}
      </section>; })}
      <button className="btn btn-accent" type="submit" disabled={busy}>{busy ? "Guardando…" : "Guardar vídeos y avisos"}</button>
    </fieldset></form>}
    {error && <div role="alert" className="text-red-700 mt-3"><p>{error}</p>{!config && <button className="btn mt-2" onClick={load}>Reintentar</button>}</div>}{message && <p role="status" className="mt-3 text-sm">{message}</p>}
  </details>;
}
