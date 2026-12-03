// Starting points taken from the descriptions in FisioFit's category levels.
// These are training options reported by the athlete, not a clinical classification.
export const SHOULDER_CATEGORIES = [
  { slug: "patron_oh", name: "Overhead: snatch y sentadilla", examples: "Snatch, overhead squat y zancadas con peso arriba", group: "overhead", options: [
    { id: "light", level: 1, label: "Solo trabajo muy ligero", detail: "Barra vacía o mancuernas bastante más ligeras; evito el snatch con barra." },
    { id: "technique", level: 3, label: "Trabajo técnico con poca carga", detail: "Power snatch alrededor del 30% y overhead squat ligero." },
    { id: "medium", level: 5, label: "Cargas medias controladas", detail: "Power snatch alrededor del 50%; squat snatch todavía ligero." },
    { id: "high", level: 7, label: "Cargas altas, sin llegar a mi máximo", detail: "Power snatch alrededor del 70%; squat snatch alrededor del 50%." },
    { id: "near", level: 9, label: "Casi mis cargas habituales", detail: "Power snatch cerca del 90%; sigo limitando el squat snatch." },
  ] },
  { slug: "empuje_vertical", name: "Empujes por encima de la cabeza", examples: "Press, push press, jerk, thruster y wall ball", group: "overhead", options: [
    { id: "light", level: 1, label: "Press estricto muy ligero", detail: "Barra vacía o mancuernas muy ligeras; evito jerk y gestos rápidos." },
    { id: "pushpress", level: 3, label: "Press y push press ligeros", detail: "Tolero el impulso de piernas, pero todavía evito el jerk." },
    { id: "jerk", level: 4, label: "Jerk con muy poca carga", detail: "Puedo recibir la barra arriba si la carga es muy baja." },
    { id: "medium", level: 6, label: "Todos esos gestos con carga media", detail: "Entreno alrededor del 60% de mis cargas de referencia." },
    { id: "near", level: 8, label: "Casi mis cargas habituales", detail: "Tolero alrededor del 80%, pero evito máximos y fatiga alta." },
  ] },
  { slug: "empuje_horizontal", name: "Flexiones, fondos y press de pecho", examples: "Push-ups, ring dips, burpees, bench y floor press", group: "push", options: [
    { id: "short", level: 1, label: "Solo recorrido corto", detail: "Me molesta que el codo pase por detrás del cuerpo." },
    { id: "floor", level: 2, label: "Floor press o flexión con abmat", detail: "Tolero apoyos si limito cuánto bajo." },
    { id: "partial", level: 3, label: "Más repeticiones, recorrido limitado", detail: "Sigo limitando la bajada aproximadamente a 90°." },
    { id: "full", level: 4, label: "Recorrido completo en algunos gestos", detail: "Puedo bajar más, pero necesito pocas repeticiones." },
    { id: "medium", level: 6, label: "Todos los gestos con volumen moderado", detail: "El recorrido no me limita; controlo las series y la fatiga." },
    { id: "near", level: 8, label: "Casi mi entrenamiento habitual", detail: "Solo necesito pequeños ajustes de carga o volumen." },
  ] },
  { slug: "gimnasticos_de_empuje", name: "Pino y gimnásticos de empuje", examples: "HSPU, pike push-ups, handstand walk y wall walks", group: "support", options: [
    { id: "abmat", level: 1, label: "Flexiones con recorrido reducido", detail: "Con abmat en el pecho; todavía no tolero invertidos." },
    { id: "pushups", level: 2, label: "Flexiones sin abmat", detail: "Tolero la flexión completa, pero todavía no hago pike push-ups." },
    { id: "pike", level: 3, label: "Pike push-ups con cajón bajo", detail: "Ya los hago con los pies en un cajón de unos 50 cm." },
    { id: "highpike", level: 5, label: "Pike push-ups con cajón alto", detail: "Tolero el apoyo más vertical; todavía adapto los HSPU." },
    { id: "hspu", level: 6, label: "HSPU con dos abmats", detail: "Tolero el pino y las flexiones invertidas con recorrido reducido." },
    { id: "near", level: 8, label: "HSPU y pequeños tramos de HSW", detail: "Ya los entreno, controlando recorrido, series y distancia." },
  ] },
  { slug: "gimnasticos_traccion", name: "Dominadas y gimnásticos de tracción", examples: "Pull-ups, toes to bar, muscle-ups y cuerda", group: "pull", options: [
    { id: "band", level: 1, label: "Jalón con banda y ring rows suaves", detail: "Todavía evito colgarme y los balanceos." },
    { id: "rows", level: 2, label: "Ring rows controlados", detail: "Tolero remo en anillas, pero todavía adapto las dominadas." },
    { id: "rack", level: 3, label: "Rack pull-ups con pies apoyados", detail: "Tolero tirar desde una barra baja, sin suspensión completa." },
    { id: "strict", level: 4, label: "Dominadas estrictas con banda", detail: "Con una banda de bastante ayuda; todavía evito kipping." },
    { id: "knees", level: 5, label: "Dominadas y rodillas al pecho", detail: "Tolero colgarme y elevar rodillas; el kipping aún está limitado." },
    { id: "kipping", level: 7, label: "Kipping asistido y toes to bar cortos", detail: "Los hago con ayuda o en series cortas, sin mucha fatiga." },
    { id: "bmu", level: 8, label: "Bar muscle-ups de uno en uno", detail: "Ya tolero BMU a singles y gimnásticos en series cortas." },
    { id: "near", level: 10, label: "Gimnásticos avanzados con menos volumen", detail: "Tolero BMU/RMU, pero sigo reduciendo las repeticiones." },
  ] },
] as const;
export type ShoulderCategory = typeof SHOULDER_CATEGORIES[number]["slug"];
export type Calibration = Partial<Record<ShoulderCategory, string>>;
export function calibrationOption(slug: string, value?: string) {
  return SHOULDER_CATEGORIES.find(c => c.slug === slug)?.options.find(o => o.id === value);
}
