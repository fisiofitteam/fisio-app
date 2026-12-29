import { seriesLessons } from "./trial-lessons";
import { trialExamples } from "./trial-examples";
import { blankTrial, type Variant } from "./trial-reels";

// Cada entrada tiene su animación y su exposición visual, en el mismo orden que sus cinco escenas.
export const seriesMovements = {
  Dominadas: "kip",
  "Toes to bar": "toes",
  Fondos: "fondos",
  Snatch: "snatch",
  Remo: "remo",
  "Peso muerto": "muerto",
  "Wall balls": "wall",
  "Push press": "press",
  Clean: "clean",
  Sentadilla: "squat",
} as const;
export function movementFor(theme: string) {
  const name = theme.split(" · ")[0].trim();
  return Object.prototype.hasOwnProperty.call(seriesMovements, name)
    ? seriesMovements[name as keyof typeof seriesMovements]
    : undefined;
}
export function launchSeries() {
  const subtitles = [
    "Enlace de kipping",
    "Volver a la barra",
    "Volver a las anillas",
    "Recepción",
    "La vuelta del mango",
  ];
  return trialExamples.flatMap((e, i) =>
    e.hooks.map((hook, k) => {
      const lesson = seriesLessons[movementFor(e.title)!];
      const value: Variant = {
        ...blankTrial(),
        theme: e.title + " · " + subtitles[i],
        angle: (k ? "B" : "A") + " · " + e.angle,
        hook,
        body: lesson.scenes.join(" "),
        scenes: [...lesson.scenes],
        visual: lesson.visual,
        kind: "Comparativa",
        problem: e.hooks[0],
      };
      return {
        value,
        source: "animation" as const,
        reason: "Mismo desarrollo y cierre. Solo cambia el gancho. " + e.angle + ".",
        score: 0,
        caption: [value.hook, value.body, value.cta].join("\n\n"),
      };
    }),
  );
}
