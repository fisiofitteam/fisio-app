import {reviewClip} from "../lib/shoulder-astra";
import {DEFAULT_PILOT_CONFIG} from "../lib/shoulder-pilot";
import {HOLD_PVC} from "../lib/shoulder-analysis-types";
const jpeg=require("jpeg-js");
function frame(width:number,height:number,time:number){
  const data=Buffer.alloc(width*height*4);
  data.fill(time<1?Buffer.from([0,0,255,255]):Buffer.from([255,255,0,255]));
  return jpeg.encode({data,width,height},80).data.toString("base64");
}
async function smoke(){
  if(process.env.VERCEL_ENV!=="production" || !process.env.VERCEL_GIT_COMMIT_MESSAGE?.includes("[astra-check-131]"))return;
  process.env.ASTRA_SYNTHETIC_PROBE="true";
  const images:string[]=[];
  let token:string|undefined;
  for(let i=0;i<5;i++){
    const r=await reviewClip({videoId:"synthetic",uploadedAt:"synthetic",testId:HOLD_PVC,width:320,height:180,duration:2,images,token},DEFAULT_PILOT_CONFIG,"synthetic");
    if(r.draft){
      if(r.draft.hold)throw new Error("unexpected hold");
      console.log("ASTRA_OK",r.draft.model,images.length);return;
    }
    console.log("ASTRA_READ",r.plans?.length,r.plans?.[0]?.width,r.plans?.[0]?.height);
    token=r.token;
    for(const plan of r.plans!)images.push(frame(plan.width,plan.height,plan.time));
  }
  throw new Error("no draft");
}
smoke().catch(e=>{console.error("ASTRA_FAILED",e.message);process.exitCode=1});
