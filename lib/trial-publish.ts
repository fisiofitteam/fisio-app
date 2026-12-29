// Solo en servidor. La cola persiste el ID devuelto por createTrialContainer.
// Nunca se aceptan IDs de contenedor del navegador para publicar.
import { metaConfig } from "@/lib/meta";
import { igKey } from "./trial-reels";

const account = "fisiofitcross";
type Check = { ok: boolean; account: string; message: string };
type Draft = { videoUrl: string; coverUrl: string; caption: string; ai: boolean };
type Credentials = { igUserId: string; token: string; version: string };

const validId = (id: unknown): id is string => typeof id === "string" && /^\d{10,30}$/.test(id);
const correctUser = (value: unknown) => typeof value === "string" && value.toLowerCase() === account;
const accountError = "La cuenta conectada debe ser @fisiofitcross.";
const permissionError = "Comprueba los permisos de publicación de Instagram en Meta.";
const uncertain =
  "Meta no confirmó el ID de la publicación. Revisa Instagram y vincula el reel sin volver a publicarlo.";

function credentials(): Credentials {
  const { igUserId, token } = metaConfig();
  const version = process.env.META_GRAPH_VERSION || "v27.0";
  if (!validId(igUserId) || !token.trim() || !/^v\d+\.\d+$/.test(version))
    throw new Error("Revisa la configuración de Instagram en Meta.");
  return { igUserId, token, version };
}

// Único intento por petición. Los mensajes de Meta pueden contener URLs firmadas
// o credenciales, por lo que nunca se incluyen en errores, trazas ni respuestas.
async function graph<T>(
  c: Credentials,
  path: string,
  fields: string | Record<string, unknown>,
  failure: string,
): Promise<T> {
  const get = typeof fields === "string";
  const url = new URL(`https://graph.facebook.com/${c.version}/${path}`);
  if (get) url.searchParams.set("fields", fields);
  try {
    const res = await fetch(url, {
      method: get ? "GET" : "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(get ? 4500 : 12000),
      headers: { Authorization: `Bearer ${c.token}`, ...(get ? {} : { "Content-Type": "application/json" }) },
      body: get ? undefined : JSON.stringify(fields),
    });
    if (!res.ok) throw new Error();
    const data = await res.json();
    if (!data || typeof data !== "object" || data.error) throw new Error();
    return data;
  } catch {
    throw new Error(failure);
  }
}

async function verifyAccount(c: Credentials) {
  const user = await graph<{ id: string; username: string }>(
    c,
    c.igUserId,
    "id,username",
    "Revisa la conexión y el token de Instagram en Meta.",
  );
  if (user.id !== c.igUserId || !correctUser(user.username)) throw new Error(accountError);
}

// El endpoint de cuota exige instagram_content_publish para esta cuenta.
// No presupone que un token de página o sistema soporte /me/permissions.
// https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/content_publishing_limit/
async function verifyQuota(c: Credentials) {
  const result = await graph<{ data: { quota_usage: number; config: { quota_total: number } }[] }>(
    c,
    c.igUserId + "/content_publishing_limit",
    "quota_usage,config",
    permissionError,
  );
  const usage = result.data?.[0]?.quota_usage;
  const total = result.data?.[0]?.config?.quota_total;
  if (!Number.isSafeInteger(usage) || usage < 0 || !Number.isSafeInteger(total) || total < 1)
    throw new Error("Instagram no confirmó la cuota de publicación.");
  if (usage >= total) throw new Error("Se ha alcanzado el límite de publicaciones de Instagram.");
}

export async function publishingCheck(): Promise<Check> {
  let verified = "";
  try {
    const c = credentials();
    await verifyAccount(c);
    verified = account;
    await verifyQuota(c);
    return {
      ok: true,
      account,
      message: "Cuenta y permiso de publicación verificados. El paso al feed es manual.",
    };
  } catch (e) {
    return { ok: false, account: verified, message: e instanceof Error ? e.message : permissionError };
  }
}

function publicUrl(input: string) {
  try {
    const u = new URL(input);
    if (
      u.protocol === "https:" &&
      !u.username &&
      !u.password &&
      !u.hash &&
      u.hostname.includes(".") &&
      !/\.(?:localhost|local|internal|\d+)$/.test(u.hostname) &&
      !u.searchParams.has("access_token")
    )
      return u.href;
  } catch {
    /* No mostrar el enlace privado. */
  }
  throw new Error("Usa enlaces HTTPS públicos para el vídeo y la portada.");
}

