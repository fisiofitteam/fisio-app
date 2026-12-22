export const DEFAULT_FOUNDER_INTRO = `¡Muy buenas, {nombre}! 👋 Soy Ales, fisio y fundador de FisioFit Team.

Quería pasarme por aquí para darte la bienvenida personalmente. ¡Gracias por confiar en nosotros! Si en algún momento necesitas algo de mí, me tienes por este grupo.

¡Vamos a por ello! ⚡`;

export const INTRO_LIMIT = 8000;

export function renderFounderIntro(template: string, fullName: string) {
  const name = fullName.trim().split(/\s+/)[0];
  const text = !name && template === DEFAULT_FOUNDER_INTRO
    ? template.replace(", {nombre}", "") : template;
  return text.replace(/\{\s*nombre\s*\}/gi, () => name);
}

export async function requestFounderIntro(template?: string) {
  const res = await fetch("/api/ceo/onboarding-intro", {
    cache: "no-store",
    ...(template !== undefined ? {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ template }),
    } : {}),
  });
  const result = await res.json();
  if (!res.ok || typeof result?.template !== "string" || !result.template.trim()) {
    throw new Error("Plantilla no disponible");
  }
  return result.template as string;
}
