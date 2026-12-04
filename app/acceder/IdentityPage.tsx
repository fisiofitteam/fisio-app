"use client";
import { useState } from "react";
import { IdentityAccess, identityApi, type IdentityContact } from "@/components/identity/IdentityAccess";
export function IdentityPage({ returnTo, linkWod, error }: { returnTo: string; linkWod: boolean; error?: string }) {
  const [account, setAccount] = useState<IdentityContact | null>(null), [name, setName] = useState(""), [phone, setPhone] = useState("");
  const [marketing, setMarketing] = useState(false), [busy, setBusy] = useState(false), [message, setMessage] = useState("");
  const errors: Record<string, string> = { cancelled: "Has cancelado el acceso. Puedes elegir otra opción.", link_required: "Ya tienes una cuenta con ese correo. Entra por email y vincula después Google o Apple.", already_linked: "Esa cuenta ya tiene otro acceso vinculado. Contacta con FisioFit si necesitas unirlos.", verify_email: "Para verificar este correo, utiliza Continuar con email.", identity_error: "No se ha podido completar el acceso. Vuelve a intentarlo." };
  function remember(value: IdentityContact) { setAccount(value); setName(value.name); setPhone(value.phone); setMarketing(value.marketingConsent); }
  return <div className="identity-page"><main><a className="identity-back" href={returnTo}>← Volver a FisioFit</a><h1>Tu cuenta FisioFit</h1><p>Un mismo acceso para tus herramientas y tus reservas.</p>
    {error && <p role="alert">{errors[error] || errors.identity_error}</p>}
    <IdentityAccess returnTo={returnTo} linkWod={linkWod} redirectOnLogin onSuccess={remember} />
    {account && <section className="identity-access"><a href={returnTo}>Continuar →</a><details><summary>Editar mis datos de contacto</summary><form onSubmit={async e => { e.preventDefault(); setBusy(true); setMessage(""); try { const data = await identityApi("session", "PATCH", { name, phone, marketingConsent: marketing }); remember(data.account); setMessage("Datos guardados."); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }}>
      <label>Nombre y apellidos<input autoComplete="name" minLength={2} maxLength={100} required value={name} onChange={e => setName(e.target.value)} /></label>
      <label>Tu WhatsApp<input type="tel" autoComplete="tel" placeholder="+34 600 111 222" required value={phone} onChange={e => setPhone(e.target.value)} /></label>
      <p className="identity-note">Lo guardamos para que no tengas que escribirlo en cada reserva. Comprueba que el número es correcto.</p>
      <label className="identity-check"><input type="checkbox" checked={marketing} onChange={e => setMarketing(e.target.checked)} />Quiero que FisioFit me escriba por WhatsApp con seguimiento y propuestas sobre sus servicios. Opcional; puedo retirarlo cuando quiera.</label>
      <button disabled={busy} className="identity-primary">Guardar datos</button>
    </form></details><details><summary>Eliminar mi cuenta de acceso</summary><p className="identity-note">Elimina el acceso por Google, Apple y correo. Si tienes un historial en el adaptador, bórralo allí primero. Las reservas existentes se conservan; puedes solicitar su eliminación en <a href="/eliminar-cuenta">Eliminar cuenta</a>.</p><button disabled={busy} type="button" onClick={async () => { if (!window.confirm("¿Eliminar definitivamente tu cuenta de acceso?")) return; setBusy(true); try { await identityApi("session", "DELETE", { confirm: "ELIMINAR" }); window.location.assign(returnTo); } catch (e) { setMessage((e as Error).message); } finally { setBusy(false); } }}>Eliminar mi cuenta de acceso</button></details>{message && <p role="status">{message}</p>}</section>}
  </main></div>;
}
