import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {reviewClip, validateClip} from "../lib/shoulder-astra";
import {HOLD_PVC} from "../lib/shoulder-analysis-types";
import {DEFAULT_PILOT_CONFIG as config} from "../lib/shoulder-pilot";
import {analyzeContactProbe} from "../lib/shoulder-contact-analysis";
import {WALL_PRESS_TEST_ID} from "../lib/shoulder-contact-analysis-types";

async function main(){
  const old=process.env.OPENAI_API_KEY,original=globalThis.fetch;
  process.env.OPENAI_API_KEY="synthetic-key";
  const jpeg=spawnSync("ffmpeg",["-loglevel","error","-f","lavfi","-i","color=blue:s=320x180","-frames:v","1","-f","mjpeg","pipe:1"]).stdout.toString("base64");
  assert(jpeg.startsWith("/9j/"));
  const clip=validateClip({videoId:"private-video",uploadedAt:"private-revision",testId:HOLD_PVC,duration:24,width:640,height:360,images:[]});
  const metadata={type:"video_metadata_call",execution:"client",video_id:"test",call_id:"m"};
  const read={type:"video_read_call",execution:"client",video_id:"test",call_id:"r",start_seconds:0,end_seconds:24,modalities:["frames"],frames:{fps:1,size:{width:320,height:180}},compression:.05};
  const result={hold:{start:2,end:22},holdPositionVisible:true,stabilityVisible:true,lossOfPosition:[{start:10,end:12}],notes:"Prueba",findings:[{start:10,end:12,text:"Cambio."}],limitations:[]};
  const message=(obj:unknown)=>({type:"message",status:"completed",content:[{type:"output_text",text:JSON.stringify(obj)}]});
  let replies:any[]=[[metadata],[read],[message(result)]],status="completed";
  const calls:any[]=[];
  globalThis.fetch=async (url,options)=>{
    assert.equal(url,"https://api.openai.com/v1/responses");
    const raw=String(options?.body),body=JSON.parse(raw);
    assert.doesNotMatch(raw,/private-video|private-revision|private-actor|synthetic-key|blob.vercel/);
    assert.equal(body.store,false);assert.equal(body.model,"gpt-6.3-astra");
    assert.equal(body.text.format.strict,true);
    calls.push(body);
    return Response.json({status,model:body.model,output:replies.shift()});
  };
  const run=(b:typeof clip,scope="private-actor")=>reviewClip(b,config,scope);
  try{
    const first=await run(clip);
    assert(first.plans&&first.token);assert.equal(first.plans.length,24);
    assert.equal(calls[1].input.at(-1).output.has_audio,false);
    assert.equal(calls[1].input.at(-1).output.source_fps,24);
    assert.equal(calls[1].input.at(-1).status,undefined);
    const next=validateClip({...clip,token:first.token,images:first.plans.map(()=>jpeg)});
    await assert.rejects(run(next,"other"));
    await assert.rejects(run({...next,uploadedAt:"changed"}));
    await assert.rejects(run({...next,token:"invalid"}));
    await assert.rejects(run({...next,images:[]}));
    assert.equal(calls.length,2);
    const final=await run(next);
    assert.equal(final.draft?.model,"gpt-6.3-astra");
    assert.deepEqual(final.draft?.observationFields,{holdSeconds:20,positionLossSeconds:2});
    assert.equal(calls[2].input.at(-1).output.frames[23].timestamp_seconds,23);
    assert.equal(calls[2].input.at(-2).compression,.05);
    for(const output of [[message({})],[{type:"message",status:"completed",content:[{type:"refusal"}]}]]){
      replies=[output];await assert.rejects(run(next));
    }
    replies=[[message(result)]];status="incomplete";await assert.rejects(run(next));status="completed";
    const arm={status:"not_visible",reason:"Fuera del plano"};
    replies=[[message({leftImageArm:arm,rightImageArm:arm,limitations:[]})]];
    const probe=await analyzeContactProbe({mode:"contact-probe",testId:WALL_PRESS_TEST_ID,videoId:clip.videoId,uploadedAt:clip.uploadedAt,duration:24,time:1,times:[1],variant:"frame",jpeg});
    assert.equal(probe.model,"gpt-6.3-astra");assert.equal(calls.at(-1).tools,undefined);
    assert.equal(calls.at(-1).input[0].content[1].image_url,"data:image/jpeg;base64,"+jpeg);
    console.log("PASS: stateless video, scoped replay, timestamps, rubric, refusals and contact probe");
  }finally{
    globalThis.fetch=original;
    if(old===undefined)delete process.env.OPENAI_API_KEY;else process.env.OPENAI_API_KEY=old;
  }
}
main().catch(e=>{console.error(e);process.exitCode=1});
