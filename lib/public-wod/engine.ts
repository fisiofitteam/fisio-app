import { PUBLIC_WOD_VERSION, type AdaptInput, type Group, type ResultLine, type SelfTest, type ShoulderProfile, type WodResult } from "./contracts";
import { SHOULDER_CATEGORIES, calibrationOption, type ShoulderCategory } from "./calibration";
import { identifyLibraryMovements, type LibraryCategory } from "./catalog";
import { learnMovement, type LearningRecord } from "./learning";

export function clinicalGate(profile: ShoulderProfile, safetyToday: string): Pick<WodResult, "gate" | "message"> {
  if (profile.safetyFlags.includes("chest")) return { gate:"emergency", message:"Con presión en el pecho, falta de aire o sudor frío, deja el entrenamiento y llama al 112. No esperes una respuesta por WhatsApp." };
  if (profile.safetyFlags.length || safetyToday === "new") return { gate:"urgent", message:"Las señales que has indicado necesitan valoración sanitaria antes de entrenar. Con presión en el pecho o dificultad para respirar, llama al 112." };
  // Ordinary advice does not prohibit training. Only an explicit current pause does.
  const legacyPause = !profile.restrictionScope && /(?:no (?:puedo |debo )?entrenar|no (?:hagas|hacer) ejercicio|reposo (?:absoluto|total)|prohibido entrenar)/i.test(profile.restrictionNotes);
  if (profile.restrictions !== "none" && (profile.restrictionScope === "pause" || legacyPause)) return {gate:"review",message:"Has indicado que tu profesional te ha pedido parar el entrenamiento. Respeta esa pausa. Puedes conservar tu historial y actualizar esta respuesta cuando cambien las indicaciones."};
  return {gate:"none",message: profile.restrictions !== "none" ? "Usa estas propuestas dentro de las indicaciones que te haya dado tu profesional." : "Adaptaciones de la biblioteca de FisioFit según las variantes que has indicado que toleras. Revisa la respuesta durante y después del entrenamiento."};
}
function groupsFor(category: LibraryCategory, overhead: boolean): Group[] {
  const known = SHOULDER_CATEGORIES.find(c=>c.slug===category.slug);
  if (known) return known.slug === "gimnasticos_traccion" ? ["pull"] : known.slug === "gimnasticos_de_empuje" ? ["support","push"] : [known.group];
  return overhead ? ["overhead"] : category.slug === "carry" ? ["pull","support"] : [];
}
export function adaptPublicWod(profile: ShoulderProfile, selfTest: SelfTest | null, input: AdaptInput, history: LearningRecord[] = [], catalog: LibraryCategory[] = []): WodResult {
  const gate = clinicalGate(profile,input.safetyToday);
  const dailyAdvice = input.readiness === "RED" ? "Hoy bajamos un escalón de adaptación en los movimientos de hombro. Ajusta también el ritmo y evita acumular fatiga." : input.readiness === "GREEN" ? "Un buen día no obliga a subir cargas: conserva el punto que ya toleras. Tus registros nos ayudan a ajustar las próximas sesiones." : "Sigue la variante, carga y volumen de cada tarjeta. Después registra cómo ha respondido tu hombro.";
  if (gate.gate !== "none") return {version:PUBLIC_WOD_VERSION,...gate,dailyAdvice:"Consulta tus registros desde Mi historial.",lines:[]};
  const lines = input.rawText.split(/\n/).map(s=>s.trim()).filter(Boolean).map((original,index):ResultLine=>{
    const key=`line-${index}`;
    const detected=identifyLibraryMovements(original,catalog);
    if (!detected.length) {
      if (/^(?:(?:\d+\s*)?(?:rounds?|rondas?|rft|amrap|emom|for time|time cap|cap|rest|descanso|every|cada|intervalos?|tabata|buy[ -]?in|cash[ -]?out)\b[\d\s:.'’"x\-minutoseg/]*(?:for time)?|[\d\s:.'’"x\-/]+)$/i.test(original)) return {key,original,status:"context",instruction:original,reason:"Formato original."};
      return {key,original,status:"review",instruction:"No encontramos este movimiento en la biblioteca. Revisa su nombre o consúltanos.",reason:"No sustituimos un ejercicio desconocido por una actividad genérica."};
    }
    if(detected.length>1 || /\[\?\]|\?/.test(original)) return {key,original,status:"review",instruction:"Separa los ejercicios de este bloque en líneas distintas y vuelve a adaptar.",reason:"Conservamos todos los movimientos para que puedas revisarlos."};
    const {category,movement}=detected[0];
    const identity={movementId:movement.id,movementName:movement.displayName,categoryName:category.name};
    const groups=groupsFor(category,movement.isOverhead);
    if(profile.restrictions!=="none" && profile.restrictionScope==="movements" && groups.some(g=>profile.restrictedGroups?.includes(g))) return {key,original,...identity,status:"review",instruction:"Este gesto pertenece a un grupo que tu profesional te ha indicado evitar.",reason:"Aplicamos las adaptaciones al resto del WOD. Para este bloque, respeta la indicación concreta o consulta una alternativa con tu profesional."};
    const calibrated=SHOULDER_CATEGORIES.find(c=>c.slug===category.slug);
    if(!calibrated) return {key,original,...identity,proposedMovementId:movement.id,status:"keep",instruction:"Mantén tu variante habitual si la toleras, con la carga y volumen que ya utilizas.",reason:"Esta herramienta adapta hombro; no aplica niveles de rodilla o espalda a tus ejercicios de piernas."};
    const answer=profile.calibration?.[category.slug as ShoulderCategory];
    if(answer==="none" || answer==="unknown") return {key,original,...identity,status:"review",instruction:answer==="none" ? "Todavía no has identificado una variante tolerable de este grupo." : "Indica en Mi perfil qué variante de este grupo ya has realizado y toleras.",reason:"No necesitas probarla ahora. El resto del WOD sigue disponible y puedes consultarnos este bloque."};
    const levels=[...category.levels].sort((a,b)=>a.order-b.order);
    if(!levels.length) return {key,original,...identity,status:"review",instruction:"Este grupo todavía no tiene pautas disponibles.",reason:"No inventamos una adaptación fuera de la biblioteca."};
    const option=calibrationOption(category.slug,answer);
    // Match the explicit level number in its description, not database order (which can have gaps).
    const levelIndex=option ? levels.findIndex(l=>new RegExp(`^nivel\\s*${option.level}(?:\\D|$)`,"i").test(l.name.trim())) : answer==="comfortable" ? levels.findIndex(l=>/sin restricciones/i.test(l.name)) : 0;
    if(levelIndex<0) return {key,original,...identity,status:"review",instruction:"La pauta de esta variante ha cambiado. Consulta este bloque con el equipo.",reason:"El nivel esperado ya no está disponible en la biblioteca."};
    const learned=learnMovement(`library:${movement.id}`,levelIndex,history);
    const testPain=(category.slug==="patron_oh" && (selfTest?.wallSlide==="pain" || selfTest?.overheadSquat==="pain")) || (category.slug==="gimnasticos_de_empuje" && selfTest?.inclineHold==="pain");
    const lowerToday=input.readiness==="RED" || input.painBefore>=5 || testPain;
    const targetIndex=Math.max(0,learned.level-(lowerToday?1:0));
    const level=levels[targetIndex];
    const rule=level.rules.find(r=>r.movementId===movement.id);
    const base={key,original,...identity,level:targetIndex,libraryLevelId:level.id,proposedMovementId:`library:${movement.id}`};
    const reason=[`Biblioteca FisioFit · ${category.name} · ${/^nivel\s*\d+/i.exec(level.name)?.[0] || level.name}.`,learned.reason,lowerToday?"Reducimos un escalón por tus sensaciones de hoy.":"",!answer?"Completa las variantes de Mi perfil para afinar tu punto de partida.":""].filter(Boolean).join(" ");
    if(!rule) return {...base,status:"keep",instruction:"Mantén la variante que ya toleras. No aumentes la carga o el volumen por el hecho de que aparezca en el WOD.",reason};
    if(rule.state==="BLOCKED" && !rule.substitutionText) return {...base,proposedMovementId:undefined,libraryRuleId:rule.id,status:"review",instruction:"Esta pauta limita el gesto y no contiene una sustitución. Consulta este bloque con el equipo.",dose:rule.loadConstraint||undefined,warning:rule.physioWarning||undefined,reason};
    const materialText = [rule.substitutionText,rule.loadConstraint,rule.physioWarning].filter(Boolean).join(" ").toLowerCase();
    const materialChecks = [
      {id:"box",name:"cajón o banco",test:/caj[oó]n|banco/},
      {id:"band",name:"banda elástica",test:/banda|goma/},
      {id:"rings",name:"anillas",test:/anillas|ring rows|ring push/},
      {id:"dumbbell",name:"mancuernas",test:/mancuerna|dumbbell|dumbell|\bdb\b/},
      {id:"kettlebell",name:"kettlebell",test:/ket+lebell|kettlebell|\bkb\b/},
      {id:"abmat",name:"abmat",test:/abmat/},
    ] as const;
    const missingMaterial=materialChecks.filter(item=>item.test.test(materialText) && !profile.equipment.includes(item.id) && !(item.id==="abmat" && /sin (?:un )?abmat/.test(materialText)));
    const materialNote=missingMaterial.length ? `La pauta menciona ${missingMaterial.map(item=>item.name).join(", ")}, que no has marcado en tu material. Si eliges esa variante, necesitas ese material; puedes actualizarlo en Mi perfil.` : "";
    return {...base,libraryRuleId:rule.id,status:rule.state==="BLOCKED"?"replace":rule.state==="CONDITIONAL"||rule.loadConstraint||rule.substitutionText?"adjust":"keep",instruction:rule.substitutionText || (rule.loadConstraint ? "Mantén el ejercicio con este ajuste de carga o volumen." : "Mantén la variante que ya toleras."),substitution:rule.substitutionText||undefined,dose:rule.loadConstraint||undefined,warning:[rule.physioWarning,materialNote].filter(Boolean).join(" ")||undefined,reason};
  });
  return {version:PUBLIC_WOD_VERSION,...gate,dailyAdvice,lines};
}
