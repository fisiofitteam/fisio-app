"use client";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Capacitor, type PluginListenerHandle } from "@capacitor/core";
import { PushNotifications } from "@capacitor/push-notifications";
import { App } from "@capacitor/app";

type State = { supported: boolean; available: boolean; accountKey: string; permission: string; enabled: boolean; busy: boolean; error: string };
const empty: State = { supported: false, available: false, accountKey: "", permission: "", enabled: false, busy: false, error: "" };
const Context = createContext({ ...empty, enable: async () => {}, disable: async () => {} });
const preferenceKey = (account: string) => `fisio-push:${account}`;
const nativePush = () => ["ios", "android"].includes(Capacitor.getPlatform()) && Capacitor.isPluginAvailable("PushNotifications");
const deviceEndpoint = () => `/api/push/device?platform=${Capacitor.getPlatform()}`;
async function prepareChannel() {
  if (Capacitor.getPlatform() === "android") await PushNotifications.createChannel({ id: "fisiofit_alerts", name: "Avisos de FisioFit", description: "Avisos de tu cuenta y recordatorios", importance: 4, visibility: 0, vibration: true });
}

export function NativePushProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState(empty);
  const [dismissed, setDismissed] = useState(false);
  const current = useRef(empty), sequence = useRef(0);
  const ready = useRef(false);
  const activationTimeout = useRef<ReturnType<typeof setTimeout>>();
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const writeDevice = useCallback((action: () => Promise<Response>) => {
    const result = writes.current.then(action, action);
    writes.current = result.catch(() => {});
    return result;
  }, []);
  const path = usePathname();
  const update = useCallback((patch: Partial<State>) => { current.current = { ...current.current, ...patch }; setState(current.current); }, []);
  const refresh = useCallback(async () => {
    if (!nativePush()) return;
    const seq = ++sequence.current;
    try {
      const r = await fetch(deviceEndpoint(), { cache: "no-store" });
      if (!r.ok) { if (seq === sequence.current) update({ ...empty }); return; }
      const account = await r.json();
      const permissions = await PushNotifications.checkPermissions();
      if (seq !== sequence.current) return;
      const preference = localStorage.getItem(preferenceKey(account.accountKey));
      const optedOut = preference === "off";
      // Android <13 reports OS permission as granted before any user choice.
      const consent = Capacitor.getPlatform() === "ios" || preference === "on" || account.enabled;
      const permission = !consent && permissions.receive === "granted" ? "prompt" : permissions.receive;
      update({ supported: true, available: account.available, accountKey: account.accountKey, enabled: account.enabled && !optedOut && permission === "granted", permission });
      setDismissed(sessionStorage.getItem(preferenceKey(account.accountKey) + ":dismissed") === "yes");
      if (permissions.receive === "granted" && !optedOut && consent && account.available) { await prepareChannel(); await PushNotifications.register(); }
      else if (account.enabled) await writeDevice(() => fetch("/api/push/device", { method: "DELETE" }));
    } catch { update({ error: "No se ha podido comprobar el estado de las notificaciones." }); }
  }, [update, writeDevice]);

  useEffect(() => {
    if (!nativePush()) return;
    let disposed = false;
    const handles: PluginListenerHandle[] = [];
    async function listen() {
      const registrations = [
        PushNotifications.addListener("registration", async ({ value }) => {
          clearTimeout(activationTimeout.current);
          const accountKey = current.current.accountKey;
          if (!accountKey || localStorage.getItem(preferenceKey(accountKey)) === "off") return;
          if (Capacitor.getPlatform() === "android" && !current.current.enabled && localStorage.getItem(preferenceKey(accountKey)) !== "on") return;
          try {
            const r = await writeDevice(() => fetch("/api/push/device", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ token: value, accountKey, platform: Capacitor.getPlatform() }) }));
            if (r.ok && current.current.accountKey === accountKey && localStorage.getItem(preferenceKey(accountKey)) !== "off") update({ enabled: true, busy: false, error: "" });
            else update({ busy: false, error: "No se ha podido activar este dispositivo. Inténtalo de nuevo." });
          } catch { update({ busy: false, error: "No hay conexión. Vuelve a intentarlo." }); }
        }),
        PushNotifications.addListener("registrationError", () => { clearTimeout(activationTimeout.current); update({ busy: false, error: "No se ha podido registrar este dispositivo. Inténtalo de nuevo." }); }),
        PushNotifications.addListener("pushNotificationActionPerformed", ({ notification }) => {
          const id = notification.data?.notificationId;
          if (typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id)) window.location.assign(`/api/push/open?id=${encodeURIComponent(id)}`);
        }),
        App.addListener("appStateChange", ({ isActive }) => { if (isActive) void refresh(); }),
      ];
      for (const handle of await Promise.all(registrations)) { if (disposed) await handle.remove(); else handles.push(handle); }
      if (!disposed) { ready.current = true; await refresh(); }
    }
    void listen().catch(() => update({ error: "No se han podido iniciar las notificaciones." }));
    return () => { disposed = true; ready.current = false; clearTimeout(activationTimeout.current); handles.forEach(h => void h.remove()); };
  }, [refresh, update, writeDevice]);
  useEffect(() => { if (ready.current) void refresh(); }, [path, refresh]);

  async function enable() {
    update({ busy: true, error: "" });
    try {
      const result = await PushNotifications.requestPermissions();
      update({ permission: result.receive });
      if (result.receive !== "granted") { update({ busy: false }); return; }
      localStorage.setItem(preferenceKey(current.current.accountKey), "on");
      clearTimeout(activationTimeout.current);
      activationTimeout.current = setTimeout(() => update({ busy: false, error: "Todavía no se ha confirmado el registro. Vuelve a intentarlo." }), 15000);
      await prepareChannel();
      await PushNotifications.register();
    } catch { update({ busy: false, error: "No se ha podido activar. Vuelve a intentarlo." }); }
  }
  async function disable() {
    update({ busy: true, error: "" });
    const accountKey = current.current.accountKey;
    localStorage.setItem(preferenceKey(accountKey), "off");
    try {
      const r = await writeDevice(() => fetch("/api/push/device", { method: "DELETE" }));
      if (!r.ok) throw new Error();
      update({ enabled: false });
      await PushNotifications.removeAllDeliveredNotifications();
    } catch { localStorage.removeItem(preferenceKey(accountKey)); update({ error: "No se ha podido guardar el cambio. Inténtalo de nuevo." }); }
    finally { update({ busy: false }); }
  }
  const showPrompt = state.supported && state.available && ["prompt", "prompt-with-rationale"].includes(state.permission) && !dismissed;
  return <Context.Provider value={{ ...state, enable, disable }}>
    {children}
    {showPrompt && <aside className="fixed bottom-24 left-4 right-4 sm:left-auto sm:w-96 z-[70] rounded-2xl border border-neutral-200 bg-white p-4 text-neutral-900 shadow-xl print:hidden" aria-label="Notificaciones en tu dispositivo">
      <p className="font-semibold">Recibe los avisos de FisioFit</p>
      <p className="mt-1 text-sm">Activa las notificaciones para recibir tus avisos aunque tengas la app cerrada.</p>
      <div className="mt-3 flex gap-3"><button disabled={state.busy} onClick={() => void enable()} className="rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold">{state.busy ? "Activando…" : "Activar notificaciones"}</button><button onClick={() => { sessionStorage.setItem(preferenceKey(state.accountKey) + ":dismissed", "yes"); setDismissed(true); }} className="text-sm">Ahora no</button></div>
      {state.error && <p role="alert" className="mt-2 text-sm">{state.error}</p>}
    </aside>}
  </Context.Provider>;
}

export function NativePushSettings() {
  const state = useContext(Context);
  if (!state.supported) return null;
  return <section className="mb-4 rounded-xl border border-neutral-300/40 p-4">
    <h2 className="font-semibold text-sm">Notificaciones en este dispositivo</h2>
    <p className="my-2 text-sm">{!state.available ? "Estamos preparando las notificaciones. Estarán disponibles próximamente." : state.permission === "denied" ? "Permite las notificaciones de FisioFit desde los ajustes de tu dispositivo." : state.enabled ? "Activadas. Recibirás los avisos que tengas habilitados." : "Recibe tus avisos cuando la app esté cerrada."}</p>
    {state.available && state.permission !== "denied" && <button className="rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold text-neutral-900" disabled={state.busy} onClick={() => void (state.enabled ? state.disable() : state.enable())}>{state.busy ? "Guardando…" : state.enabled ? "Desactivar en este dispositivo" : "Activar notificaciones"}</button>}
    {state.error && <p role="alert" className="mt-2 text-sm">{state.error}</p>}
  </section>;
}