// https://developers.facebook.com/docs/instagram-platform/content-publishing/
export async function createTrialContainer({ videoUrl, coverUrl, caption, ai }: Draft): Promise<string> {
  if (typeof caption !== "string" || Array.from(caption).length > 2200 || typeof ai !== "boolean")
    throw new Error("Revisa el texto del reel y la declaración de uso de IA.");
  const body = {
    media_type: "REELS",
    video_url: publicUrl(videoUrl),
    ...(coverUrl ? { cover_url: publicUrl(coverUrl) } : {}),
    caption,
    is_ai_generated: ai,
    share_to_feed: false,
    trial_params: { graduation_strategy: "MANUAL" },
  };
  const c = credentials();
  await Promise.all([verifyAccount(c), verifyQuota(c)]);
  const failure =
    "Meta no confirmó la preparación del Trial Reel. Revisa los archivos y el acceso a pruebas.";
  const result = await graph<{ id: string }>(c, c.igUserId + "/media", body, failure);
  if (!validId(result.id)) throw new Error(failure);
  return result.id;
}

const statuses = new Map([
  ["IN_PROGRESS", "Instagram está procesando el vídeo."],
  ["FINISHED", "El Trial Reel está listo para publicar."],
  ["PUBLISHED", "Instagram ya publicó el reel. Comprueba el enlace antes de continuar."],
  ["ERROR", "Instagram no pudo procesar el reel. Revisa el formato y los enlaces."],
  ["EXPIRED", "El contenedor de Instagram ha caducado."],
]);

async function statusOf(c: Credentials, id: string) {
  const failure = "No se pudo confirmar el estado del contenedor en Instagram.";
  const result = await graph<{ id: string; status_code: string }>(c, id, "id,status_code", failure);
  const message = statuses.get(result.status_code);
  if (result.id !== id || !message) throw new Error(failure);
  return { status: result.status_code, message };
}

export async function readContainer(id: string): Promise<{ status: string; message: string }> {
  if (!validId(id)) throw new Error("ID de contenedor no válido.");
  return statusOf(credentials(), id);
}

// Protección local adicional ante ejecuciones simultáneas. La cola debe bloquear
// el intento en BD antes de llamar y conservarlo si se pierde la respuesta.
// GET al contenedor confirma PUBLISHED, pero no devuelve el ID de la publicación.
const attempts = new Map<string, number>();
export async function publishContainer(id: string): Promise<string> {
  if (!validId(id)) throw new Error("ID de contenedor no válido.");
  const c = credentials();
  const [container] = await Promise.all([statusOf(c, id), verifyAccount(c), verifyQuota(c)]);
  if (container.status !== "FINISHED") throw new Error(container.message);
  const now = Date.now();
  for (const [key, until] of attempts) if (until <= now) attempts.delete(key);
  if (attempts.has(id))
    throw new Error("Ya se solicitó la publicación. Revisa Instagram antes de continuar.");
  attempts.set(id, now + 86400000);
  const result = await graph<{ id: string }>(
    c,
    c.igUserId + "/media_publish",
    { creation_id: id },
    uncertain,
  );
  if (!validId(result.id) || result.id === id) throw new Error(uncertain);
  return result.id;
}

export async function readPublished(id: string): Promise<{ permalink: string; published: string }> {
  if (!validId(id)) throw new Error("ID de publicación no válido.");
  const c = credentials();
  const failure = "No se ha podido confirmar el enlace y la hora del reel de @fisiofitcross.";
  const result = await graph<{
    id: string;
    owner?: { id?: string };
    username?: string;
    media_product_type: string;
    timestamp: string;
    permalink: string;
  }>(c, id, "id,username,owner,media_product_type,permalink,timestamp", failure);
  const time = typeof result.timestamp === "string" ? Date.parse(result.timestamp) : NaN;
  if (
    result.id !== id ||
    result.media_product_type !== "REELS" ||
    !correctUser(result.username) ||
    (result.owner?.id && result.owner.id !== c.igUserId) ||
    !Number.isFinite(time) ||
    typeof result.permalink !== "string" ||
    !igKey(result.permalink).startsWith("slug:")
  )
    throw new Error(failure);
  const permalink = result.permalink.split(/[?#]/)[0];
  return { permalink, published: new Date(time).toISOString() };
}
