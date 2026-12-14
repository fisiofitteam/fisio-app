import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { canAnalyzeShoulderTest, MAX_CLIP_SECONDS } from "./shoulder-analysis-types";
import type { PilotConfig } from "./shoulder-pilot";
import { buildVideoInstruction, buildVideoOutputSchema, matchesVideoOutputSchema, parseAIDraft, VideoError, videoContext } from "./shoulder-video-analysis";
import type { FramePlan } from "./shoulder-astra-client";

// The decoder exposes a virtual 24 Hz timeline, independent of camera metadata.
const SOURCE_FPS = 24;
const MODEL = "gpt-6.3-astra";
const unavailable = () => new VideoError(502, "Astra no ha completado el análisis. Puedes revisar el vídeo manualmente.");
const invalid = () => new VideoError(400, "Sesión de vídeo no válida o caducada. Vuelve a abrir la valoración.");
type Item = Record<string, any>;
type Clip = {videoId:string; testId:string; uploadedAt:string; duration:number; width:number; height:number; token?:string; images:string[]};
type State = {expires:number; turns:Item[][]; hashes:string[]};

export function validateClip(raw:unknown):Clip {
  const b=raw as Clip;
  if (!b || typeof b.videoId!=="string" || typeof b.uploadedAt!=="string" || !canAnalyzeShoulderTest(b.testId)
    || !Number.isFinite(b.duration) || b.duration<.5 || b.duration>MAX_CLIP_SECONDS+.01
    || ![b.width,b.height].every(n=>Number.isSafeInteger(n)&&n>0&&n<=8192)
    || !Array.isArray(b.images) || b.images.length>100
    || (b.token!==undefined && typeof b.token!=="string")) throw invalid();
  for(const image of b.images) {
    if(typeof image!=="string" || image.length>450000 || image.length%4!==0 || !/^\/9j\/[A-Za-z0-9+/]+={0,2}$/.test(image)
      || Buffer.from(image,"base64").subarray(-2).toString("hex")!=="ffd9") throw invalid();
  }
  return b;
}

async function respond(input:Item[],instructions:string,schema:Item,video:boolean,effort="medium",signal?:AbortSignal) {
  const key=process.env.OPENAI_API_KEY;
  if(!key)throw new VideoError(503,"Falta configurar OpenAI.");
  const timeout=AbortSignal.timeout(85000);
  const response=await fetch("https://api.openai.com/v1/responses",{
    method:"POST",cache:"no-store",signal:signal?AbortSignal.any([timeout,signal]):timeout,
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},
    body:JSON.stringify({model:MODEL,store:false,instructions,input,reasoning:{effort},max_output_tokens:video?6500:4000,
      text:{format:{type:"json_schema",name:"shoulder_review",strict:true,schema}},
      ...(video?{include:["reasoning.encrypted_content"],tools:[{type:"video_read",execution:"client"}]}:{})})
  }).catch(()=>{throw unavailable()});
  if(!response.ok){
    if(process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes("[astra-check-131]") && process.env.ASTRA_SYNTHETIC_PROBE==="true"){
      const error=(await response.json().catch(()=>null))?.error;
      console.warn("ASTRA_HTTP",response.status,String(error?.code).slice(0,40),String(error?.param).slice(0,70),String(error?.message).slice(0,300),input[input.length-1]?.type);
    }
    throw new VideoError(502,response.status===429?"OpenAI ha alcanzado su límite de uso. Revisa la cuota antes de repetir.":response.status===401||response.status===403||response.status===404?"Comprueba la clave de OpenAI y el acceso a GPT-6.3 Astra.":unavailable().message);
  }
  const r=await response.json().catch(()=>null);
  if(r?.status!=="completed" || !Array.isArray(r.output) || typeof r.model!=="string" || !r.model.startsWith(MODEL))throw unavailable();
  return {model:r.model as string,output:r.output as Item[]};
}
function extract(output:Item[]){
  const messages=output.filter(x=>x.type==="message");
  if(messages.length!==1 || messages[0].status!=="completed" || messages[0].content?.length!==1
    || messages[0].content[0].type!=="output_text")throw unavailable();
  try{return JSON.parse(messages[0].content[0].text)}catch{throw unavailable()}
}
export async function inspectContact(jpeg:string,prompt:string,context:string,schema:Item,effort:string){
  const r=await respond([{role:"user",content:[{type:"input_text",text:prompt},
    {type:"input_image",detail:"high",image_url:"data:image/jpeg;base64,"+jpeg}]}],context,schema,false,effort);
  return {data:extract(r.output),model:r.model};
}

