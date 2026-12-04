"use client";
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import "./identity.css";

export type IdentityContact = { name: string; email: string; phone: string; marketingConsent: boolean; hasWodProfile: boolean; providers?: string[] };
type Providers = { enabled: boolean; google: boolean; apple: boolean; email: boolean };
export async function identityApi(path: string, method = "GET", body?: unknown) {
  const res = await fetch(`/api/identity/${path}`, { method, cache: "no-store", headers: body === undefined ? undefined : { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const data = await res.json(); if (!res.ok) throw new Error(data.error || "No hemos podido completar el acceso."); return data;
}
const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
export function IdentityAccess({ returnTo, linkWod = false, redirectOnLogin = false, onSuccess }: { returnTo: string; linkWod?: boolean; redirectOnLogin?: boolean; onSuccess?: (account: IdentityContact) => void }) {
  const [config, setConfig] = useState<Providers | null>(null), [account, setAccount] = useState<IdentityContact | null>(null);
  const [email, setEmail] = useState(""), [code, setCode] = useState(""), [challenge, setChallenge] = useState("");
  const [emailOpen, setEmailOpen] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [native, setNative] = useState(false), [nativeReady, setNativeReady] = useState(false), [embedded, setEmbedded] = useState(false);
  async function refresh() { const data = await identityApi("session"); setAccount(data.account); if (data.account) onSuccess?.(data.account); return data.account; }
  useEffect(() => {
    setNative(Capacitor.isNativePlatform()); setNativeReady(Capacitor.isPluginAvailable("Browser"));
    setEmbedded(/Instagram|FBAN|FBAV/.test(navigator.userAgent));
    identityApi("providers").then(setConfig).catch(() => {});
    refresh().catch(() => {});
    const failed = () => setError("No se ha podido completar el acceso en la app. Vuelve a intentarlo.");
    window.addEventListener("identity-error", failed);
    return () => window.removeEventListener("identity-error", failed);
    // Call once: parent callbacks are intentionally not effect dependencies.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  async function work(fn: () => Promise<void>) { if (busy) return; setBusy(true); setError(""); try { await fn(); } catch (e) { setError(e instanceof Error ? e.message : "Vuelve a intentarlo."); } finally { setBusy(false); } }
  async function social(provider: "google" | "apple") {
    await work(async () => {
      let nativeChallenge: string | undefined;
      if (native) {
        const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
        nativeChallenge = base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier))));
        sessionStorage.setItem("fisio-identity-native", JSON.stringify({ verifier, expiresAt: Date.now() + 10 * 60000 }));
      }
      const { url } = await identityApi("start", "POST", { provider, returnTo, linkWod, nativeChallenge });
      if (native) { const { Browser } = await import("@capacitor/browser"); await Browser.open({ url }); }
      else window.location.assign(url);
    });
  }
  if (!config?.enabled) return null;
  const socialReady = !native || nativeReady;
  const googleReady = config.google && socialReady && (!native || Capacitor.getPlatform() !== "ios" || config.apple);
  return <section className="identity-access" aria-label="Acceso rápido a FisioFit">
    {account ? <>
      <p className="identity-summary">Has entrado como <strong>{account.name || account.email}</strong>{account.name && <span>{account.email}</span>}</p>
      {linkWod && !account.hasWodProfile && <button type="button" className="identity-primary" disabled={busy} onClick={() => work(async () => { await identityApi("session", "POST", { action: "link-wod" }); await refresh(); })}>Vincular este perfil a mi cuenta</button>}
      <details><summary>Opciones de acceso</summary>
        <div className="identity-buttons">
          {googleReady && !account.providers?.includes("google") && <button type="button" disabled={busy} onClick={() => social("google")}>Vincular Google</button>}
          {config.apple && socialReady && !account.providers?.includes("apple") && <button type="button" disabled={busy} onClick={() => social("apple")}>Vincular Apple</button>}
          <button type="button" disabled={busy} onClick={() => work(async () => { await identityApi("session", "POST", { action: "logout" }); window.location.reload(); })}>Usar otra cuenta</button>
        </div><a href={`/acceder?returnTo=${encodeURIComponent(returnTo)}`}>Gestionar mis datos y mi acceso</a>
      </details>
    </> : <>
      <p className="identity-title">{linkWod ? "Vincula tu perfil para entrar fácilmente" : "Entra sin crear una contraseña"}</p>
      <div className="identity-buttons">
        {googleReady && <button type="button" className="identity-google" disabled={busy} onClick={() => social("google")}><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6C44.4 38.02 46.98 31.86 46.98 24.55z"/><path fill="#FBBC05" d="M10.53 28.59A14.41 14.41 0 0 1 9.75 24c0-1.59.27-3.13.76-4.59l-7.98-6.19A23.87 23.87 0 0 0 0 24c0 3.87.93 7.53 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.91-5.8l-7.73-6c-2.15 1.45-4.92 2.3-8.18 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>Continuar con Google</button>}
        {config.apple && socialReady && <button type="button" className="identity-apple" disabled={busy} onClick={() => social("apple")}><svg width="18" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.05 12.04c.02 3.2 2.81 4.26 2.84 4.28-.02.07-.45 1.53-1.47 3.04-.89 1.3-1.81 2.6-3.26 2.63-1.42.03-1.88-.85-3.5-.85-1.61 0-2.12.82-3.46.88-1.4.05-2.47-1.41-3.37-2.7-1.83-2.65-3.23-7.5-1.35-10.77a5.23 5.23 0 0 1 4.42-2.69c1.38-.03 2.68.94 3.51.94.84 0 2.4-1.16 4.05-.99.69.03 2.62.28 3.86 2.09-.1.06-2.3 1.34-2.27 4.14ZM14.4 4.06c.75-.91 1.26-2.18 1.12-3.45-1.08.04-2.39.72-3.17 1.63-.7.8-1.31 2.09-1.15 3.32 1.2.09 2.43-.61 3.2-1.5Z"/></svg>Continuar con Apple</button>}
        {config.email && <button type="button" disabled={busy} onClick={() => setEmailOpen(!emailOpen)}>Continuar con email</button>}
      </div>
      {native && !nativeReady && <p className="identity-note">Puedes entrar con tu correo. Google y Apple estarán disponibles en la próxima actualización de la app.</p>}
      {embedded && googleReady && <p className="identity-note">Si Google no se abre desde Instagram, usa el correo o abre esta página en Safari o Chrome.</p>}
      {emailOpen && <form onSubmit={e => { e.preventDefault(); work(async () => {
        if (!challenge) { const data = await identityApi("email", "POST", { action: "request", email: email.trim(), linkWod }); setChallenge(data.id); }
        else { await identityApi("email", "POST", { action: "verify", id: challenge, code }); const current = await refresh(); if (current && (redirectOnLogin || !onSuccess)) window.location.assign(returnTo); }
      }); }}>
        {!challenge ? <label>Tu correo<input type="email" autoComplete="email" autoCapitalize="none" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)} /></label> : <><p className="identity-note">Introduce el código enviado a {email}. Caduca en 10 minutos.</p><label>Código de acceso<input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ""))} /></label></>}
        <button className="identity-primary" disabled={busy}>{busy ? "Un momento…" : challenge ? "Entrar" : "Recibir código"}</button>
        {challenge && <button type="button" disabled={busy} onClick={() => { setChallenge(""); setCode(""); }}>Cambiar correo o pedir otro código</button>}
      </form>}
      <p className="identity-note">Solo usaremos tu cuenta para identificarte. <a href="/privacidad">Privacidad</a>.</p>
    </>}
    {error && <p className="identity-error" role="alert">{error}</p>}
  </section>;
}
