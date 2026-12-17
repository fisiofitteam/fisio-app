export type WodReadiness = "RED" | "AMBER" | "GREEN";

export const WOD_READINESS_OPTIONS: ReadonlyArray<{value:WodReadiness;label:string;description:string}> = [
  {value:"RED",label:"Rojo",description:"Estoy peor que habitualmente. Tengo más dolor, rigidez, fatiga o tengo un contexto desfavorable (más estrés, peor sueño...)"},
  {value:"AMBER",label:"Ámbar",description:"Me mantengo estable. Mi dolor está en rangos normales, no noto excesiva fatiga o rigidez y mi contexto es el de siempre."},
  {value:"GREEN",label:"Verde",description:"Hoy tengo un buen día! Me duele menos y me noto más descansado y menos rígido."},
];
export const isWodReadiness = (value:unknown):value is WodReadiness =>
  value === "RED" || value === "AMBER" || value === "GREEN";
export const usesWodReadiness = (programType:string|null|undefined):boolean =>
  programType === "RECUPERA" || programType === "CONSOLIDA";

export type ReadinessLevelOverrides = {redCategoryLevelId?:string|null;greenCategoryLevelId?:string|null};
/** Neighbouring defined levels, including catalogues with gaps in their order. */
export function resolveReadinessLevel<T extends {id:string;order:number}>(
  baseLevelId:string|null|undefined,
  levels:readonly T[],
  readiness:WodReadiness,
  overrides:ReadinessLevelOverrides = {},
):T|null {
  const ordered=[...levels].sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id));
  const baseIndex=ordered.findIndex(level=>level.id===baseLevelId);
  if(baseIndex<0)return null;
  const override=readiness==="RED"?overrides.redCategoryLevelId:readiness==="GREEN"?overrides.greenCategoryLevelId:null;
  const custom=override?ordered.find(level=>level.id===override):null;
  if(custom)return custom;
  const offset=readiness==="RED"?-1:readiness==="GREEN"?1:0;
  return ordered[Math.max(0,Math.min(ordered.length-1,baseIndex+offset))];
}

export function deloadTarget(reported: WodReadiness): WodReadiness {
  return reported === "GREEN" ? "AMBER" : "RED";
}
export const deloadCopy = "Tras tres semanas de trabajo, toca bajar un poco el ritmo. Cuéntanos cómo te encuentras y verás las cargas ajustadas para esta semana. Algunos movimientos pueden quedarse igual.";
export const deloadFeelings = {
  RED: { title: "Hoy estoy peor", short: "Peor", key: "1" },
  AMBER: { title: "Estoy como siempre", short: "Igual", key: "2" },
  GREEN: { title: "Hoy me siento bien", short: "Mejor", key: "3" },
} as const;

// Only the week and actual loads are included in the athlete's saved text.
export const deloadLogHeader = (week: number) => `Semana de descarga · Semana ${week}\n`;
export const isDeloadLog = (text?: string | null) => /^Semana de descarga · Semana \d+\r?\n/.test(text ?? "");
