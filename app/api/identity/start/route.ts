import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireEnabled } from "@/lib/identity/config";
import { authorizationUrl } from "@/lib/identity/oauth";
import { currentWodCapability } from "@/lib/identity/accounts";
import { digest, token, safeReturnTo, IdentityError } from "@/lib/identity/security";
import { identityAccount, identityBody, identityFailure, identityJson, identityLimit, identityOriginCheck, setIdentityCookie, FLOW_COOKIE } from "@/lib/identity/session";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const schema = z.object({ provider: z.enum(["google", "apple"]), returnTo: z.string().max(1000).optional(), linkWod: z.boolean().optional(), nativeChallenge: z.string().regex(/^[A-Za-z0-9_-]{43}$/).optional() }).strict();
export async function POST(req: NextRequest) {
  try {
    requireEnabled(); identityOriginCheck(req); await identityLimit(req, "start", 20);
    const data = schema.parse(await identityBody(req));
    if (data.nativeChallenge && !process.env.ENCRYPTION_KEY) throw new IdentityError(503, "El acceso desde la app todavía no está disponible.");
    const state = token(), nonce = token(), verifier = token(), binding = token();
    const url = authorizationUrl(data.provider, state, nonce, verifier);
    const current = await identityAccount(), wod = data.linkWod ? await currentWodCapability() : null;
    await prisma.identityAttempt.create({ data: { stateHash: digest(state), provider: data.provider, nonce, verifier, cookieHash: digest(binding), returnTo: safeReturnTo(data.returnTo), boundAccountId: current?.id, boundWodProfileId: wod?.id, nativeChallenge: data.nativeChallenge, expiresAt: new Date(Date.now() + 10 * 60000) } });
    setIdentityCookie(FLOW_COOKIE, binding, 600, data.provider === "apple");
    return identityJson({ url });
  } catch (e) { return identityFailure(e); }
}
