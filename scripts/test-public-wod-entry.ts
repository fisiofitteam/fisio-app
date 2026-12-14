import assert from "node:assert/strict";
import { NextRequest } from "next/server";
import { middleware } from "../middleware";
for (const path of ["/", "/adaptador-wod", "/adaptador-wod/entrar", "/api/public-wod/session", "/api/public-wod/account", "/api/public-wod/guidance"]) {
  const response=middleware(new NextRequest(`https://app.fisiofitteam.com${path}`));
  assert.equal(response.status,200);assert.equal(response.headers.get("location"),null);
  assert.equal(response.headers.get("referrer-policy"),"no-referrer");
}
for(const path of ["/adaptador-wod/admin","/api/wod-leads","/fisio/contenido/lead-magnets/adaptador-wod","/fisio/marketing-interactivo","/fisio/marketing-interactivo/lead-magnets","/fisio/marketing-interactivo/lead-magnets/adaptador-wod","/fisio/marketing-interactivo/lanzamientos","/fisio/marketing-interactivo/landings"]) {
  const response=middleware(new NextRequest(`https://app.fisiofitteam.com${path}`));
  assert.equal(response.status,307);assert.match(response.headers.get("location")!,/\/login/);
}
console.log("PASS: public app entry is reachable; staff and unlisted routes remain protected.");
