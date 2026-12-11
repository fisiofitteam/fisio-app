"use client";
import { useState } from "react";
import { PasswordInput } from "./PasswordInput";
export function AccountSetup({email:initial,busy,onSave}:{email:string|null;busy:boolean;onSave:(email:string,password:string)=>void}) {
 const [email,setEmail]=useState(initial||""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState("");
 return <section className="pw-card pw-account-setup"><h2>Entra más fácil la próxima vez.</h2><p>Crea tu contraseña una sola vez. Mantendrás tu acceso, tus respuestas y todos tus WODs.</p><form onSubmit={e=>{e.preventDefault();if(password===confirm)onSave(email,password);}}><label>Tu email<input type="email" autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} /></label><PasswordInput value={password} onChange={setPassword} creating /><label>Repite la contraseña<input type="password" autoComplete="new-password" required maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)} /></label>{confirm&&confirm!==password&&<p className="pw-muted">Las contraseñas deben coincidir.</p>}<button disabled={busy||password.trim().length<12||confirm!==password}>{busy?"Guardando…":"Guardar mi contraseña"}</button></form></section>;
}
