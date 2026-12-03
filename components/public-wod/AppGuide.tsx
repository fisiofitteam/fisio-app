"use client";
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Smartphone, Download, Copy } from "lucide-react";
export function AppGuide({onCopyAccess,busy}:{onCopyAccess:()=>void;busy:boolean}) {
  const [native,setNative]=useState(false);
  useEffect(()=>setNative(Capacitor.isNativePlatform()),[]);
  if(native) return <p className="pw-muted"><Smartphone size={16} className="pw-inline-icon" />Ya estás en la app. Tu perfil queda guardado aquí.</p>;
  return <section className="pw-card pw-app-guide"><div className="pw-row"><div><div className="pw-eyebrow">Llévalo contigo al box</div><h2>Tu adaptador, también en la app.</h2></div><Smartphone size={32} /></div><p>En iPhone puedes usar FisioFit App. En Android, utiliza esta web mientras llega la app.</p><ol><li>Copia tu enlace personal de acceso.</li><li>Descarga y abre FisioFit App.</li><li>Entra en <strong>Adaptador de WODs</strong> y pega tu enlace. Recuperarás este mismo perfil e historial.</li></ol><div className="pw-actions"><button className="pw-secondary" onClick={onCopyAccess} disabled={busy}><Copy size={17} />Copiar mi acceso</button><a className="pw-button" href="https://apps.apple.com/es/app/fisiofit-app/id6776566025" target="_blank" rel="noreferrer"><Download size={17} />Descargar para iPhone</a></div><p className="pw-muted">Guarda tu enlace en privado. No necesitas una cuenta de paciente ni repetir el cuestionario.</p></section>;
}
