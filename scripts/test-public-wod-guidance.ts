import assert from "node:assert/strict";
import Module from "node:module";
import { NextRequest } from "next/server";
import { cardEligible, completedFeedback, DEFAULT_GUIDANCE, guidanceConfigSchema, guidanceVideo, parseGuidanceState, REVIEW_PROMPT_ID } from "../lib/public-wod/guidance";

globalThis.fetch = async () => { throw new Error("No network in guidance tests"); };
const old = new Date(Date.now() - 24 * 3600000);
const complete = {response:"same",painAfter:2,nextDay:"same",painNextDay:2,exercises:[{key:"a",performed:"as-proposed",hurt:false,actual:""}]};
const entries:any[]=[];const profiles=new Map<string,any>([["owner",{id:"owner",guidanceJson:"{}"}],["other",{id:"other",guidanceJson:"{}"}]]);
let actor="owner",role="ceo",config:any=null,conflict=false;
const db:any={
  publicWodEntry:{findMany:async({where,cursor,take}:any)=>{const rows=entries.filter(row=>row.profileId===where.profileId).sort((a,b)=>a.id.localeCompare(b.id));return rows.slice(cursor?rows.findIndex(row=>row.id===cursor.id)+1:0,cursor?rows.findIndex(row=>row.id===cursor.id)+1+take:take);}},
  publicWodProfile:{findUnique:async({where}:any)=>({...profiles.get(where.id)}),updateMany:async({where,data}:any)=>{const row=profiles.get(where.id);if(conflict){conflict=false;row.guidanceJson=JSON.stringify({seen:["welcome"],review:null});return{count:0};}if(row.guidanceJson!==where.guidanceJson)return{count:0};Object.assign(row,data);return{count:1};}},
  landingConfig:{findUnique:async()=>config,upsert:async({create}:any)=>{config={content:create.content};return config;}},
};
class WodError extends Error {constructor(public status:number,message:string){super(message);}}
const server={requireProfile:async()=>{if(actor==="anonymous")throw new WodError(401,"Login required");return {...profiles.get(actor)};},requireWodStaff:async()=>{if(role==="anonymous")throw new WodError(401,"Login required");return{id:"staff",role};},requireOrigin:(req:NextRequest)=>{if(req.headers.get("origin")!=="https://app.fisiofitteam.com")throw new WodError(403,"Origin");},rateLimit:async()=>{},readJson:async(req:NextRequest)=>req.json(),json:(body:any,status=200)=>Response.json(body,{status}),failure:(e:any)=>Response.json({error:e.message},{status:e.status||400}),PublicWodError:WodError};
const original=(Module as any)._load;
(Module as any)._load=function(name:string,...args:any[]){if(name.endsWith("/lib/prisma"))return{prisma:db};if(name.endsWith("/public-wod/server"))return server;if(name.endsWith("/lib/auth"))return{hasRole:(user:any,value:string)=>user.role===value};return original.call(this,name,...args);};
const req=(body:any,origin="https://app.fisiofitteam.com")=>new NextRequest("https://app.fisiofitteam.com/api/public-wod/guidance",{method:"POST",headers:{origin,"content-type":"application/json"},body:JSON.stringify(body)});
function add(profileId:string,n:number,feedback:any=complete,age=old,gate="none") {const row={id:`${profileId}-${String(n).padStart(4,"0")}`,profileId,completedAt:age,feedbackJson:feedback?JSON.stringify(feedback):null,resultJson:JSON.stringify({gate})};entries.push(row);return row;}
async function main(){
  assert(guidanceConfigSchema.safeParse(DEFAULT_GUIDANCE).success);
  assert.equal(guidanceVideo("javascript:alert(1)"),null);assert.equal(guidanceVideo("https://youtube.com.evil.test/watch?v=abcdefghijk"),null);assert.equal(guidanceVideo("https://user:pass@youtube.com/watch?v=abcdefghijk"),null);assert.equal(guidanceVideo("https://127.0.0.1/a.mp4"),null);
  assert.equal(guidanceVideo("https://youtu.be/abcdefghijk")?.src,"https://www.youtube-nocookie.com/embed/abcdefghijk");assert.equal(guidanceVideo("https://vimeo.com/123456/secret")?.src,"https://player.vimeo.com/video/123456?h=secret");assert(guidanceVideo("https://www.loom.com/share/5a772cf516a5456b975c1da1ef9995c3"));assert.equal(guidanceVideo("https://files.example.test/clip.mp4")?.kind,"file");
  assert(!guidanceConfigSchema.safeParse({cards:[DEFAULT_GUIDANCE.cards[0],...DEFAULT_GUIDANCE.cards.slice(0,3)]}).success);
  assert(!completedFeedback(JSON.stringify({...complete,nextDay:"pending"}),old).complete);assert(!completedFeedback(JSON.stringify({...complete,painNextDay:null}),old).complete);assert(!completedFeedback(JSON.stringify({...complete,response:"not-done"}),old).complete);assert(!completedFeedback(JSON.stringify({...complete,exercises:[{performed:"skipped"}]}),old).complete);assert(!completedFeedback(JSON.stringify(complete),new Date()).complete);assert(completedFeedback(JSON.stringify(complete),old).complete);
  const service=await import("../lib/public-wod/guidance-server");const route=await import("../app/api/public-wod/guidance/route");const admin=await import("../app/api/wod-leads/guidance/route");
  actor="anonymous";assert.equal((await route.GET()).status,401);actor="owner";
  assert.equal((await route.POST(req({action:"review",answer:"same"}))).status,409);
  assert.equal((await route.POST(req({action:"seen",id:"welcome"},"https://evil.test"))).status,403);
  assert.equal((await route.POST(req({action:"seen",id:"adaptation"}))).status,409);
  assert.equal((await route.POST(req({action:"seen",id:"welcome"}))).status,200);assert.deepEqual(parseGuidanceState(profiles.get("owner").guidanceJson).seen,["welcome"]);
  // More than one history page of incomplete WODs must not hide earlier/later completed ones.
  for(let n=0;n<105;n++)add("owner",n,{...complete,nextDay:"pending",painNextDay:null});
  for(let n=200;n<205;n++)add("owner",n);for(let n=0;n<6;n++)add("other",n);
  assert.equal((await service.getGuidanceProgress("owner")).completeWorkouts,5);assert.equal((await route.POST(req({action:"review",answer:"same"}))).status,409);
  const last=add("owner",205);assert.equal((await service.getGuidanceProgress("owner")).completeWorkouts,6);
  last.feedbackJson=JSON.stringify({...complete,painAfter:1});assert.equal((await service.getGuidanceProgress("owner")).completeWorkouts,6,"Editing does not add a workout");
  assert.equal((await route.POST(req({action:"review",answer:"better",profileId:"other"}))).status,400);
  const better=await route.POST(req({action:"review",answer:"better"}));assert.equal(better.status,200);const betterData=await better.json();assert(!cardEligible(DEFAULT_GUIDANCE.cards[3],betterData.progress,betterData.state));assert.equal(parseGuidanceState(profiles.get("other").guidanceJson).review,null);
  const same=await route.POST(req({action:"review",answer:"same"}));const sameData=await same.json();assert(cardEligible(DEFAULT_GUIDANCE.cards[3],sameData.progress,sameData.state));assert(sameData.state.seen.includes(REVIEW_PROMPT_ID));
  const priorAnswer=sameData.state.review;assert.equal((await route.POST(req({action:"seen",id:"review"}))).status,200);const stored=parseGuidanceState(profiles.get("owner").guidanceJson);assert.deepEqual(stored.review,priorAnswer);assert(stored.seen.includes("review"));
  assert.equal(profiles.get("owner").helpRequestedAt,undefined,"Answer is not a request for contact");assert.equal(profiles.get("owner").marketingConsentAt,undefined);
  conflict=true;await service.updateGuidanceState("owner",state=>({...state,seen:[...state.seen,"feedback"]}));assert.deepEqual(parseGuidanceState(profiles.get("owner").guidanceJson).seen,["welcome","feedback"]);
  role="setter";assert.equal((await admin.GET()).status,403);assert.equal((await admin.POST(req(DEFAULT_GUIDANCE))).status,403);role="ceo";
  assert.equal((await admin.POST(req(DEFAULT_GUIDANCE,"https://evil.test"))).status,403);assert.equal((await admin.POST(req(DEFAULT_GUIDANCE))).status,200);
  const disabled={cards:DEFAULT_GUIDANCE.cards.map(c=>({...c,enabled:false}))};assert.equal((await admin.POST(req(disabled))).status,200);const hidden=await (await route.GET()).json();assert.deepEqual(hidden.cards,[]);assert.equal(hidden.reviewEnabled,false);assert.equal((await route.POST(req({action:"review",answer:"worse"}))).status,409);
  console.log("PASS: guidance triggers, complete distinct workouts across history pages, review eligibility/ownership, optional contact, seen persistence/concurrency, admin permissions, disable controls and safe video links.");
}
main().catch(e=>{console.error(e);process.exitCode=1;});
