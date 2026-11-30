export const CEO_IA_ROOT = "/fisio/ceo-ia";
export const ceoIaSections = [
  { href: CEO_IA_ROOT, label: "Revisiones", founderOnly: false, primary: true },
  { href: CEO_IA_ROOT + "/agentes", label: "Equipo IA", founderOnly: true, primary: false },
  { href: CEO_IA_ROOT + "/encargos", label: "Encargos y consejo", founderOnly: true, primary: false },
  { href: CEO_IA_ROOT + "/decisiones", label: "Decisiones", founderOnly: true, primary: true },
  { href: CEO_IA_ROOT + "/memoria", label: "Memoria", founderOnly: true, primary: false },
  { href: CEO_IA_ROOT + "/experimentos", label: "Experimentos", founderOnly: true, primary: false },
  { href: CEO_IA_ROOT + "/finanzas", label: "Finanzas", founderOnly: true, primary: false },
  { href: CEO_IA_ROOT + "/actividad", label: "Actividad y costes", founderOnly: true, primary: false },
  { href: CEO_IA_ROOT + "/informes", label: "Archivo y departamentos", founderOnly: false, primary: false },
  { href: CEO_IA_ROOT + "/comunicaciones", label: "Hablar con el CEO", founderOnly: true, primary: true },
  { href: CEO_IA_ROOT + "/objetivos", label: "Objetivos", founderOnly: true, primary: true },
  { href: CEO_IA_ROOT + "/semanal", label: "Archivo semanal anterior", founderOnly: true, primary: false },
] as const;
export function ceoIaLegacyDestination(search: string, hash: string) {
  const report = new URLSearchParams(search).get("report");
  const query = report && /^grok-ceo-\d{4}-\d{2}-\d{2}$/.test(report)
    ? "?report=" + encodeURIComponent(report) : "";
  return CEO_IA_ROOT + (hash === "#buzon-ceo" ? "/comunicaciones" : "/informes") + query;
}
