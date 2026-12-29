// Exclusivo del proceso local del Mac. Ejecutar siempre desde la misma carpeta.
// El archivo de control es permanente, incluso ante un rechazo o un corte de red.
import { createHash } from "node:crypto";
import { constants } from "node:fs";
import { open, type FileHandle } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";

type Input = { code: string; hook: string; body: string; cta: string };
const record = "./avatar-test.json";
const api = "https://api.heygen.com/v3";
// Identidad y voz 03 de la plantilla privada a5d92df51e624c978c981affab38c82d.
// La ruta de plantillas no permite fijar Turbo. Solo generamos el presentador.
const avatar = "8fa479502bac4855a1cd8ee0a129f31e";
const voice = "c0f5221ea3f240338b2efdb43e4a64a3";
const engine = "heygen-avatar-6-turbo";
const maxBytes = 60_000_000;
const hosts = new Set(["files.heygen.ai", "files2.heygen.ai", "resource.heygen.ai"]);
const isId = (id: unknown): id is string => typeof id === "string" && /^[A-Za-z0-9_-]{1,128}$/.test(id);

class AvatarError extends Error {}

async function bytes(response: Response, max: number) {
  if (!response.ok || !response.body || Number(response.headers.get("content-length")) > max) {
    await response.body?.cancel();
    throw new AvatarError("Respuesta de HeyGen no disponible o demasiado grande.");
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const part = await reader.read();
      if (part.done) break;
      size += part.value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new AvatarError("El archivo excede el límite.");
      }
      chunks.push(part.value);
    }
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks, size);
}

async function request<T>(path: string, key: string, create?: { body: object; nonce: string }): Promise<T> {
  const headers: Record<string, string> = { "x-api-key": key, accept: "application/json" };
  if (create) {
    headers["content-type"] = "application/json";
    headers["Idempotency-Key"] = create.nonce;
  }
  const response = await fetch(api + path, {
    method: create ? "POST" : "GET",
    headers,
    body: create ? JSON.stringify(create.body) : undefined,
    redirect: "error",
    cache: "no-store",
    credentials: "omit",
    signal: AbortSignal.timeout(create ? 25_000 : 10_000),
  });
  const result = JSON.parse((await bytes(response, 512_000)).toString("utf8"));
  if (!result?.data || result.error) throw new AvatarError("No se pudo confirmar la operación con HeyGen.");
  return result.data;
}

// Un enlace firmado nunca recibe la clave de la API. Sin redirecciones ni URL
// del navegador, callbacks o destinos de subida definidos por terceros.
async function download(raw: string) {
  const url = new URL(raw);
  if (
    url.protocol !== "https:" ||
    !hosts.has(url.hostname) ||
    url.port ||
    url.username ||
    url.password ||
    url.hash
  )
    throw new AvatarError("Origen de descarga no autorizado.");
  const response = await fetch(url, {
    redirect: "error",
    credentials: "omit",
    cache: "no-store",
    signal: AbortSignal.timeout(45_000),
  });
  const buffer = await bytes(response, maxBytes);
  if (buffer.length < 16 || buffer.toString("ascii", 4, 8) !== "ftyp")
    throw new AvatarError("La descarga no es un MP4 válido.");
  return buffer;
}

async function previous(digest: string): Promise<string | undefined> {
  let file: FileHandle;
  try {
    file = await open(record, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "ENOENT") return;
    throw new AvatarError("No se puede verificar el registro local de la prueba.");
  }
  try {
    const info = await file.stat();
    if (!info.isFile() || info.size > 1024 || info.nlink !== 1)
      throw new AvatarError("Registro de prueba no válido.");
    const saved = JSON.parse(await file.readFile("utf8"));
    if (saved.digest !== digest)
      throw new AvatarError("La prueba de HeyGen ya está reservada para otra pieza.");
    if (!isId(saved.videoId))
      throw new AvatarError("Petición ya registrada sin ID confirmado. No se repite el cargo.");
    return saved.videoId;
  } finally {
    await file.close();
  }
}

// Usar el mismo descriptor exclusivo para anotar el ID. Si el proceso cae antes
// de recibirlo, incluso un archivo vacío o incompleto impide otro POST.
async function persist(file: FileHandle, digest: string, videoId: string | null) {
  const payload = Buffer.from(JSON.stringify({ digest, videoId }) + "\n");
  const { bytesWritten } = await file.write(payload, 0, payload.length, 0);
  if (bytesWritten !== payload.length) throw new AvatarError("No se pudo guardar el registro de la prueba.");
  await file.truncate(payload.length);
  await file.sync();
}

