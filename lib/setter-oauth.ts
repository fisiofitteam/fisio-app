// OAuth exclusivo de los comentarios de YouTube. Conserva intactos los permisos
// y credenciales de las agendas que usan el mismo URI de retorno de Google.
import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import type { Prisma } from "@prisma/client";
import { z } from "zod";
import { getActiveProfessional, getRealProfessional } from "./auth";
import { graph } from "./buffer-transport";
import { encrypt, decrypt } from "./encryption";
import { prisma } from "./prisma";

const scope = "https://www.googleapis.com/auth/youtube.force-ssl";
const cookie = "__Host-fisio-youtube";
const lifetime = 600;
const cookieOptions = { httpOnly: true, secure: true, sameSite: "lax" as const, path: "/" };
const privateHeaders = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
const network = "youtube";
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);
const revision = z.number().int().positive();
const selection = z.object({
  selected: z.object({ youtube: id }),
  channels: z.array(z.object({ id, org: id, service: z.string(), blocked: z.boolean() })),
});
// Nunca recurrir al cliente de Calendar si falta la configuración de YouTube.
const clientId = z
  .string()
  .max(256)
  .regex(/^\d+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/);
const credentials = z
  .object({
    client_id: clientId,
    client_secret: z.string().regex(/^[\x21-\x7e]{1,2048}$/),
  })
  .strict();
type Credentials = z.infer<typeof credentials>;
const attempt = z.object({
  owner: id,
  channel: id,
  org: id,
  bufferRevision: revision,
  setterRevision: revision,
  clientId,
  clientVersion: z.string().length(43),
  state: z.string().regex(/^youtube\.[a-zA-Z0-9_-]{43}$/),
  verifier: z.string().regex(/^[a-zA-Z0-9_-]{64}$/),
  issued: z.number().int(),
});
type Attempt = z.infer<typeof attempt>;
type User = { id: string; role: string; impersonating?: boolean };
type Outcome =
  | "client"
  | "bound"
  | "denied"
  | "state"
  | "wrong"
  | "disabled"
  | "token"
  | "unavailable"
  | "missing"
  | "scope";
class Refused extends Error {
  constructor(readonly reason: Outcome) {
    super(reason);
  }
}

