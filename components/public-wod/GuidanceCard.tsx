"use client";
import { useState } from "react";
import { Play, X } from "lucide-react";
import { guidanceVideo, type GuidanceCard as Card } from "@/lib/public-wod/guidance";

export function GuidanceCard({ card, onClose, onAction, contactUrl, onContact, preview = false }: {
  card: Card; onClose?: () => void; onAction?: (action: Card["action"]) => void; contactUrl?: string; onContact?: () => void; preview?: boolean;
}) {
  const [playing, setPlaying] = useState(false);
  const video = guidanceVideo(card.videoUrl);
  return <article className={`pw-card pw-guidance-card${card.trigger === "review" ? " pw-guidance-review" : ""}`} aria-label={card.title}>
    <div className="pw-row"><div className="pw-eyebrow">{card.trigger === "review" ? "Un momento para revisar" : "Ales te acompaña"}</div>{onClose && <button className="pw-link pw-guidance-close" type="button" aria-label={`Cerrar ayuda: ${card.title}`} onClick={onClose}><X size={20} /></button>}</div>
    <h3>{card.title}</h3><p className="pw-guidance-copy">{card.text}</p>
    <div className="pw-actions">{video && <button type="button" className="pw-secondary" onClick={() => setPlaying(!playing)}><Play size={17} />{playing ? "Cerrar vídeo" : "Ver vídeo de Ales"}</button>}
      {card.action !== "none" && (card.action === "case" && contactUrl && !preview ? <a className="pw-button" href={contactUrl} target="_blank" rel="noreferrer" onClick={onContact}>{card.buttonLabel}</a> : <button type="button" disabled={preview} onClick={() => onAction?.(card.action)}>{card.buttonLabel}</button>)}
    </div>
    {playing && video && (video.kind === "file" ? <video className="pw-video" src={video.src} controls playsInline preload="metadata" aria-label={card.title} /> : <iframe className="pw-video" title={card.title} src={video.src} referrerPolicy="no-referrer" allow="fullscreen; picture-in-picture" allowFullScreen />)}
  </article>;
}