async function createOnce(key: string, code: string, script: string, digest: string) {
  const look = await request<{ id: string; status?: string; supported_api_engines?: string[] }>(
    "/avatars/looks/" + avatar,
    key,
  );
  if (
    look.id !== avatar ||
    (look.status && look.status !== "completed") ||
    !Array.isArray(look.supported_api_engines) ||
    !look.supported_api_engines.includes(engine)
  )
    throw new AvatarError("El avatar no confirma acceso a Avatar 6 Turbo.");
  const me = await request<{
    billing_type: string;
    wallet?: { currency: string; remaining_balance: number; auto_reload?: { enabled: boolean } | null };
  }>("/users/me", key);
  const wallet = me.wallet;
  // El saldo prepagado limita la exposición. /pricing/estimate excluye /videos.
  // El usuario confirma en la app que no hay recarga si la API omite el campo.
  if (
    me.billing_type !== "wallet" ||
    wallet?.currency?.toLowerCase() !== "usd" ||
    !Number.isFinite(wallet.remaining_balance) ||
    wallet.remaining_balance <= 0 ||
    wallet.remaining_balance > 5 ||
    (wallet.auto_reload != null && wallet.auto_reload.enabled !== false)
  )
    throw new AvatarError("Comprueba el saldo prepagado en USD y la recarga automática antes de la prueba.");
  const file = await open(record, "wx", 0o600);
  try {
    await persist(file, digest, null);
    // https://developers.heygen.com/docs/reference/create-video
    // Turbo 1080p a tarifa normal (3 USD/min). Sin Fast, música, subtítulos,
    // marca personalizada, publicación ni petición de enlace para compartir.
    const result = await request<{ video_id: string }>("/videos", key, {
      nonce: "fisiofit-avatar-test-" + digest,
      body: {
        type: "avatar",
        avatar_id: avatar,
        voice_id: voice,
        script,
        title: "FisioFit · " + code,
        engine: { type: engine },
        service_tier: "default",
        aspect_ratio: "9:16",
        resolution: "1080p",
        output_format: "mp4",
      },
    });
    if (!isId(result.video_id) || result.video_id === key)
      throw new AvatarError("HeyGen no devolvió un identificador válido.");
    await persist(file, digest, result.video_id);
    return result.video_id;
  } finally {
    await file.close();
  }
}

async function retrieve(key: string, id: string, deadline: number) {
  // La concesión del proceso local dura doce minutos. Dejar margen para
  // descargar, montar y subir los dos archivos antes de su vencimiento.
  for (let poll = 0; poll < 38 && Date.now() < deadline; poll++) {
    if (poll) await wait(10_000);
    const video = await request<{ id: string; status: string; video_url?: string; duration?: number }>(
      "/videos/" + id,
      key,
    );
    if (video.id !== id) throw new AvatarError("No coincide el vídeo de HeyGen.");
    if (video.status === "completed") {
      if (
        !video.video_url ||
        (video.duration != null &&
          (!Number.isFinite(video.duration) || video.duration < 3 || video.duration > 75))
      )
        throw new AvatarError("El vídeo no tiene una descarga o duración válida.");
      return download(video.video_url);
    }
    if (!["pending", "waiting", "queued", "processing"].includes(video.status))
      throw new AvatarError("HeyGen no completó la prueba. Se conserva el identificador.");
  }
  throw new AvatarError("La prueba sigue pendiente en HeyGen. Se conserva el identificador.");
}

export async function makeAvatar({ code, hook, body, cta }: Input, key: string): Promise<Buffer> {
  try {
    const deadline = Date.now() + 390_000;
    const script = [hook, body, cta]
      .map((s) => s.trim())
      .join(" ")
      .replace(/\s+/gu, " ")
      .normalize("NFC");
    // Voz natural sin etiquetas de pausa, SSML, cadenas numéricas ni enlaces.
    // Es una limitación de texto. La duración exacta la calcula HeyGen.
    if (
      !/^[a-z0-9][a-z0-9_-]{0,79}$/i.test(code) ||
      !hook.trim() ||
      !body.trim() ||
      !cta.trim() ||
      script.length > 480 ||
      script.split(" ").length > 75 ||
      /[<>\[\]{}@]|https?:|www\.|\d{4}|\.{4}|\p{C}/iu.test(script)
    )
      throw new AvatarError("La prueba requiere un guion breve de texto plano.");
    if (!key || key.trim() !== key || /[\s\p{C}]/u.test(key))
      throw new AvatarError("Falta una clave de API válida.");
    const digest = createHash("sha256")
      .update(JSON.stringify([code, script]))
      .digest("hex");
    const id = (await previous(digest)) ?? (await createOnce(key, code, script, digest));
    return await retrieve(key, id, deadline);
  } catch (e) {
    // fetch, el servidor y JSON.parse pueden incluir datos de la petición.
    if (e instanceof AvatarError) throw e;
    throw new AvatarError("No se pudo recuperar el vídeo de HeyGen. No se reenvió la generación.");
  }
}
