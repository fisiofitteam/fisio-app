import type { LibraryCategory, LibraryMovement, LibraryRule } from "../../lib/public-wod/catalog";
const movement=(id:string,name:string,aliases=""):LibraryMovement=>({id,displayName:name,canonicalName:id,aliases,isOverhead:false,isKipping:false});
const rule=(id:string,movementId:string,state:string,substitutionText:string|null,loadConstraint:string|null):LibraryRule=>({id,movementId,state,substitutionText,loadConstraint,physioWarning:null});
export const catalog:LibraryCategory[]=[
 {id:"vertical",slug:"empuje_vertical",name:"EMPUJE VERTICAL",movements:[movement("thruster","Thruster"),movement("wallball","Wall ball","wall balls")],levels:[
  {id:"v1",name:"Nivel 1",order:0,rules:[rule("thruster1","thruster","BLOCKED","Press estricto con barra vacía",null)]},
  {id:"v2",name:"Nivel 2",order:1,rules:[rule("thruster2","thruster","CONDITIONAL",null,"Carga ligera de referencia")]},
  {id:"v3",name:"Nivel 3",order:2,rules:[rule("thruster3","thruster","CONDITIONAL",null,"Reduce la carga")]},
  {id:"vfree",name:"SIN RESTRICCIONES",order:3,rules:[]}]},
 {id:"pull",slug:"gimnasticos_traccion",name:"GIMNÁSTICOS TRACCIÓN",movements:[movement("bmu","Bar muscle up","BMU"),movement("pullup","Kipping pull up")],levels:[
  {id:"pull1",name:"Nivel 1",order:0,rules:[rule("bmu1","bmu","BLOCKED","V-ups",null),rule("pu1","pullup","BLOCKED","Jalón con banda",null)]},
  {id:"pull2",name:"Nivel 2",order:2,rules:[rule("bmu2","bmu","BLOCKED","V-ups","Repeticiones de BMU x2"),rule("pu2","pullup","BLOCKED","Ring rows",null)]},
  {id:"pull8",name:"Nivel 8",order:8,rules:[rule("bmu8","bmu","CONDITIONAL","Solo a singles","Reduce las repeticiones a la mitad")]},
  {id:"pullfree",name:"SIN RESTRICCIONES",order:12,rules:[]}]},
 {id:"mono",slug:"monostructural",name:"Monoestructural",movements:[movement("run","Run")],levels:[]},
 {id:"squat",slug:"sentadilla",name:"SENTADILLA",movements:[movement("squat","Air squat")],levels:[{id:"squat1",name:"Nivel 1 - Rodilla",order:0,rules:[rule("sq1","squat","BLOCKED","Restricción de rodilla",null)]}]},
];
