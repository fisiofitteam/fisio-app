// Run the actual new-client handlers against an isolated, in-memory team.
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { transformSync } = require("esbuild");
const env = { GROK_CEO_FOUNDER_ID: "founder" };
const imports = {};
function isolated(file) {
  const { code } = transformSync(readFileSync(join(__dirname, "..", file), "utf8"),
    { loader: "ts", format: "cjs" });
  const mod = { exports: {} };
  new Function("module", "require", "process", code)(mod, name => {
    assert.ok(Object.hasOwn(imports, name), "Unexpected import " + name);
    return imports[name];
  }, { env });
  return mod.exports;
}

const founder = { id: "founder", fullName: "Ales", role: "ceo", extraRoles: [] };
const sofia = { id: "sales", fullName: "Sofía Cáliz", role: "fisio", extraRoles: ["closer"] };
const other = { id: "other", fullName: "Otro", role: "ceo", extraRoles: [] };
let actor = other;
const team = [founder, sofia, other];
const notices = new Map();
let next = 0;
const lead = { id: "lead", fullName: "Lara Ejemplo", closerId: sofia.id, email: "lara@example.test" };
const sale = { id: "sale", lead, leadId: lead.id, closerId: other.id, durationMonths: 4, programType: "RECUPERA", amountCents: 5000 };
const prisma = {
  $transaction: fn => fn(prisma),
  professional: { findMany: async ({ where }) => {
    assert.deepEqual(where, { active: true, deletedAt: null });
    return team;
  }, findUnique: async () => other },
  patient: { findUnique: async () => null, create: async ({data}) => ({...data, id: "p" + ++next, isTest: false}) },
  lead: { findUnique: async () => lead, update: async () => ({}) },
  sale: { findUnique: async () => sale, update: async () => ({}) },
  subscriptionRenewal: { create: async () => ({}) },
  transaction: { create: async () => ({}) },
  teamNotification: { createMany: async ({data, skipDuplicates}) => {
    assert.equal(skipDuplicates, true);
    for (const n of data) if (!notices.has(n.id)) notices.set(n.id, n);
  } },
};
imports["@/lib/prisma"] = { prisma };
const api = isolated("lib/founder-onboarding.ts");
Object.assign(imports, {
  "@/lib/founder-onboarding": api,
  "@/lib/session": { getActiveProfessional: async () => actor },
  "@/lib/notifications": { notifyHeadSuccess: async () => {} },
  "@/lib/clinical-assignment": { withClinicalAssignee: (_, fn) => fn(prisma) },
  "@/lib/initial-reservation": { activateInitialReservation: async () => ({created: true, patientId:"reservation"}) },
  "@/lib/reserved-first-sale": {},
  "@/lib/renewals": {},
  "next/server": { NextResponse: { json: body => body } },
});
const manual = isolated("app/api/patients/route.ts");
const convert = isolated("app/api/leads/convert/route.ts");
const { activateSaleAsPatient } = isolated("lib/paypal/activation.ts");
const request = data => ({json: async () => ({...lead, leadId:lead.id, programType:"RECUPERA", ...data})});

async function run() {
  assert.ok(api.isFounder(founder));
  assert.ok(!api.isFounder(other));
  assert.ok(!api.isFounder({...founder, role:"fisio"}));
  const recent = { subscriptionStartDate: new Date(), onboardingTasks:{} };
  assert.ok(api.isWeekZero(recent));
  for (const fields of [{giftsAlreadySent:true}, {onboardingTasks:null}, {week0CompletedAt:new Date()}, {subscriptionStartDate:new Date(0)}])
    assert.ok(!api.isWeekZero({...recent, ...fields}));

  // Sofía closes, another professional converts, a third one treats.
  const converted = await convert.POST(request({assignedProfessionalId:"clinician"}));
  assert.equal(converted.ok, true);
  assert.equal(notices.size, 1);
  const [notice] = notices.values();
  assert.equal(notice.targetProfessionalId, founder.id);
  assert.equal(notice.targetRole, undefined);
  assert.equal(notice.actionUrl, "/fisio/paciente/" + converted.patientId + "/info");
  assert.match(notice.body, /Lara Ejemplo · RECUPERA/);
  notice.readAt = new Date();
  const client = {id:converted.patientId, fullName:lead.fullName};
  await api.notifyFounderOfSale(client, sofia.id);
  assert.ok(notices.get(notice.id).readAt);
  await api.notifyFounderOfSale({...client,id:"test",isTest:true}, sofia.id);
  await manual.POST(request({assignedProfessionalId:sofia.id}));
  actor = sofia;
  await manual.POST(request({legacy:true}));
  lead.closerId = other.id;
  await convert.POST(request({assignedProfessionalId:sofia.id}));
  assert.equal(notices.size, 1);
  await manual.POST(request({}));
  assert.equal(notices.size, 2);

  const pay = () => activateSaleAsPatient({saleId:sale.id, paymentMethod:"stripe"});
  lead.closerId = sofia.id;
  sale.isReservation = true;
  await pay();
  assert.equal(notices.size, 2);
  sale.isReservation = false;
  sale.patientId = (await pay()).patientId;
  sale.status = "paid";
  await pay();
  assert.equal(notices.size, 3);
  team.push({...sofia,id:"duplicate"});
  await api.notifyFounderOfSale({...client,id:"ambiguous"}, sofia.id);
  assert.equal(notices.size, 3);
  env.SOFIA_CLOSER_ID = sofia.id;
  await api.notifyFounderOfSale({...client,id:"configured"}, sofia.id);
  assert.equal(notices.size, 4);
  // En Prevention el autor del enlace queda en los metadatos de Stripe.
  // El aviso usa el responsable original del lead sin cambiar esos metadatos.
  const session = { mode:"subscription", status:"complete", subscription:{id:"sub"},
    customer_email:lead.email, metadata:{ plan:"test", leadId:lead.id, closerId:other.id, fullName:lead.fullName } };
  imports["@/lib/stripe"] = { stripe:{checkout:{sessions:{retrieve:async()=>session}}}, isPreventionPlan:()=>true };
  imports["@/lib/prevention"] = { createPreventionSubscription:async()=>({id:"sub"}), ensurePreventionRollingProgram:async()=>{} };
  imports["@/lib/auth"] = { createSessionForPatient:async()=>"synthetic" };
  prisma.patient.findFirst = async () => null;
  prisma.lead.update = async ({data}) => ({closerId:data.closerId});
  const confirm = isolated("app/api/prevention/confirm/route.ts");
  const checkout = () => confirm.POST({json:async()=>({sessionId:"cs_test"}), headers:{get:()=>null}});
  const signedUp = await checkout();
  assert.ok(signedUp.isNewPatient);
  assert.equal(notices.size, 5);
  prisma.patient.findFirst = async () => ({id:signedUp.patientId});
  assert.equal((await checkout()).isNewPatient, false);
  assert.equal(notices.size, 5);
  delete env.GROK_CEO_FOUNDER_ID;
  await api.notifyFounderOfSale({...client,id:"unrouted"}, sofia.id);
  assert.equal(notices.size, 5);
  console.log("Founder onboarding tests passed");
}
run().catch(e => { console.error(e); process.exitCode = 1; });
