// Offline integration with synthetic data. Exercise the real permission filter,
// opt-in, calendar, category selection and final WOD without a database or AI.
import assert from "node:assert/strict";
import Module from "node:module";
import { NextRequest } from "next/server";
import { deloadTarget } from "../lib/wod-readiness";

const start = new Date("2026-11-02T00:00:00Z");
const fourth = new Date("2026-11-23T00:00:00Z");
const fifth = new Date("2026-11-30T00:00:00Z");
const patient = {
  id: "synthetic", programType: "RECUPERA", deloadRecupera: false, timezone: "Europe/Madrid",
  onboardingStatus: "active", programStartDate: start, renewals: [], programPauses: [],
};
const clinician = { id: "assigned", isManager: false, role: "fisio", extraRoles: [] };
let actor: typeof clinician | null = null;
const level = (id: string, order: number, loadConstraint: string) => ({
  id, order, categoryId: "shoulder",
  rules: [{ movementId: "press", loadConstraint, state: "CONDITIONAL", substitutionText: null, physioWarning: null }],
});
const base = level("base", 1, "45%");
const db = {
  patient: {
    findUnique: async () => ({ ...patient }),
    updateMany: async ({where, data}: any) => {
      assert.equal(where.id, patient.id);
      assert.equal(where.programType, "RECUPERA");
      assert.deepEqual(Object.keys(data), ["deloadRecupera"]);
      if (where.OR[0].assignedProfessionalId !== clinician.id || patient.programType !== where.programType) return {count:0};
      Object.assign(patient, data);
      return {count:1};
    },
  },
  patientAdaptation: {findMany: async () => base.rules},
  patientCategoryLevel: {findMany: async () => [{
    categoryId: "shoulder", categoryLevelId: base.id, categoryLevel: base,
    category: {levels: [level("lower",0,"30%"),base,level("higher",2,"60%")]},
  }]},
};
const original = (Module as any)._load;
(Module as any)._load = function (id:string,...args:any[]) {
  if (id === "./prisma" || /\/lib\/prisma(\.ts)?$/.test(id)) return {prisma: db};
  if (/\/lib\/session(\.ts)?$/.test(id)) return {getActiveProfessional: async () => actor};
  return original.call(this,id,...args);
};
async function main() {
  const {PUT} = await import("../app/api/patients/[id]/deload/route");
  const {getDeloadState} = await import("../lib/deload-server");
  const {adaptWod} = await import("../lib/wodParser");
  const put = async (enabled: unknown, origin = "https://app.fisiofitteam.com") =>
    (await PUT(new NextRequest("https://app.fisiofitteam.com/api/patients/synthetic/deload", {
      method:"PUT", headers: {origin, "content-type":"application/json"}, body: JSON.stringify({enabled}),
    }), {params:{id:patient.id}})).status;
  const load = async (date:Date) => {
    const cycle = await getDeloadState(patient.id, date);
    const lines = await adaptWod([{raw:"10 press",matchedMovementId:"press"}],patient.id,
      "GREEN",cycle.active ? deloadTarget("GREEN") : undefined);
    return lines[0].adaptedLoad;
  };
  assert.equal(await put(true),401);
  actor = {...clinician, role:"setter"};
  assert.equal(await put(true),403);
  actor = {...clinician, id:"someone-else"};
  assert.equal(await put(true),404);
  actor = clinician;
  assert.equal(await put(true,"https://other.invalid"),403);
  assert.equal(await put("true"),400);
  assert.equal(await load(fourth),"60%");
  assert.equal(await put(true),200);
  assert.equal(await load(fourth),"45%");
  assert.equal(await load(fifth),"60%");
  assert.equal(await put(false),200);
  assert.equal(await load(fourth),"60%");
  patient.programType = "CONSOLIDA";
  assert.equal(await put(false),404);
  assert.equal(await load(fourth),"45%");
  assert.equal(await load(fifth),"60%");
  console.log("PASS deload integration: staff scope, opt-in and automatic WOD adjustment and return.");
}
main().catch(e=>{console.error(e);process.exitCode=1;}).finally(()=>{(Module as any)._load=original;});
