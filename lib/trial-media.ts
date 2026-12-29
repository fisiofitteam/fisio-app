// Solo el tema decide el movimiento. Las comparativas ambiguas y las
// variantes sin una toma identificada se resuelven con animación.
const catalog: [RegExp, string][] = [
  [/\b(?:snatches|snatch|arrancadas?)\b/, "snatch.mov"],
  [/\b(?:dominadas?|pull[ -]?ups?)\b/, "dominadas.mov"],
  [/\bthrusters?\b/, "thruster.mov"],
  [/\bpress(?:es)?\b/, "press.mov"],
  [/\b(?:flexion(?:es)?|push[ -]?ups?)\b/, "flexiones.mov"],
  [/\b(?:sentadillas?|squats?)\b/, "sentadilla.mov"],
  [/\b(?:muscle[ -]?ups?|bmu|rmu)\b/, "muscle-up.mov"],
  [/\b(?:cleans?|cargadas?)\b/, "clean.mov"],
];
export function availableClip(theme: string) {
  const topic = theme
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  if (/\b(?:peso muerto|deadlifts?|handstand|hspu|jerks?|bench|banca)\b/.test(topic)) return;
  const matches = catalog.filter(([pattern]) => pattern.test(topic));
  if (matches.length === 1) return matches[0][1];
}
