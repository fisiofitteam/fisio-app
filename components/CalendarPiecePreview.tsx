"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { formatIcon, formatLabelOnly, parseGoals, goalColor, goalLabel, GOAL_COLOR_CLASSES } from "@/lib/content-formats";

type Card = {
  id: string;
  title: string | null;
  hook: string | null;
  format: string;
  goals: string;
};
type Preview = {
  instagram?: React.ReactNode;
  piece: Card;
  date: string;
  status: string;
  position?: { top: number; left: number; width: number };
};
type Detail = {
  blocks: string;
  recordingLocation: string | null;
  recordingOutfit: string | null;
  recordingMaterial: string | null;
  editorNotes: string | null;
};

function parseBlocks(raw: string): Array<{ label: string; content: string }> {
  try {
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr
      .map((b: any) => ({
        label: String(b?.label ?? "").trim(),
        content: String(b?.content ?? "").trim(),
      }))
      .filter((b) => b.label || b.content);
  } catch {
    return [];
  }
}

export function useCalendarPreview(month: number, year: number) {
  const [active, setActive] = useState<Preview | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const cancel = () => window.clearTimeout(timer.current);
  function close() {
    cancel();
    setActive(null);
  }
  function leave() {
    cancel();
    timer.current = window.setTimeout(() => setActive(p => p?.position ? null : p), 180);
  }
  useEffect(() => {
    close();
    function dismiss() {
      cancel();
      setActive(p => p?.position ? null : p);
    }
    function key(e: KeyboardEvent) { if (e.key === "Escape") dismiss(); }
    window.addEventListener("keydown", key);
    window.addEventListener("resize", dismiss);
    window.addEventListener("scroll", dismiss);
    return () => {
      cancel();
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", dismiss);
      window.removeEventListener("scroll", dismiss);
    };
  }, [month, year]);

  function hover(anchor: HTMLElement, item: Preview) {
    cancel();
    setActive(p => p?.position && p.piece.id !== item.piece.id ? null : p);
    timer.current = window.setTimeout(() => {
      if (!anchor.isConnected || !anchor.matches(":hover")) return;
      const rect = anchor.getBoundingClientRect();
      const right = document.documentElement.clientWidth - rect.right;
      const width = Math.min(560, Math.max(rect.left, right) - 24);
      if (width < 340) return;
      const left = right >= rect.left ? rect.right + 8 : rect.left - width - 8;
      const height = Math.min(640, window.innerHeight - 32);
      const top = Math.max(16, Math.min(rect.top - 48, window.innerHeight - height - 16));
      setActive({ ...item, position: { left, top, width } });
    }, 320);
  }
  function pin(item: Preview) {
    cancel();
    setActive(item);
  }
  return { hover, leave, pin, close, panel: active && (
    <PreviewPanel key={active.piece.id} item={active} close={close} enter={cancel} leave={leave} />
  ) };
}

