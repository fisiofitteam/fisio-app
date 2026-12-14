import { canUseShoulderVideo, wasShoulderReviewWithdrawn } from "@/lib/shoulder-video-policy";
import { pilotSameOrigin } from "@/lib/shoulder-request-origin";
import { NextRequest,NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { PilotHttpError, requirePilotAccess } from "@/lib/shoulder-pilot-server";
import { canAnalyzeShoulderTest } from "@/lib/shoulder-analysis-types";
import { configuredProvider,VideoError,readLimitedBody,validateFrames,analyzeFrames } from "@/lib/shoulder-video-analysis";
import { analyzeContactProbe, validateContactProbe } from "@/lib/shoulder-contact-analysis";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export const maxDuration=120;
type RouteCtx={params:{sessionId:string}};
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
function failure(e:unknown){
  if(e instanceof PilotHttpError||e instanceof VideoError)return json({error:e.message},e.status);
  return json({error:"Análisis no disponible. La revisión manual sigue disponible."},500);
}
async function checked(a:Awaited<ReturnType<typeof requirePilotAccess>>,v:{videoId:string;testId:string;uploadedAt:string}){
  if(!canAnalyzeShoulderTest(v.testId)||!a.refs.has(v.testId)||v.videoId.length>100)throw new VideoError(404,"Esta entrega no admite análisis automático.");
  const item=await prisma.assessmentVideo.findUnique({where:{id:v.videoId},select:{
    patientId:true,sessionId:true,taskId:true,testId:true,uploadedAt:true,url:true,
  }});
  if(!item||item.patientId!==a.session.assignment.patientId||item.sessionId!==(a.sourceRefs?.get(v.testId)?.sessionId??a.session.id)||
      item.testId!==v.testId||item.taskId!==a.refs.get(v.testId)||!item.url)throw new VideoError(404,"Entrega no disponible.");
  if(!item.uploadedAt||item.uploadedAt.toISOString()!==v.uploadedAt)throw new VideoError(409,"El vídeo ha cambiado. Recarga la revisión.");
  // Access and immutable patient/session/task/test/version bindings above also cover
  // recordings submitted through the original assessment uploader before rollout.
  if(!canUseShoulderVideo(a.row,v.videoId,item.url,{allowAssignedLegacy:true}))throw new VideoError(409,"Este vídeo se conserva para revisión manual.");
  if(!configuredProvider())throw new VideoError(503,"Proveedor IA no configurado. La revisión manual sigue disponible.");
}
export async function GET(req:NextRequest,{params}:RouteCtx){
  try{const a=await requirePilotAccess(params.sessionId,true);
    const q=req.nextUrl.searchParams;await checked(a,{videoId:q.get("videoId")||"",testId:q.get("testId")||"",uploadedAt:q.get("uploadedAt")||""});
    return json({available:true,provider:process.env.OPENAI_API_KEY?"astra":"legacy"});}catch(e){return failure(e);}
}
// Stop duplicate work on a single worker. Output is transient; no image or result logging/storage.
const inFlight=new Set<string>();
export async function POST(req:NextRequest,{params}:RouteCtx){
  let activeKey:string|undefined;
  try{
    const a=await requirePilotAccess(params.sessionId,true);
    if(wasShoulderReviewWithdrawn(a.row))throw new VideoError(409,"Esta valoración se conserva para revisión manual.");
    if(!pilotSameOrigin(req))throw new VideoError(403,"Origen no permitido.");
    const raw=await readLimitedBody(req);
    const probeInput=raw&&typeof raw==="object"&&"mode" in raw&&raw.mode==="contact-probe"?validateContactProbe(raw):undefined;
    const astra=raw&&typeof raw==="object"&&"mode" in raw&&raw.mode==="astra";
    if(!probeInput && Boolean(astra)!==Boolean(process.env.OPENAI_API_KEY))throw new VideoError(409,"El análisis ha cambiado. Recarga la página.");
    const clip=astra?(await import("@/lib/shoulder-astra")).validateClip(raw):undefined;
    const frameInput=probeInput||clip?undefined:validateFrames(raw);
    const input=probeInput??clip??frameInput!;
    // Recheck the assigned source revision and its review policy immediately before and after inference.
    const fresh=await requirePilotAccess(params.sessionId,true);
    await checked(fresh,input);
    const key=fresh.session.id+"/"+input.videoId;
    if(inFlight.has(key))throw new VideoError(409,"Este vídeo ya se está analizando.");
    inFlight.add(key);activeKey=key;
    // Contact probes are isolated observations, never clinical draft fields.
    // Both paths share patient/source/revision/origin/concurrency checks.
    const result=probeInput?{probe:await analyzeContactProbe(probeInput)}
      :clip?await (await import("@/lib/shoulder-astra")).reviewClip(clip,fresh.config,JSON.stringify([fresh.actor.kind==="professional"?fresh.actor.pro.id:null,params.sessionId]),req.signal)
      :{draft:await analyzeFrames(frameInput!,fresh.config)};
    const after=await requirePilotAccess(params.sessionId,true);
    await checked(after,input);
    return json(result);
  }catch(e){return failure(e);}finally{if(activeKey)inFlight.delete(activeKey);}
}