// Only encrypted model outputs cross the browser between turns. Bind them to this
// professional, source revision and clip geometry. JPEGs travel separately.
function continuation(b:Clip,scope:string){
  const key=createHash("sha256").update("shoulder-video-v1:"+process.env.OPENAI_API_KEY).digest();
  const aad=Buffer.from(JSON.stringify([scope,b.videoId,b.testId,b.uploadedAt,b.duration,b.width,b.height]));
  function seal(state:State){
    const iv=randomBytes(12), cipher=createCipheriv("aes-256-gcm",key,iv);
    cipher.setAAD(aad);
    const data=Buffer.concat([cipher.update(JSON.stringify(state)),cipher.final()]);
    return Buffer.concat([iv,cipher.getAuthTag(),data]).toString("base64url");
  }
  function open():State{
    if(b.token===undefined)return {expires:Date.now()+600000,turns:[],hashes:[]};
    try{
      const data=Buffer.from(b.token,"base64url");
      const cipher=createDecipheriv("aes-256-gcm",key,data.subarray(0,12));
      cipher.setAAD(aad);cipher.setAuthTag(data.subarray(12,28));
      const state=JSON.parse(Buffer.concat([cipher.update(data.subarray(28)),cipher.final()]).toString());
      if(state.expires<Date.now())throw invalid();
      return state;
    }catch{throw invalid()}
  }
  return {seal,open};
}

function reads(output:Item[],b:Clip,offset:number){
  const plans:FramePlan[]=[];
  const outputs:Item[]=[];
  for(const c of output){
    if(c.type!=="video_read_call" && c.type!=="video_metadata_call")continue;
    if(c.video_id!=="test" || c.execution!=="client" || !c.call_id)throw unavailable();
    const common={call_id:c.call_id,execution:"client"};
    if(c.type==="video_metadata_call"){
      outputs.push({...common,type:"video_metadata_call_output",output:{duration_seconds:b.duration,width:b.width,height:b.height,source_fps:SOURCE_FPS,has_audio:false}});
      continue;
    }
    const {start_seconds:start,end_seconds:end}=c;
    const {fps,size,crop}=c.frames??{};
    const {width,height}=size??{};
    const area=crop??{x:0,y:0,width:b.width,height:b.height};
    const count=Math.ceil((end-start)*fps-1e-8);
    const item={...common,type:"video_read_call_output",status:"completed"};
    if(![start,end,fps].every(Number.isFinite)||start<0||end>b.duration+.001||end<=start||fps<=0||fps>SOURCE_FPS||
       ![width,height,area.x,area.y,area.width,area.height].every(Number.isSafeInteger)||
       width<1||height<1||width*height>1100000||Math.max(width,height)>1600||
       area.x<0||area.y<0||area.width<=0||area.height<=0||area.x+area.width>b.width||area.y+area.height>b.height||
       count<1||count+offset+plans.length>100){
      outputs.push({...item,output:"Usa un tramo más corto, menos fotogramas o una resolución menor. Solo imágenes."});
      continue;
    }
    const frames=[];
    for(let i=0;i<count;i++){
      const time=start+i/fps;
      const jpeg=b.images[offset+plans.length];
      frames.push({timestamp_seconds:time,image_url:"data:image/jpeg;base64,"+(jpeg??"")});
      plans.push({time:Math.floor(time*SOURCE_FPS+1e-8)/SOURCE_FPS,width,height,area});
    }
    outputs.push({...item,output:{frames}});
  }
  return {plans,outputs};
}
export async function reviewClip(b:Clip,config:PilotConfig,scope:string,signal?:AbortSignal){
  const {open,seal}=continuation(b,scope),state=open();
  const hashes=b.images.map(j=>createHash("sha256").update(j).digest("base64"));
  if(state.hashes.some((h,i)=>hashes[i]!==h))throw invalid();
  const source={...b,fps:3,sheets:[]};
  const schema=buildVideoOutputSchema(b.testId);
  const input:Item[]=[{role:"user",content:[{type:"input_video_reference",execution:"client",video_id:"test"},
    {type:"input_text",text:buildVideoInstruction(source,config,true)}]}];
  let used=0;
  for(const turn of state.turns){
    const {plans,outputs}=reads(turn,b,used);
    used+=plans.length;
    input.push(...turn,...outputs);
  }
  if(used!==b.images.length)throw invalid();
  while(state.turns.length<5){
    const r=await respond(input,videoContext,schema,true,"medium",signal);
    const {plans,outputs}=reads(r.output,b,used);
    if(!outputs.length){
      if(!used)throw unavailable();
      const data=extract(r.output);
      if(!matchesVideoOutputSchema(data,schema))throw unavailable();
      return {draft:{...parseAIDraft(data,source,config),model:r.model}};
    }
    if(state.turns.length===4)throw unavailable();
    state.turns.push(r.output);
    if(plans.length)return {plans,token:seal({...state,hashes})};
    input.push(...r.output,...outputs);
  }
  throw unavailable();
}