function PreviewPanel({ item, close, enter, leave }: {
  item: Preview; close: () => void; enter: () => void; leave: () => void;
}) {
  const { piece, date, status, position } = item;
  const dialog = useRef<HTMLDialogElement>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/content/pieces/" + encodeURIComponent(piece.id), { signal: controller.signal, cache: "no-store" })
      .then(res => { if (!res.ok) throw Error(); return res.json(); })
      .then(data => { if (!controller.signal.aborted) setDetail(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [piece.id, attempt]);
  useEffect(() => {
    const el = dialog.current;
    if (!el || position) return;
    el.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { el.close(); document.body.style.overflow = previous; };
  }, [position]);

  const blocks = parseBlocks(detail?.blocks || "[]");
  const goals = parseGoals(piece.goals);
  const title = piece.title?.trim() || formatLabelOnly(piece.format);
  const recording = [detail?.recordingLocation, detail?.recordingOutfit, detail?.recordingMaterial];
  const content = (
    <div className="flex flex-col bg-white text-neutral-900 rounded-2xl overflow-hidden shadow-2xl border border-neutral-200 text-left"
      style={{ maxHeight: position ? "min(640px, calc(100dvh - 32px))" : "min(860px, calc(100dvh - 24px))", overflowWrap: "anywhere" }}>
      <header className="flex items-center justify-between gap-2 px-4 py-3 border-b border-neutral-100">
        <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-neutral-600">
          <span className="bg-blue-900 text-white font-bold rounded px-2 py-1">{formatIcon(piece.format)} {formatLabelOnly(piece.format)}</span>
          <span className="capitalize">{new Date(date + "T12:00:00").toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "short" })}</span>
          <span>· {status}</span>
        </div>
        <button type="button" onClick={close} className="shrink-0 rounded-full w-8 h-8 bg-neutral-100 hover:bg-neutral-200 text-xl" aria-label="Cerrar vista previa">×</button>
      </header>
      <div className="overflow-y-auto overscroll-contain px-5 py-4 space-y-4 text-sm leading-relaxed" tabIndex={0}>
        <h2 className="text-lg font-semibold leading-snug">{title}</h2>
        {!!goals.length && <div className="flex flex-wrap gap-1">
          {goals.map(g => <span key={g} className={`text-xs px-2 py-0.5 rounded ${GOAL_COLOR_CLASSES[goalColor(g)]}`}>{goalLabel(g)}</span>)}
        </div>}
        {failed ? <p role="alert">No se pudo cargar el guion. <button className="underline" onClick={() => { setFailed(false); setAttempt(n => n + 1); }}>Reintentar</button></p>
          : !detail ? <p role="status" className="text-neutral-500">Cargando guion…</p>
          : blocks.length ? blocks.map((block, index) => (
            <section key={index}>
              {block.label && <h3 className="text-xs font-bold uppercase tracking-wide text-blue-950 mb-1">{block.label}</h3>}
              {block.content && <p className="text-neutral-800 whitespace-pre-wrap">{block.content}</p>}
            </section>
          )) : <p className="text-neutral-600 whitespace-pre-wrap">{piece.hook?.trim() || "Esta pieza todavía no tiene guion."}</p>}
        {recording.some(Boolean) && <div className="text-sm space-y-1 bg-neutral-50 rounded-lg p-3">
          {recording.map((value, i) => value && <p key={i}>{["📍", "👕", "🎒"][i]} {value}</p>)}
        </div>}
        {detail?.editorNotes && <section><h3 className="text-xs font-bold uppercase tracking-wide text-blue-950 mb-1">Notas de edición</h3><p className="whitespace-pre-wrap">{detail.editorNotes}</p></section>}
      </div>
      <footer className="flex items-center justify-between gap-3 px-4 py-3 border-t border-neutral-100">
        {item.instagram
          ? <div className="min-w-0 text-xs">{item.instagram}</div>
          : <span className="text-xs text-neutral-500">{position ? "Haz clic en la tarjeta para fijar la vista" : "Vista previa"}</span>}
        <Link className="shrink-0 rounded-lg bg-neutral-900 text-white text-sm font-medium px-4 py-2 hover:bg-neutral-700" href={`/fisio/contenido/pieza/${piece.id}`}>Abrir pieza →</Link>
      </footer>
    </div>
  );
  return createPortal(position ? (
    <aside aria-label="Vista previa del guion" onPointerEnter={enter} onPointerLeave={leave} style={{ ...position, position: "fixed", zIndex: 1000 }}>{content}</aside>
  ) : (
    <dialog ref={dialog} aria-label="Vista previa del guion" className="m-auto bg-transparent p-0 rounded-2xl backdrop:bg-black/40"
      style={{ width: "min(740px, calc(100vw - 24px))", maxWidth: "none", maxHeight: "none" }}
      onCancel={e => { e.preventDefault(); close(); }} onClick={e => { if (e.target === e.currentTarget) close(); }}>
      {content}
    </dialog>
  ), document.body);
}
