"use client";

import { useEffect, useState } from "react";
import { requestFounderIntro } from "@/lib/founder-intro-template";

// Cada apertura consulta la plantilla actual, incluso si Pacientes lleva
// abierto desde antes de guardar un cambio en otra pestaña o dispositivo.
export function useFounderIntroTemplate() {
  const [template, setTemplate] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    requestFounderIntro().then(
      text => { if (current) setTemplate(text); },
      () => { if (current) setFailed(true); },
    );
    return () => { current = false; };
  }, [attempt]);

  function retry() {
    setFailed(false);
    setAttempt(n => n + 1);
  }
  return { template, setTemplate, failed, retry };
}
