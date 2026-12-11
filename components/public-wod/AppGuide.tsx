"use client";
import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Download, Smartphone } from "lucide-react";
export function AppGuide() {
  const [native,setNative]=useState(false);
  useEffect(()=>setNative(Capacitor.isNativePlatform()),[]);
  if(native) return null;
  return <section className="pw-install" aria-label="Usar el adaptador en el móvil"><div className="pw-row"><div><strong><Smartphone size={18} className="pw-inline-icon" />Llévalo contigo al box</strong><p>Entra con el mismo email y contraseña.</p></div><a className="pw-button" href="https://apps.apple.com/es/app/fisiofit-app/id6776566025" target="_blank" rel="noreferrer"><Download size={18} />Descargar app para iPhone</a></div><div className="pw-install-help"><details><summary>iPhone: cómo entrar en la app</summary><ol><li>Descarga y abre FisioFit App.</li><li>Pulsa <strong>Adaptador de WODs</strong>.</li><li>Inicia sesión con el email y contraseña que has creado aquí.</li></ol></details><details><summary>Android: añadir a la pantalla de inicio</summary><ol><li>Abre esta web en <strong>Chrome</strong>. Si vienes de Instagram o WhatsApp, ábrela en el navegador.</li><li>Toca el menú de <strong>tres puntos ⋮</strong>.</li><li>Elige <strong>Instalar y crear acceso directo → Crear acceso directo</strong>. Según tu versión, puede aparecer «Añadir a pantalla de inicio» o «Instalar aplicación».</li><li>Pulsa <strong>Añadir</strong>. Tendrás el adaptador junto a tus otras apps.</li></ol><p>Desde ese icono entrarás con tu mismo email y contraseña.</p></details></div></section>;
}
