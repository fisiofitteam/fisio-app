"use client";
import { useEffect, useState } from "react";
import "@/components/identity/identity.css";
export default function ReturnToApp() {
  const [link, setLink] = useState("");
  useEffect(() => {
    const code = new URLSearchParams(window.location.hash.slice(1)).get("code");
    window.history.replaceState(null, "", window.location.pathname);
    if (code && /^[A-Za-z0-9_-]{43}$/.test(code)) setLink(`com.fisiofitteam.app://identity/callback#code=${code}`);
  }, []);
  return <div className="identity-page"><main><h1>Vuelve a FisioFit</h1><p>Completa el acceso en la app desde la que lo has iniciado.</p>{link ? <a href={link} className="identity-access" style={{ display: "block", textAlign: "center" }}>Volver a la app</a> : <p>Este enlace ha caducado. Vuelve a iniciar el acceso desde la app.</p>}</main></div>;
}
