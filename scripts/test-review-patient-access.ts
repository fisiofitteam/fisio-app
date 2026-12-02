import assert from "node:assert/strict";
import Module from "node:module";
import { reviewPatientLoginWhere, reviewChallengeResultsWhere, isReviewPatientEmail } from "../lib/review-patient-access";
import { patientCommunityPostWhere } from "../lib/community-access";

const keys = ["DEMO_PATIENT_EMAIL", "DEMO_PATIENT_CODE", "PLAY_REVIEW_PATIENT_EMAIL", "PLAY_REVIEW_PATIENT_CODE"];
const oldEnv = { ...process.env };
let sessions: string[] = [], emails = 0, realPatient = false, regularChecks = 0;
const accounts = [
  { id: "apple", email: "apple@example.test", isTest: false },
  { id: "play", email: "play@example.test", isTest: true },
];
const db: any = {
  patient: { findFirst: async ({ where }: any) => {
    const email = where.email.equals;
    const p = accounts.find(p => p.email === email);
    if (!p) return null;
    const row = { ...p, isTest: p.id === "play" ? !realPatient : p.isTest };
    if (where.isTest === true && !row.isTest) return null;
    return row;
  } },
  professional: {
    findUnique: async () => { regularChecks++; return null; },
  },
  loginCode: {
    findFirst: async () => null, updateMany: async () => ({}),
    create: async () => ({ id: "ordinary-code" }), update: async () => ({}),
  },
};
const oldLoad = (Module as any)._load;
(Module as any)._load = function(id: string, ...args: any[]) {
  if (id === "@/lib/prisma") return { prisma: db };
  if (id === "@/lib/email") return { emailLoginCode: async () => { emails++; return { ok: true }; } };
  if (id === "@/lib/auth") return {
    createSessionForPatient: async (id: string) => { sessions.push(id); return "synthetic-session"; },
    createSessionForProfessional: async () => { throw new Error("Review must never become professional"); },
    setSessionCookie: () => {}, verifyCode: () => false, verifyPassword: () => false,
    generateNumericCode: () => "654321", hashCode: (code: string) => code,
  };
  return oldLoad.call(this, id, ...args);
};
async function main() {
  process.env.DEMO_PATIENT_EMAIL = "apple@example.test";
  process.env.DEMO_PATIENT_CODE = "123456";
  process.env.PLAY_REVIEW_PATIENT_EMAIL = "play@example.test";
  process.env.PLAY_REVIEW_PATIENT_CODE = "234567";
  const verify = require("../app/api/auth/patient-verify/route");
  const login = require("../app/api/auth/login/route");
  const request = require("../app/api/auth/patient-code/route");
  const req = (body: object) => Object.assign(new Request("https://example.test/api/auth", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }), { nextUrl: new URL("https://example.test/api/auth") });

  assert.deepEqual(reviewPatientLoginWhere(" PLAY@example.test ", "234567"), { email: { equals: "play@example.test", mode: "insensitive" }, isTest: true });
  assert.equal((await verify.POST(req({ email: "play@example.test", code: "234567" }))).status, 200);
  assert.equal((await login.POST(req({ email: "play@example.test", password: "234567" }))).status, 200);
  assert.equal((await verify.POST(req({ email: "apple@example.test", code: "123456" }))).status, 200);
  assert.deepEqual(sessions, ["play", "play", "apple"], "Apple and Play review access remain independent");

  realPatient = true;
  assert((await verify.POST(req({ email: "play@example.test", code: "234567" }))).status >= 400);
  assert.equal((await login.POST(req({ email: "play@example.test", password: "234567" }))).status, 401);
  assert.equal(sessions.length, 3, "Play credentials cannot sign into a real patient record");
  realPatient = false;
  assert.equal((await verify.POST(req({ email: "play@example.test", code: "111111" }))).status, 401);
  assert.equal((await verify.POST(req({ email: "apple@example.test", code: "234567" }))).status, 401);
  assert.equal((await login.POST(req({ email: "ordinary@example.test", password: "234567" }))).status, 401);
  assert.equal(sessions.length, 3);

  await request.POST(req({ email: "play@example.test" }));
  await request.POST(req({ email: "apple@example.test" }));
  assert.equal(emails, 0, "Review sign-in does not send emails or require inbox access");
  const play = accounts[1], apple = accounts[0];
  assert.deepEqual(patientCommunityPostWhere(play), { published: true, patientAuthorId: "play" });
  assert.deepEqual(patientCommunityPostWhere(apple), { published: true, patientAuthorId: "apple" });
  assert.deepEqual(reviewChallengeResultsWhere(play), { patientId: "play" });
  assert.deepEqual(reviewChallengeResultsWhere(apple), { patientId: "apple" });
  assert.deepEqual(reviewChallengeResultsWhere({ id: "real", email: null }), { patient: { OR: [{ email: null }, { email: { notIn: ["apple@example.test", "play@example.test"], mode: "insensitive" } }] } });
  delete process.env.PLAY_REVIEW_PATIENT_CODE;
  assert.equal(reviewPatientLoginWhere("play@example.test", "234567"), null);
  assert(isReviewPatientEmail("play@example.test"), "Existing review sessions remain isolated after a code is revoked");
  assert.deepEqual(patientCommunityPostWhere(play), { published: true, patientAuthorId: "play" });
  assert.equal((await verify.POST(req({ email: "play@example.test", code: "234567" }))).status, 401);
  assert(regularChecks >= 2, "Normal team login still uses its existing authentication path");
  console.log("Review access: legacy compatibility, test-only patient guard, both login screens, wrong codes, revocation and shared-content isolation passed.");
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => {
  (Module as any)._load = oldLoad;
  for (const key of keys) { if (oldEnv[key] === undefined) delete process.env[key]; else process.env[key] = oldEnv[key]; }
});