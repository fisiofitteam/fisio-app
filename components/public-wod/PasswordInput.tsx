"use client";
import { useState } from "react";
export function PasswordInput({label="Contraseña",value,onChange,creating=false}:{label?:string;value:string;onChange:(value:string)=>void;creating?:boolean}) {
  const [visible,setVisible]=useState(false);
  return <label>{label}<div className="pw-password"><input type={visible?"text":"password"} autoComplete={creating?"new-password":"current-password"} required minLength={creating?12:1} maxLength={128} value={value} onChange={e=>onChange(e.target.value)} /><button type="button" className="pw-secondary" aria-label={`${visible?"Ocultar":"Mostrar"} ${label.toLowerCase()}`} aria-pressed={visible} onClick={()=>setVisible(!visible)}>{visible?"Ocultar":"Ver"}</button></div>{creating&&<span className="pw-muted">Al menos 12 caracteres. Puedes usar una frase fácil de recordar.</span>}</label>;
}
