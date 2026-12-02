import assert from "node:assert/strict";
import Module from "node:module";
import { canAccessCommunityPost, patientCommunityPostWhere } from "../lib/community-access";

const demo = { id: "review", email: "review@example.test" };
const real = { id: "real", email: "member@example.test" };
const noEmail = { id: "no-email", email: null };
const posts = [
  { id: "review-post", patientAuthorId: demo.id, patientAuthor: demo, published: true },
  { id: "real-post", patientAuthorId: real.id, patientAuthor: real, published: true },
  { id: "no-email-post", patientAuthorId: noEmail.id, patientAuthor: noEmail, published: true },
  { id: "team-post", patientAuthorId: null, patientAuthor: null, published: true },
  { id: "draft", patientAuthorId: real.id, patientAuthor: real, published: false },
];
function matches(row: any, where: any): boolean {
  if (!row) return false;
  return Object.entries(where).every(([key, value]: [string, any]) => {
    if (key === "AND") return value.every((part: any) => matches(row, part));
    if (key === "OR") return value.some((part: any) => matches(row, part));
    if (value && typeof value === "object") {
      if ("not" in value) return row[key] !== null && row[key] !== value.not;
      if ("notIn" in value) return row[key] !== null && !value.notIn.includes(row[key]?.toLowerCase());
      return matches(row[key], value);
    }
    return row[key] === value;
  });
}
let current: any = { kind: "patient", patientId: demo.id };
let reads = 0, writes = 0;
const db: any = {
  patient: { findUnique: async ({ where }: any) => [demo, real, noEmail].find(p => p.id === where.id) ?? null },
  communityFeedPost: { findFirst: async ({ where }: any) => posts.find(p => matches(p, where)) ?? null },
  communityComment: {
    findMany: async ({ where }: any) => {
      reads++;
      return [{ id: "comment", body: where.postId === "real-post" ? "PRIVATE_MEMBER_COMMENT" : "Demo comment",
        patientId: where.postId === "real-post" ? real.id : demo.id, patient: { fullName: "Synthetic author" }, createdAt: new Date() }];
    },
    create: async ({ data }: any) => { writes++; return { id: "new", ...data, patient: { fullName: "Review" }, createdAt: new Date() }; },
  },
  communityReaction: {
    findFirst: async () => null,
    create: async () => { writes++; return {}; },
    count: async () => 1,
  },
};
const oldLoad = (Module as any)._load;
const oldEmail = process.env.DEMO_PATIENT_EMAIL;
const oldPlayEmail = process.env.PLAY_REVIEW_PATIENT_EMAIL;
(Module as any)._load = function(id: string, ...args: any[]) {
  if (id === "@/lib/community-actor") return { getCommunityActor: async () => current };
  if (id === "@/lib/prisma") return { prisma: db };
  return oldLoad.call(this, id, ...args);
};
async function main() {
  delete process.env.PLAY_REVIEW_PATIENT_EMAIL;
  process.env.DEMO_PATIENT_EMAIL = " Review@Example.Test ";
  const comments = require("../app/api/community/feed/[id]/comments/route");
  const react = require("../app/api/community/feed/[id]/react/route");
  const req = () => new Request("https://example.test/api/community", { method: "POST", body: JSON.stringify({ body: "Synthetic test" }), headers: { "content-type": "application/json" } });
  const params = (id: string) => ({ params: { id } });

  assert.deepEqual(posts.filter(p => matches(p, patientCommunityPostWhere(demo))).map(p => p.id), ["review-post"]);
  assert.deepEqual(posts.filter(p => matches(p, patientCommunityPostWhere(real))).map(p => p.id), ["real-post", "no-email-post", "team-post"]);
  for (const id of ["real-post", "team-post", "missing", "draft"]) {
    assert.equal((await comments.GET(req(), params(id))).status, 404);
    assert.equal((await comments.POST(req(), params(id))).status, 404);
    assert.equal((await react.POST(req(), params(id))).status, 404);
  }
  assert.equal(reads, 0, "Demo cannot retrieve member comments via a guessed post ID");
  assert.equal(writes, 0, "Demo cannot comment or react on the real wall");
  assert(!JSON.stringify(await (await comments.GET(req(), params("review-post"))).json()).includes("PRIVATE_MEMBER_COMMENT"));
  assert.equal((await comments.POST(req(), params("review-post"))).status, 200);
  assert.equal((await react.POST(req(), params("review-post"))).status, 200);
  assert.equal(writes, 2, "Demo can exercise comments and reactions on its own wall");

  current = { kind: "patient", patientId: real.id };
  assert.equal((await comments.GET(req(), params("review-post"))).status, 404);
  assert.equal((await comments.POST(req(), params("review-post"))).status, 404);
  assert.equal((await react.POST(req(), params("review-post"))).status, 404);
  assert.equal((await comments.GET(req(), params("real-post"))).status, 200);
  assert.equal((await comments.GET(req(), params("draft"))).status, 404);

  current = { kind: "professional", professionalId: "team" };
  assert.equal((await comments.GET(req(), params("review-post"))).status, 200);
  current = { kind: "patient", patientId: "deleted" };
  assert.equal(await canAccessCommunityPost(db, current, "team-post"), false);
  current = null;
  assert.equal((await comments.GET(req(), params("real-post"))).status, 403);
  assert.equal((await comments.POST(req(), params("real-post"))).status, 403);
  assert.equal((await react.POST(req(), params("real-post"))).status, 403);
  delete process.env.DEMO_PATIENT_EMAIL;
  assert.deepEqual(patientCommunityPostWhere(real), { published: true });
  console.log("Review community isolation: feed scopes, direct reads/writes, normal members, moderation and authentication passed.");
}
main().catch(e => { console.error(e); process.exitCode = 1; }).finally(() => {
  (Module as any)._load = oldLoad;
  if (oldPlayEmail === undefined) delete process.env.PLAY_REVIEW_PATIENT_EMAIL; else process.env.PLAY_REVIEW_PATIENT_EMAIL = oldPlayEmail;
  if (oldEmail === undefined) delete process.env.DEMO_PATIENT_EMAIL; else process.env.DEMO_PATIENT_EMAIL = oldEmail;
});