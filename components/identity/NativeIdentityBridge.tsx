"use client";
import { useEffect } from "react";
import { Capacitor } from "@capacitor/core";
import { identityApi } from "./IdentityAccess";
export function NativeIdentityBridge() {
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false, active = false; let remove: (() => Promise<void>) | undefined;
    async function handle(raw: string) {
      try {
        const url = new URL(raw);
        if (url.protocol !== "com.fisiofitteam.app:" || url.hostname !== "identity" || url.pathname !== "/callback") return;
        const code = new URLSearchParams(url.hash.slice(1)).get("code");
        if (!code || !/^[A-Za-z0-9_-]{43}$/.test(code) || active) return;
        const pending = JSON.parse(sessionStorage.getItem("fisio-identity-native") || "null");
        if (!pending || pending.expiresAt < Date.now()) return;
        active = true;
        const result = await identityApi("native-exchange", "POST", { code, verifier: pending.verifier });
        sessionStorage.removeItem("fisio-identity-native");
        if (Capacitor.isPluginAvailable("Browser")) { const { Browser } = await import("@capacitor/browser"); await Browser.close().catch(() => {}); }
        window.location.assign(result.returnTo);
      } catch { active = false; window.dispatchEvent(new CustomEvent("identity-error")); }
    }
    (async () => {
      const { App } = await import("@capacitor/app");
      const listener = await App.addListener("appUrlOpen", ({ url }) => { void handle(url); });
      if (disposed) { await listener.remove(); return; } remove = () => listener.remove();
      const launch = await App.getLaunchUrl(); if (launch?.url) await handle(launch.url);
    })();
    return () => { disposed = true; void remove?.(); };
  }, []);
  return null;
}
