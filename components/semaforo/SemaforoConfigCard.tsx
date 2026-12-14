"use client";
/**
 * Card de configuración del lead magnet Semáforo del Hombro, embebido
 * en el panel /fisio/marketing-interactivo/lead-magnets/semaforo.
 *
 * Controla:
 *   · Toggle "Convertir en Quiz Funnel" — cambia el comportamiento de la
 *     landing pública. Default OFF (test público directo).
 *   · Textarea del mensaje de WhatsApp que se abre desde el CRM al pulsar
 *     "Contactar" en una respuesta. Placeholders: {{nombre}}, {{color}},
 *     {{movimientos_problema}}.
 *
 * Se guarda con autosave (debounce 800ms + flush al blur).
 */
import { useEffect, useRef, useState } from "react";
import { DEFAULT_FUNNEL_TEMPLATE } from "@/lib/semaforo/get-config";

type Config = {
  quizFunnelEnabled: boolean;
  funnelWhatsappTemplate: string;
  videoUrls: { verde: string; ambar: string; rojo: string; alarma: string };
};

export function SemaforoConfigCard({ tipo = "hombro" }: { tipo?: string }) {
  const [config, setConfig] = useState<Config | null>(null);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setConfig(null);
    fetch(`/api/semaforo/admin/config?tipo=${encodeURIComponent(tipo)}`)
      .then((r) => r.json())
      .then((d) => {
        if (d?.ok) setConfig(d.config);
      })
      .catch(() => {});
  }, [tipo]);

  async function persist(next: Partial<Config>) {
    setStatus("saving");
    setErrorMsg(null);
    try {
      const r = await fetch(`/api/semaforo/admin/config?tipo=${encodeURIComponent(tipo)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(next),
      });
      const d = await r.json();
      if (!r.ok || !d?.ok) {
        setStatus("error");
        setErrorMsg(d?.hint || d?.error || "Error al guardar");
        return;
      }
      setStatus("saved");
      setTimeout(() => setStatus((s) => (s === "saved" ? "idle" : s)), 1200);
    } catch (e: any) {
      setStatus("error");
      setErrorMsg(e?.message || "Error de red");
    }
  }

  function scheduleTemplate(next: string) {
    if (!config) return;
    setConfig({ ...config, funnelWhatsappTemplate: next });
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => persist({ funnelWhatsappTemplate: next }), 800);
  }

  function toggleFunnel(v: boolean) {
    if (!config) return;
    setConfig({ ...config, quizFunnelEnabled: v });
    persist({ quizFunnelEnabled: v });
  }

  const videoDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  function scheduleVideo(color: "verde" | "ambar" | "rojo" | "alarma", next: string) {
    if (!config) return;
    const nextVideos = { ...config.videoUrls, [color]: next };
    setConfig({ ...config, videoUrls: nextVideos });
    if (videoDebounceRef.current) clearTimeout(videoDebounceRef.current);
    const patchKey =
      color === "verde" ? "videoUrlVerde" :
      color === "ambar" ? "videoUrlAmbar" :
      color === "rojo" ? "videoUrlRojo" : "videoUrlAlarma";
    videoDebounceRef.current = setTimeout(() => persist({ [patchKey]: next } as any), 800);
  }
  function flushVideo(color: "verde" | "ambar" | "rojo" | "alarma") {
    if (!config) return;
    if (videoDebounceRef.current) {
      clearTimeout(videoDebounceRef.current);
      videoDebounceRef.current = null;
    }
    const patchKey =
      color === "verde" ? "videoUrlVerde" :
      color === "ambar" ? "videoUrlAmbar" :
      color === "rojo" ? "videoUrlRojo" : "videoUrlAlarma";
    persist({ [patchKey]: config.videoUrls[color] } as any);
  }

  useEffect(() => () => { if (debounceRef.current) clearTimeout(debounceRef.current); }, []);

  if (!config) {
    return <div className="text-xs text-neutral-400 italic">Cargando configuración…</div>;
  }

  return (
    <section className="rounded-xl p-4 mb-4" style={{ background: "#FFFFFF", border: "1px solid #E5E5E5" }}>
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <h2 className="text-sm font-semibold">⚙️ Configuración del test</h2>
          <p className="text-[11px] text-neutral-500 mt-0.5">Controla cómo funciona la landing pública y la respuesta que envía la setter.</p>
        </div>
        <span className="text-[10px] text-neutral-400 select-none">
          {status === "saving" && "guardando…"}
          {status === "saved" && <span className="text-emerald-600">✓ guardado</span>}
          {status === "error" && <span className="text-red-600">✕ error</span>}
        </span>
      </div>

      <label className="flex items-start gap-3 cursor-pointer select-none rounded-lg p-3 mb-3"
             style={{ background: config.quizFunnelEnabled ? "rgba(252,211,77,0.14)" : "#FAFAFA", border: `1px solid ${config.quizFunnelEnabled ? "#FCD34D" : "#E5E5E5"}` }}>
        <input
          type="checkbox"
          checked={config.quizFunnelEnabled}
          onChange={(e) => toggleFunnel(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-neutral-900 cursor-pointer"
        />
        <span>
          <span className="text-sm font-semibold text-neutral-800 block">🎯 Convertir en Quiz Funnel</span>
          <span className="text-[11px] text-neutral-600 block leading-snug mt-0.5">
            Cuando está activo, la landing pide nombre + Instagram + <b>teléfono con selector de país</b> al final, NO muestra
            el resultado y muestra una pantalla de gracias diciendo que Ales le contactará por WhatsApp.
            <br />
            Cuando está inactivo, la landing pide nombre + Instagram y muestra el resultado directamente (test público estándar).
          </span>
        </span>
      </label>

      {/* ── Vídeos por color ────────────────────────────────────────── */}
      <div className="rounded-lg p-3 mb-3" style={{ background: "#FAFAFA", border: "1px solid #E5E5E5" }}>
        <div className="mb-2">
          <span className="text-xs font-semibold text-neutral-700">🎥 Vídeos del resultado</span>
          <p className="text-[11px] text-neutral-500 leading-snug mt-0.5">
            Se pintan embebidos en la pantalla del resultado (test público sin funnel). Pega la URL de YouTube — se acepta watch (?v=…), embed o youtu.be. Dejar vacío = no se muestra vídeo.
          </p>
        </div>
        <div className="grid gap-2">
          {(["verde", "ambar", "rojo", "alarma"] as const).map((c) => {
            const dot = c === "verde" ? "#22C55E" : c === "ambar" ? "#F59E0B" : c === "rojo" ? "#EF4444" : "#111827";
            const label = c === "verde" ? "🟢 Verde" : c === "ambar" ? "🟡 Ámbar" : c === "rojo" ? "🔴 Rojo" : "⚫ Alarma";
            return (
              <div key={c} className="flex items-center gap-2">
                <span className="text-[11px] font-semibold w-20 shrink-0 flex items-center gap-1.5" style={{ color: dot }}>{label}</span>
                <input
                  type="url"
                  value={config.videoUrls[c]}
                  onChange={(e) => scheduleVideo(c, e.target.value)}
                  onBlur={() => flushVideo(c)}
                  placeholder="https://youtu.be/… o https://www.youtube.com/watch?v=…"
                  className="flex-1 text-xs px-2 py-1.5 rounded border"
                  style={{ borderColor: "#E5E5E5", background: "#FFFFFF" }}
                />
              </div>
            );
          })}
        </div>
      </div>

      <details className="group rounded-lg border" style={{ borderColor: "#E5E5E5", background: "#FAFAFA" }}>
        <summary className="cursor-pointer select-none list-none px-3 py-2 flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-neutral-700">
            💬 Mensaje predefinido de WhatsApp (para el botón "Contactar" del CRM)
          </span>
          <span className="text-[11px] text-neutral-400 group-open:hidden">▸ mostrar</span>
          <span className="text-[11px] text-neutral-400 hidden group-open:inline">▾ ocultar</span>
        </summary>
        <div className="px-3 pb-3 pt-1">
          <div className="flex items-center justify-end mb-1.5">
            <button
              type="button"
              onClick={() => {
                if (!confirm("Reemplazar el mensaje actual con la plantilla completa por defecto?")) return;
                setConfig({ ...config, funnelWhatsappTemplate: DEFAULT_FUNNEL_TEMPLATE });
                persist({ funnelWhatsappTemplate: DEFAULT_FUNNEL_TEMPLATE });
              }}
              className="text-[10px] font-medium px-2 py-1 rounded border border-neutral-200 hover:bg-neutral-50 bg-white"
              title="Sobrescribe con la plantilla completa que incluye la explicación del color"
            >
              🔄 Cargar plantilla completa
            </button>
          </div>
          <textarea
            value={config.funnelWhatsappTemplate}
            onChange={(e) => scheduleTemplate(e.target.value)}
            onBlur={() => {
              if (debounceRef.current) {
                clearTimeout(debounceRef.current);
                debounceRef.current = null;
              }
              persist({ funnelWhatsappTemplate: config.funnelWhatsappTemplate });
            }}
            rows={10}
            className="w-full text-sm p-2.5 rounded-lg border font-mono"
            style={{ borderColor: "#E5E5E5", background: "#FFFFFF", lineHeight: 1.5 }}
          />
          <div className="text-[10px] text-neutral-500 mt-1.5 leading-relaxed">
            <span className="font-medium text-neutral-700">Placeholders disponibles:</span><br />
            <code className="bg-neutral-100 px-1 rounded">{`{{nombre}}`}</code> — primer nombre del lead.{" "}
            <code className="bg-neutral-100 px-1 rounded">{`{{color}}`}</code> — verde / ámbar / rojo.{" "}
            <code className="bg-neutral-100 px-1 rounded">{`{{color_titulo}}`}</code> — frase larga del resultado ("Tu hombro está listo para progresar").{" "}
            <code className="bg-neutral-100 px-1 rounded">{`{{tips}}`}</code> — bullets con los 3 tips del color.{" "}
            <code className="bg-neutral-100 px-1 rounded">{`{{explicacion}}`}</code> — bloque entero: título + tips + CTA (todo junto).{" "}
            <code className="bg-neutral-100 px-1 rounded">{`{{movimientos_problema}}`}</code> — patrones con dolor/molestia.
          </div>
        </div>
      </details>

      {errorMsg && (
        <div className="mt-3 rounded-lg p-2 text-[11px]" style={{ background: "#FEE2E2", color: "#7F1D1D", border: "1px solid #FCA5A5" }}>
          {errorMsg}
        </div>
      )}
    </section>
  );
}
