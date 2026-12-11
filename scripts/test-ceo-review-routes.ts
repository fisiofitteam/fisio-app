import assert from "node:assert/strict";
import Module from "node:module";
import { NextRequest } from "next/server";
async function main() {
  let current: { id: string; role: string } | null = null;
  let reads = 0, lastOwner = "", lastSource: string | undefined;
  const original = (Module as any)._load;
  (Module as any)._load = function(id: string, ...args: any[]) {
    if (id.endsWith("/lib/ceo-agents/commercial-source")) return { founderCommercialCases: async () => { reads++; return { cases: [] }; } };
    if (id.endsWith("/lib/prisma")) return { prisma: {} };
    if (id.endsWith("/lib/session")) return { getActiveProfessional: async () => current };
    if (id.endsWith("/lib/ceo-agents/engine")) return { agentEngine: {
      reviews: async (owner: string) => { reads++; lastOwner = owner; return { reviews: [] }; },
      overview: async (owner: string, source?: string) => { reads++; lastOwner = owner; lastSource = source; return { memories: [] }; },
      command: async () => { throw new Error("unexpected mutation"); },
    } };
    return original.call(this, id, ...args);
  };
  process.env.GROK_CEO_FOUNDER_ID = "test-founder";
  process.env.VERCEL_ENV = "production";
  const reviews = await import("../app/api/ceo/reviews/route");
  const commercial = await import("../app/api/ceo/commercial/route");
  const commercialRequest = (query = "?kind=monthly&start=2026-11-01") => new NextRequest("https://app.fisiofitteam.com/api/ceo/commercial" + query);
  const agents = await import("../app/api/ceo/agents/route");
  const request = (source = "") => new NextRequest("https://app.fisiofitteam.com/api/ceo/agents" + source);
  for (const user of [null, { id: "other-founder", role: "ceo" }, { id: "test-founder", role: "fisio" }]) {
    current = user;
    assert.equal((await commercial.GET(commercialRequest())).status, 403);
    assert.equal((await reviews.GET()).status, 403);
    assert.equal((await agents.GET(request())).status, 403);
  }
  assert.equal(reads, 0);
  current = { id: "test-founder", role: "ceo" };
  process.env.VERCEL_ENV = "preview";
  assert.equal((await commercial.GET(commercialRequest())).status, 403);
  assert.equal((await reviews.GET()).status, 403); assert.equal((await agents.GET(request())).status, 403); assert.equal(reads, 0);
  process.env.VERCEL_ENV = "production";
  const view = await reviews.GET(); assert.equal(view.status, 200); assert.equal(view.headers.get("cache-control"), "private, no-store"); assert.equal(lastOwner, "test-founder");
  assert.equal((await agents.GET(request("?source=invalid"))).status, 400);
  const source = "12345678-1234-4234-9234-123456789001";
  assert.equal((await agents.GET(request("?source=" + source))).status, 200); assert.equal(lastSource, source); assert.equal(lastOwner, "test-founder");
  for (const query of ["?kind=monthly&start=2026-11-02", "?kind=daily&start=2026-11-01", "?kind=monthly&start=2099-01-01", "?kind=monthly&start=bad"]) assert.equal((await commercial.GET(commercialRequest(query))).status, 400);
  const commercialView = await commercial.GET(commercialRequest()); assert.equal(commercialView.status, 200); assert.equal(commercialView.headers.get("cache-control"), "private, no-store");
  console.log("CEO review routes: exact founder, preview isolation, source validation and no-store passed.");
}
main().catch(e => { console.error(e); process.exitCode = 1; });
