import assert from "node:assert/strict";
import Module from "node:module";
import { signupIssue, signupPhone } from "../lib/public-wod/signup";
import { NextRequest } from "next/server";
import { createHash, randomBytes } from "node:crypto";
// All persistence and email delivery are in-memory. Fail closed if anything tries HTTP.
globalThis.fetch = async () => { throw new Error("Network disabled in account tests"); };
const profiles=new Map<string,any>(),sessions=new Map<string,any>(),jar=new Map<string,string>(),rates=new Map<string,any>();
const messages:any[]=[];let serial=0;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
function match(row:any,where:any):boolean{return Object.entries(where||{}).every(([key,v]:[string,any])=>v&&typeof v==='object'?(v.gt?row[key]>v.gt:v.lte?row[key]<=v.lte:true):row[key]===v);}
function unique(data:any,id?:string){for(const row of profiles.values())if(row.id!==id&&['loginEmail','tokenHash','passwordResetHash'].some(k=>data[k]&&row[k]===data[k]))throw Object.assign(Error('unique'),{code:'P2002'});}
const db:any={
 publicWodProfile:{
  create:async({data}:any)=>{unique(data);const row={id:`profile-${++serial}`,createdAt:new Date(),updatedAt:new Date(),lastUsedAt:new Date(),trialStartedAt:new Date(),passwordHash:null,loginEmail:null,accessEmail:null,communityAccessAt:null,paidAccessAt:null,recoveryTokenHash:null,recoveryExpiresAt:null,passwordResetHash:null,passwordResetExpiresAt:null,selfTestJson:null,...data};profiles.set(row.id,row);return {...row};},
  findUnique:async({where}:any)=>{const row=[...profiles.values()].find(r=>match(r,where));return row?{...row}:null;},
  findMany:async({where}:any)=>[...profiles.values()].filter(r=>match(r,where)),
  update:async({where,data}:any)=>{const row=[...profiles.values()].find(r=>match(r,where));unique(data,row.id);Object.assign(row,data);return {...row};},
  updateMany:async({where,data}:any)=>{const rows=[...profiles.values()].filter(r=>match(r,where));for(const row of rows){unique(data,row.id);Object.assign(row,data);}return {count:rows.length};},
 },
 publicWodSession:{
  create:async({data}:any)=>{const row={id:`session-${++serial}`,...data};sessions.set(row.id,row);return row;},
  findUnique:async({where}:any)=>{const s=[...sessions.values()].find(r=>match(r,where));return s?{...s,profile:{...profiles.get(s.profileId)}}:null;},
  deleteMany:async({where}:any)=>{const rows=[...sessions.values()].filter(r=>match(r,where));rows.forEach(r=>sessions.delete(r.id));return {count:rows.length};},
  updateMany:async({where,data}:any)=>{const rows=[...sessions.values()].filter(r=>match(r,where));rows.forEach(r=>Object.assign(r,data));return {count:rows.length};},
 },
 publicWodEntry:{findMany:async()=>[]},
 landingConfig:{findUnique:async()=>({content:JSON.stringify({enabled:true,trialDays:0,communityKey:"test-community-key",communityUrl:""})})},
 publicWodRateLimit:{upsert:async({where,create}:any)=>{const row=rates.get(where.key);if(row){row.count++;return row;}rates.set(where.key,create);return create;},deleteMany:async()=>({count:0})},
};
let queue=Promise.resolve();db.$transaction=(fn:any)=>{const run=queue.then(()=>fn(db));queue=run.catch(()=>{});return run;};
const original=(Module as any)._load;
(Module as any)._load=function(name:string,...args:any[]){
 if(name==='next/headers')return{cookies:()=>({get:(key:string)=>jar.has(key)?{value:jar.get(key)}:undefined,set:(key:string,value:string)=>jar.set(key,value)})};
 if(name.endsWith('/lib/prisma')||name.endsWith('/lib/prisma.ts'))return{prisma:db};
 if(name.endsWith('/public-wod/account-email')||name.endsWith('/public-wod/account-email.ts'))return{sendPasswordResetEmail:async(email:string,link:string)=>{messages.push({to:email,text:link});return true;}};
 if(name==='resend')throw new Error('Real mail SDK is forbidden in account tests');
 return original.call(this,name,...args);
};
const origin='https://app.fisiofitteam.com';
const req=(path:string,data:any,requestOrigin=origin)=>new NextRequest(`${origin}/api/public-wod/${path}`,{method:'POST',headers:{origin:requestOrigin,'content-type':'application/json','x-real-ip':'127.0.0.1'},body:JSON.stringify(data)});
async function main(){
 const account=await import('../app/api/public-wod/account/route');const signup=await import('../app/api/public-wod/profile/route');const session=await import('../app/api/public-wod/session/route');const server=await import('../lib/public-wod/server');
 const profile={adult:true,side:'right',duration:'3m12m',onset:'gradual',timing:['during'],diagnosis:'',restrictions:'none',restrictionNotes:'',trainingDays:3,experience:'over3',equipment:[],goal:'Volver a entrenar',tried:'',intent:'adapt',groups:{overhead:'comfortable',push:'comfortable',pull:'comfortable',support:'comfortable'},safetyFlags:[],safetyReviewed:true};
 const password='Una frase privada 2026';const body={profile,name:'Cuenta de prueba',phone:signupPhone('600 111 222'),healthConsent:true,marketingConsent:false,email:'QA@EXAMPLE.TEST',password};
 const fields = { goal: profile.goal, intent: profile.intent, name: body.name, phone: body.phone, email: body.email, password, confirmPassword: password };
 for (const phone of ['600 111 222', '+34 600-111-222', '0034 600 111 222', '34 600111222', '(+34) 600.111.222']) {
   assert.equal(signupPhone(phone), '+34600111222');
   assert.equal(signupIssue({ ...fields, phone: signupPhone(phone) }, false), null);
 }
 assert.equal(signupPhone('00 33 6 12 34 56 78'), '+33612345678');
 assert.equal(signupIssue({ ...fields, phone: '+33612345678' }, false), null);
 for (const [field, value] of Object.entries({ goal:'  ', intent:'', name:' A ', phone:'+34600111', email:'a@b', password:'         12345', confirmPassword:'other' })) {
   assert.equal(signupIssue({ ...fields, [field]:value }, false)?.field, field);
 }
 assert.equal(signupIssue({ ...fields, email:'', name:'', phone:'', password:'', confirmPassword:'' }, true), null);
 assert.equal((await signup.POST(req('profile',body,'https://attacker.test'))).status,403);
 assert.equal((await signup.POST(req('profile',{...body,password:'short'}))).status,400);
 assert.equal((await signup.POST(req('profile',{...body,healthConsent:false}))).status,400);
 const created=await signup.POST(req('profile',body));assert.equal(created.status,201);const data=await created.json();const id=data.profile.id;const first=jar.get(server.COOKIE)!;
 assert.equal(data.recoveryKey,undefined);assert.equal(data.profile.loginEmail,'qa@example.test');assert.equal(data.profile.hasPassword,true);assert(!JSON.stringify(data).includes(password));assert(!JSON.stringify(data).includes(profiles.get(id).passwordHash));assert.equal((await server.requireProfile()).id,id);
 const community=await import('../app/api/public-wod/community/route');
 const claim=(key:string)=>community.POST(req('community',{key,email:data.profile.loginEmail}));
 assert.equal(data.profile.access.allowed,false);
 assert.equal((await claim('invalid-invite')).status,400);
 assert.equal(profiles.get(id).communityAccessAt,null);
 const granted=await claim('test-community-key');
 assert.equal(granted.status,200);
 const unlocked=await granted.json();
 assert.equal(unlocked.access.source,'community');
 assert.equal(unlocked.access.permanent,true);
 assert.equal(unlocked.marketingConsent,false);
 rates.clear();assert.equal((await signup.POST(req('profile',body))).status,409);assert.equal(profiles.size,1);
 const login=(email:string,pwd:string)=>account.POST(req('account',{action:'login',email,password:pwd}));
 const signedIn=await login('qa@example.test',password);
 assert.equal(signedIn.status,200);
 assert.equal((await signedIn.json()).profile.access.permanent,true);
 const second=jar.get(server.COOKIE)!;assert.notEqual(first,second);jar.set(server.COOKIE,first);assert.equal((await server.requireProfile()).id,id);
 const wrong=await login('qa@example.test','wrong');const unknown=await login('unknown@example.test','wrong');assert.equal(wrong.status,401);assert.equal(unknown.status,401);assert.deepEqual(await wrong.json(),await unknown.json());
 assert.equal((await account.POST(req('account',{action:'setup',email:'other@example.test',password}))).status,409);
 assert.equal((await session.POST(req('session',{action:'recovery'}))).status,400,'No copyable account session token');
 assert.equal((await session.POST(req('session',{action:'logout'}))).status,200);jar.set(server.COOKIE,first);await assert.rejects(server.requireProfile());jar.set(server.COOKIE,second);assert.equal((await server.requireProfile()).id,id);
 const legacyKey=randomBytes(32).toString('base64url');const legacy=await db.publicWodProfile.create({data:{...profiles.get(id),id:'legacy',communityAccessAt:null,loginEmail:null,passwordHash:null,tokenHash:sha(legacyKey),paidAccessAt:new Date()}});jar.set(server.COOKIE,legacyKey);
 assert.equal((await account.POST(req('account',{action:'setup',email:'qa@example.test',password}))).status,409,'Existing account never overwritten or merged');assert.equal(profiles.get('legacy').passwordHash,null);
 assert.equal((await account.POST(req('account',{action:'setup',email:'legacy@example.test',password}))).status,200);assert.equal((await server.requireProfile()).id,'legacy');assert(profiles.get('legacy').paidAccessAt);assert.equal((await session.POST(req('session',{action:'restore',key:legacyKey}))).status,401,'Legacy key revoked on upgrade');
 process.env.RESEND_API_KEY='mock';
 const requestReset=(email:string)=>account.POST(req('account',{action:'request-reset',email}));
 const knownResponse=await requestReset('qa@example.test');const unknownResponse=await requestReset('nobody@example.test');assert.deepEqual(await knownResponse.json(),await unknownResponse.json());assert.equal(messages.length,1);const key=messages[0].text.match(/#clave=([A-Za-z0-9_-]{43})/)[1];assert.equal(messages[0].to,'qa@example.test');assert(!messages[0].text.includes(password));
 profiles.get(id).passwordResetExpiresAt=new Date(Date.now()-1000);assert.equal((await account.POST(req('account',{action:'reset',key,password:'Otra frase segura 2026'}))).status,400);profiles.get(id).passwordResetExpiresAt=new Date(Date.now()+60000);
 const reset=()=>account.POST(req('account',{action:'reset',key,password:'Otra frase segura 2026'}));const concurrent=await Promise.all([reset(),reset()]);assert.deepEqual(concurrent.map(r=>r.status).sort(),[200,400],'Single use under concurrency');
 jar.set(server.COOKIE,second);await assert.rejects(server.requireProfile());assert.equal((await login('qa@example.test',password)).status,401);assert.equal((await login('qa@example.test','Otra frase segura 2026')).status,200);
 const active=[...sessions.values()].find(s=>s.tokenHash===sha(jar.get(server.COOKIE)!));active.expiresAt=new Date(Date.now()-1);profiles.get(id).paidAccessAt=new Date();await assert.rejects(server.requireProfile(),'Licence does not bypass session expiry');
 rates.clear();for(let n=0;n<10;n++)assert.equal((await login('absent@example.test','bad')).status,401);assert.equal((await login('absent@example.test','bad')).status,429);
 console.log('PASS: signup validation, private DTO, duplicate email isolation, independent sessions, generic login/reset errors, logout revocation, legacy upgrade, reset expiry/single-use/concurrency/revocation and rate limits.');
}
main().catch(e=>{console.error(e);process.exitCode=1;});