function finish(req: NextRequest, result: Outcome) {
  const res = NextResponse.redirect(
    new URL("/fisio/contenido/buffer?youtube=" + result + "#comentarios", req.url),
    { headers: privateHeaders },
  );
  res.cookies.set(cookie, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
function failed(req: NextRequest, error: unknown) {
  if ((error as { code?: string })?.code === "P2002" || (error as { code?: string })?.code === "P2034")
    return finish(req, "state");
  return finish(req, error instanceof Refused ? error.reason : "unavailable");
}

async function ceo(req: NextRequest, user?: User) {
  if (process.env.VERCEL_ENV !== "production") throw new Refused("unavailable");
  const [active, real] = await Promise.all([getActiveProfessional(), getRealProfessional()]);
  if (
    !active?.id ||
    active.impersonating ||
    active.role !== "ceo" ||
    real?.role !== "ceo" ||
    real.id !== active.id ||
    (user && (user.id !== real.id || user.role !== "ceo" || user.impersonating))
  )
    throw new Refused("denied");
  const uri = new URL(process.env.GOOGLE_REDIRECT_URI || "");
  if (
    uri.protocol !== "https:" ||
    uri.origin !== req.nextUrl.origin ||
    uri.pathname !== "/api/google/callback" ||
    uri.search ||
    uri.hash
  )
    throw new Refused("unavailable");
  return active.id;
}
function dedicatedClient(encryptedClient?: string | null): Credentials {
  if (process.env.VERCEL_ENV !== "production") throw new Refused("unavailable");
  if (encryptedClient) {
    try {
      return credentials.parse(JSON.parse(decrypt(encryptedClient)));
    } catch {
      // Nunca devolver el JSON, los datos de validación ni un error de descifrado.
    }
  }
  throw new Refused("client");
}

async function binding(db: Prisma.TransactionClient, owner: string, expected?: Attempt) {
  const [buffer, setter] = await Promise.all([
    db.bufferConnection.findUnique({ where: { owner } }),
    db.socialSetter.findUnique({
      where: { owner_network: { owner, network } },
      select: { revision: true, clientSecret: true },
    }),
  ]);
  if (!buffer?.secret) throw new Refused("missing");
  const stored = selection.safeParse(JSON.parse(buffer.channels));
  if (!stored.success) throw new Refused("missing");
  const { channels, selected } = stored.data;
  const choice = channels.find((c) => c.id === selected.youtube && c.service === network && !c.blocked);
  if (!choice) throw new Refused("missing");
  if (!setter?.clientSecret) throw new Refused("client");
  const client = dedicatedClient(setter.clientSecret);
  const link = {
    owner,
    channel: choice.id,
    org: choice.org,
    bufferRevision: buffer.revision,
    setterRevision: setter.revision,
    clientId: client.client_id,
    clientVersion: createHash("sha256").update(setter.clientSecret).digest("base64url"),
  };
  if (
    expected &&
    (expected.owner !== owner ||
      expected.channel !== link.channel ||
      expected.org !== link.org ||
      expected.bufferRevision !== link.bufferRevision ||
      expected.setterRevision !== link.setterRevision ||
      expected.clientId !== link.clientId ||
      expected.clientVersion !== link.clientVersion)
  )
    throw new Refused("state");
  return { link, secret: buffer.secret, client };
}

export async function youtubeConnect(req: NextRequest) {
  try {
    const owner = await ceo(req);
    const { link } = await binding(prisma, owner);
    const verifier = randomBytes(48).toString("base64url");
    const state = "youtube." + randomBytes(32).toString("base64url");
    const params = new URLSearchParams({
      client_id: link.clientId,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
      scope,
      state,
      response_type: "code",
      access_type: "offline",
      prompt: "select_account consent",
      include_granted_scopes: "false",
      code_challenge_method: "S256",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
    });
    const data = attempt.parse({ ...link, state, verifier, issued: Date.now() });
    const res = NextResponse.redirect("https://accounts.google.com/o/oauth2/v2/auth?" + params, {
      headers: privateHeaders,
    });
    res.cookies.set(cookie, encrypt(JSON.stringify(data)), { ...cookieOptions, maxAge: lifetime });
    return res;
  } catch (e) {
    return failed(req, e);
  }
}

function readAttempt(req: NextRequest, owner: string) {
  try {
    const data = attempt.parse(JSON.parse(decrypt(req.cookies.get(cookie)?.value || "")));
    const age = Date.now() - data.issued;
    const states = req.nextUrl.searchParams.getAll("state");
    if (
      age >= 0 &&
      age < lifetime * 1000 &&
      data.owner === owner &&
      states.length === 1 &&
      data.state === states[0]
    )
      return data;
  } catch {}
  throw new Refused("state");
}

const tokenText = z.string().regex(/^[\x21-\x7e]{1,8192}$/);
const tokens = z.object({
  access_token: tokenText,
  refresh_token: tokenText.optional(),
  scope: z.string().optional(),
});
// Google revoca los permisos de todo el proyecto del usuario. Solo usar con
// el refresh_token de YouTube del proyecto dedicado, nunca con el de Agenda.
// https://developers.google.com/identity/protocols/oauth2/web-server#tokenrevoke
export async function youtubeRevoke(refreshSecret: string): Promise<void> {
  try {
    if (process.env.VERCEL_ENV !== "production") throw new Refused("unavailable");
    const token = tokenText.parse(decrypt(refreshSecret));
    const r = await fetch("https://oauth2.googleapis.com/revoke", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ token }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (r.status === 200 || (r.status === 400 && (await r.json())?.error === "invalid_token")) return;
  } catch {
    // Ni los errores de red ni las respuestas de Google deben exponer el token.
  }
  throw new Error("Google no confirmó la revocación del acceso a YouTube. Vuelve a intentarlo.");
}

export class YouTubeRevoked extends Error {
  constructor() {
    super("El acceso a YouTube ha caducado o se ha revocado. Vuelve a conectar el canal.");
    this.name = "YouTubeRevoked";
  }
}

async function exchange({ client_id, client_secret }: Credentials, grant: Record<string, string>) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ client_id, client_secret, ...grant }),
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    if (
      grant.grant_type === "refresh_token" &&
      response.status === 400 &&
      (await response.json().catch(() => null))?.error === "invalid_grant"
    )
      throw new YouTubeRevoked();
    throw new Refused(response.status >= 500 || response.status === 429 ? "unavailable" : "token");
  }
  const data = tokens.safeParse(await response.json());
  if (!data.success) throw new Refused("token");
  // El endpoint de refresco puede omitir el scope si no ha cambiado.
  if (
    (grant.grant_type === "authorization_code" || data.data.scope !== undefined) &&
    !data.data.scope?.split(/\s+/).includes(scope)
  )
    throw new Refused("scope");
  return data.data;
}

