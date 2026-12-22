// Offline test. No production sessions, database access or WhatsApp messages.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { transformSync } = require("esbuild");
const source = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const env = { GROK_CEO_FOUNDER_ID: "owner" };
const imports = {};
function isolated(file) {
  const { code } = transformSync(source(file), { loader:"ts", format:"cjs" });
  const mod = { exports: {} };
  new Function("module", "require", "process", code)(mod, key => {
    assert.ok(Object.hasOwn(imports, key), "Unexpected import " + key);
    return imports[key];
  }, { env });
  return mod.exports;
}

const owner = {id:"owner",role:"ceo"};
let viewer = owner;
let row = null;
const ceoPreferences = {
  async findUnique({where}) {
    assert.deepEqual(where, {professionalId:owner.id});
    return row;
  },
  async upsert({where, create, update}) {
    assert.deepEqual(where, {professionalId:owner.id});
    assert.deepEqual(Object.keys(update), ["founderGroupIntroTemplate"]);
    row = row ? {...row, ...update} : {cooldownDays:20, ...create};
    return row;
  },
};
const lib = isolated("lib/founder-intro-template.ts");
Object.assign(imports,{
  "@/lib/prisma":{prisma:{ceoPreferences}},
  "@/lib/founder-intro-template":lib,
  "@/lib/session":{getActiveProfessional:async()=>viewer},
  "@/lib/grok-ceo-contract":{},
  "@/lib/grok-ceo-exchange-contract":{},
  "next/server":{ NextResponse:{json:(body, init)=>({body,...init})} },
});
imports["@/lib/grok-ceo-exchange"] = isolated("lib/grok-ceo-exchange.ts");
const api = isolated("app/api/ceo/onboarding-intro/route.ts");
const origin = "https://example.test";
const save = (template, from = origin) => api.PUT({
  nextUrl:{origin}, headers:new Headers({origin:from,"content-type":"application/json"}),
  json:async()=>({template,professionalId:"someone-else"}),
});

async function run() {
  const first = await api.GET();
  assert.equal(first.headers["Cache-Control"], "private, no-store");
  assert.equal(first.body.template, lib.DEFAULT_FOUNDER_INTRO);
  assert.match(lib.renderFounderIntro(first.body.template, "  Carla Demo"), /¡Muy buenas, Carla!/);
  for (viewer of [null, {id:"other",role:"ceo"}, {id:owner.id,role:"fisio"}]) {
    assert.equal((await api.GET()).status, 403);
    assert.equal((await save("test")).status, 403);
  }
  viewer = owner;
  assert.equal((await save("test","https://elsewhere.test")).status, 403);
  for (const invalid of ["   ", null, 3, "a".repeat(lib.INTRO_LIMIT+1)]) {
    assert.equal((await save(invalid)).status,400);
  }
  assert.equal(row,null);
  const template = "Hola, {nombre} 👋\n\n¡Gracias, {nombre}!";
  assert.equal((await save(template)).status,200);
  assert.equal(row.professionalId,owner.id);
  for (const name of ["María", "Pau", "$&"]) {
    const current = (await api.GET()).body.template;
    assert.equal(current,template);
    assert.equal(lib.renderFounderIntro(current, name+" Ejemplo"), "Hola, "+name+" 👋\n\n¡Gracias, "+name+"!");
  }
  await save("¡Bienvenida al grupo!");
  assert.equal((await api.GET()).body.template, "¡Bienvenida al grupo!");
  await save(lib.DEFAULT_FOUNDER_INTRO);
  assert.equal(row.founderGroupIntroTemplate,null);
  assert.equal(row.cooldownDays,20);
  assert.equal((await api.GET()).body.template,lib.DEFAULT_FOUNDER_INTRO);
  console.log("Founder onboarding template tests passed");
}
run().catch(e=>{ console.error(e); process.exitCode = 1; });