export async function youtubeAccess(refreshSecret: string, encryptedClient?: string | null): Promise<string> {
  try {
    const client = dedicatedClient(encryptedClient);
    const refresh_token = tokenText.parse(decrypt(refreshSecret));
    return (await exchange(client, { grant_type: "refresh_token", refresh_token })).access_token;
  } catch (e) {
    if (e instanceof YouTubeRevoked) throw e;
    if (e instanceof Refused && e.reason === "client")
      throw new Error("Configura el cliente de Google para YouTube.");
    if (e instanceof Refused && e.reason === "scope")
      throw new Error("Conecta YouTube de nuevo y permite gestionar comentarios.");
    if (e instanceof Refused && e.reason === "token")
      throw new Error("Vuelve a conectar YouTube para renovar el acceso.");
    throw new Error("No se pudo renovar el acceso a YouTube. Comprueba la conexión.");
  }
}

async function mine(access: string) {
  const r = await fetch("https://youtube.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=2", {
    headers: { Authorization: "Bearer " + access },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(9000),
  });
  const result = await r.json();
  if (!r.ok) {
    const reasons = [result?.error?.errors?.[0]?.reason, result?.error?.details?.[0]?.reason];
    if (reasons.includes("SERVICE_DISABLED") || reasons.includes("accessNotConfigured"))
      throw new Refused("disabled");
    if (reasons.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT") || reasons.includes("insufficientPermissions"))
      throw new Refused("scope");
    if (reasons.includes("youtubeSignupRequired")) throw new Refused("wrong");
    throw new Refused(r.status === 401 ? "token" : "unavailable");
  }
  const channel = result?.items?.[0]?.id;
  if (
    !Array.isArray(result?.items) ||
    result.items.length !== 1 ||
    result.nextPageToken ||
    typeof channel !== "string" ||
    !/^UC[A-Za-z0-9_-]{22}$/.test(channel)
  )
    throw new Refused("wrong");
  return channel;
}

async function verifyBuffer(secret: string, a: Attempt, youtubeId: string) {
  // serviceId es la identidad en YouTube. El ID de Buffer es distinto.
  const remote = await graph<{
    channels: {
      id: string;
      service: string;
      serviceId: string;
      isLocked: boolean;
      isDisconnected: boolean;
    }[];
  }>(
    decrypt(secret),
    "query YouTubeBinding($org: OrganizationId!) { channels(input:{organizationId:$org}) { id service serviceId isLocked isDisconnected } }",
    { org: a.org },
  );
  const match = remote.channels.filter((c) => c.id === a.channel && c.service === network);
  if (match.length !== 1 || match[0].isLocked !== false || match[0].isDisconnected !== false)
    throw new Refused("missing");
  if (match[0].serviceId !== youtubeId) throw new Refused("wrong");
}

export async function youtubeCallback(req: NextRequest, user: User) {
  try {
    const owner = await ceo(req, user);
    const a = readAttempt(req, owner);
    const params = req.nextUrl.searchParams;
    if (params.has("error")) return finish(req, "denied");
    const codes = params.getAll("code");
    if (codes.length !== 1 || !codes[0] || codes[0].length > 4096) return finish(req, "state");
    const { secret, client } = await binding(prisma, owner, a);
    const grant = await exchange(client, {
      grant_type: "authorization_code",
      code: codes[0],
      code_verifier: a.verifier,
      redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    });
    if (!grant.refresh_token) return finish(req, "token");
    const youtubeId = await mine(grant.access_token);
    await verifyBuffer(secret, a, youtubeId);
    const values = {
      channel: a.channel,
      youtubeId,
      refreshSecret: encrypt(grant.refresh_token),
      enabled: false,
      since: new Date(),
      lastCheck: null,
      nextCheck: null,
      issue: null,
    };
    await prisma.$transaction(
      async (tx) => {
        const current = await binding(tx, owner, a);
        if (current.secret !== secret) throw new Refused("state");
        const changed = await tx.socialSetter.updateMany({
          where: { owner, network, revision: a.setterRevision },
          data: { ...values, revision: { increment: 1 } },
        });
        if (changed.count !== 1) throw new Refused("state");
      },
      { isolationLevel: "Serializable" },
    );
    return finish(req, "bound");
  } catch (e) {
    return failed(req, e);
  }
}
