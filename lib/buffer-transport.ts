// Servidor. Buffer no admite las URLs privadas de Vercel Blob.
// https://developers.buffer.com/guides/{hosting-media,posts-and-scheduling,error-handling}.html
import { z } from "zod";
import { inspectFile, keyPattern } from "./organic-storage";

export type Network = "tiktok" | "youtube";
type Scheduling = "automatic" | "notification";
export type Channel = {
  id: string;
  org: string;
  service: Network;
  name: string;
  blocked: boolean;
  hasActiveMemberDevice?: boolean;
};
export type RemotePost = {
  id: string;
  channelId: string;
  status: string;
  dueAt: string | null;
  externalLink: string | null;
  schedulingType?: Scheduling;
  notificationStatus?: "notified" | "markedAsPublished" | null;
};
type Plan = {
  channel: Channel;
  asset: string;
  dueAt: string;
  text: string;
  title: string;
  ai: boolean;
  promo: boolean;
  schedulingType?: Scheduling;
};

export class BufferError extends Error {
  constructor(
    message: string,
    readonly uncertain = false,
  ) {
    super(message);
    this.name = "BufferError";
  }
}
const missing = "Buffer no encontró la publicación. Revisa la cola del canal.";
const denied = "Revisa la clave de Buffer, sus permisos y el acceso al canal.";
const unavailable = "No se pudo consultar Buffer. Vuelve a intentarlo más tarde.";
const limited = "Se ha alcanzado el límite de solicitudes de Buffer. Espera antes de volver a intentarlo.";
const ambiguous = "Buffer no confirmó la operación. Revisa la cola antes de repetirla.";
const assetProblem = "Buffer no pudo procesar el vídeo. Revisa el formato y los permisos de archivos.";
const id = z.string().regex(/^[A-Za-z0-9_-]{1,128}$/);

function auth(key: string) {
  if (!/^[\x21-\x7e]{1,4096}$/.test(key)) throw new BufferError(denied);
  return { Authorization: "Bearer " + key };
}

// No reenviar mensajes, cuerpos ni excepciones del proveedor al cliente.
// Una mutación con resultado incierto nunca se debe reintentar a ciegas.
export async function graph<T>(key: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const write = /\bmutation\b/.test(query);
  try {
    const response = await fetch("https://api.buffer.com", {
      method: "POST",
      headers: { ...auth(key), "Content-Type": "application/json" },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(20000),
      redirect: "error",
      cache: "no-store",
    });
    if (response.status === 401 || response.status === 403) throw new BufferError(denied);
    if (response.status === 429) throw new BufferError(limited);
    if (!response.ok) throw new BufferError(write ? ambiguous : unavailable, write);
    const json: { data?: T; errors?: Array<{ extensions?: { code?: string } }> } = await response.json();
    if (json.errors?.length) {
      // Una respuesta parcial puede incluir una mutación ya confirmada por Buffer.
      if (write && json.data) throw new BufferError(ambiguous, true);
      switch (json.errors[0]?.extensions?.code) {
        case "UNAUTHORIZED":
        case "FORBIDDEN":
          throw new BufferError(denied);
        case "RATE_LIMIT_EXCEEDED":
          throw new BufferError(limited);
        case "NOT_FOUND":
          throw new BufferError(missing);
        case "GRAPHQL_VALIDATION_FAILED":
        case "BAD_USER_INPUT":
          throw new BufferError("Buffer rechazó la solicitud. Comprueba los campos y la configuración.");
        default:
          throw new BufferError(write ? ambiguous : unavailable, write);
      }
    }
    if (!json.data || typeof json.data !== "object")
      throw new BufferError(write ? ambiguous : unavailable, write);
    return json.data;
  } catch (e) {
    if (e instanceof BufferError) throw e;
    throw new BufferError(write ? ambiguous : unavailable, write);
  }
}

const orgs = z.object({ account: z.object({ organizations: z.array(z.object({ id })) }) });
const channels = z.object({
  channels: z.array(
    z.object({
      id,
      service: z.string(),
      name: z.string(),
      displayName: z.string().nullable(),
      isLocked: z.boolean(),
      isDisconnected: z.boolean(),
      isQueuePaused: z.boolean(),
      hasActiveMemberDevice: z.boolean(),
      allowedActions: z.array(z.string()),
    }),
  ),
});

export async function listChannels(key: string): Promise<Channel[]> {
  const account = orgs.safeParse(
    await graph<unknown>(key, "query Orgs { account { organizations { id } } }", {}),
  );
  if (!account.success) throw new BufferError(unavailable);
  const items: Channel[] = [];
  for (const { id: org } of account.data.account.organizations) {
    const result = channels.safeParse(
      await graph<unknown>(
        key,
        `query Channels($org: OrganizationId!) {
      channels(input:{organizationId:$org}) {
        id service name displayName isLocked isDisconnected isQueuePaused hasActiveMemberDevice allowedActions
      }
    }`,
        { org },
      ),
    );
    if (!result.success) throw new BufferError(unavailable);
    for (const c of result.data.channels) {
      if (c.service !== "tiktok" && c.service !== "youtube") continue;
      items.push({
        id: c.id,
        org,
        service: c.service,
        name: c.name || c.displayName || c.id,
        blocked:
          c.isLocked || c.isDisconnected || c.isQueuePaused || !c.allowedActions.includes("scheduleUpdates"),
        hasActiveMemberDevice: c.hasActiveMemberDevice,
      });
    }
  }
  return items;
}

const uploads = "https://uploads.buffer.com/uploads";
const uploadResult = z.object({
  id,
  status: z.literal("ready"),
  type: z.literal("video"),
  video: z.object({
    durationMs: z.number().positive(),
    width: z.number().int().positive(),
    height: z.number().int().positive(),
  }),
});
const b64 = (s: string) => Buffer.from(s, "utf8").toString("base64");
const chunkSize = 48 * 1024 * 1024;

export async function uploadVideo(
  key: string,
  org: string,
  file: string,
): Promise<{ id: string; durationMs: number; width: number; height: number }> {
  if (!id.safeParse(org).success || !keyPattern.test(file) || !file.endsWith(".mp4"))
    throw new BufferError("Selecciona el MP4 del reel orgánico.");
  const headers = { ...auth(key), "Tus-Resumable": "1.0.0" };
  let data: ArrayBuffer;
  try {
    const { url, token } = await inspectFile(file);
    const source = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(35000),
    });
    if (source.status !== 200 || source.headers.get("content-type")?.split(";")[0] !== "video/mp4")
      throw Error();
    data = await source.arrayBuffer();
    if (!data.byteLength || data.byteLength > 150_000_000) throw Error();
  } catch {
    throw new BufferError("No se pudo leer el MP4 privado. Revisa el archivo en la ficha.");
  }
  const contentType = { "Content-Type": "application/offset+octet-stream" };
  const signal = AbortSignal.timeout(95000);
  const send = async (url: string, init: RequestInit, expected: number) => {
    const r = await fetch(url, { ...init, signal, redirect: "error", cache: "no-store" });
    if (r.status === 401 || r.status === 403) throw new BufferError(denied);
    if (r.status === 429) throw new BufferError(limited);
    if (r.status !== expected) throw new BufferError(assetProblem);
    return r;
  };
  try {
    const size = data.byteLength,
      split = size > 100 * 1024 * 1024;
    let r = await send(
      uploads,
      {
        method: "POST",
        headers: {
          ...headers,
          "Upload-Length": String(size),
          "Upload-Metadata": "filename " + b64("reel.mp4") + ",organizationId " + b64(org),
          ...(!split && contentType),
        },
        body: split ? undefined : data,
      },
      201,
    );
    if (split) {
      const location = r.headers.get("Location");
      if (!location) throw new BufferError(assetProblem);
      const target = new URL(location, uploads);
      if (
        target.origin !== new URL(uploads).origin ||
        !target.pathname.startsWith("/uploads/") ||
        target.username ||
        target.password
      )
        throw new BufferError(assetProblem);
      for (let offset = 0; offset < size; offset += chunkSize) {
        const end = Math.min(size, offset + chunkSize);
        r = await send(
          target.href,
          {
            method: "PATCH",
            headers: { ...headers, ...contentType, "Upload-Offset": String(offset) },
            body: new Uint8Array(data, offset, end - offset),
          },
          end === size ? 200 : 204,
        );
        if (end !== size && Number(r.headers.get("Upload-Offset")) !== end)
          throw new BufferError(assetProblem);
      }
    }
    const result = uploadResult.safeParse(await r.json());
    if (!result.success) throw new BufferError(assetProblem);
    return { id: result.data.id, ...result.data.video };
  } catch (e) {
    if (e instanceof BufferError) throw e;
    throw new BufferError(assetProblem);
  }
}

const selection = "id channelId channelService status dueAt externalLink schedulingType notificationStatus";
const postSchema = z.object({
  id,
  channelId: id,
  channelService: z.enum(["youtube", "tiktok"]),
  status: z.enum(["draft", "needs_approval", "scheduled", "sending", "sent", "error"]),
  dueAt: z
    .string()
    .refine((v) => Number.isFinite(Date.parse(v)))
    .nullable(),
  externalLink: z.string().nullable(),
  schedulingType: z.enum(["notification", "automatic"]).nullable(),
  notificationStatus: z.enum(["notified", "markedAsPublished"]).nullable(),
});

function publicLink(value: string | null, service: Network) {
  if (!value) return null;
  try {
    const url = new URL(value);
    const hosts = service === "youtube" ? ["youtube.com", "youtu.be"] : ["tiktok.com"];
    if (
      url.protocol === "https:" &&
      !url.port &&
      !url.username &&
      !url.password &&
      hosts.some((h) => url.hostname === h || url.hostname.endsWith("." + h))
    )
      return url.href;
  } catch {}
  return null;
}

function readPost(value: unknown, channel: Channel, expectedId?: string): RemotePost {
  const result = postSchema.safeParse(value);
  if (
    !result.success ||
    result.data.channelId !== channel.id ||
    result.data.channelService !== channel.service ||
    (expectedId !== undefined && expectedId !== result.data.id)
  )
    throw new BufferError(
      expectedId === undefined ? ambiguous : "No se pudo verificar el canal de la publicación.",
      expectedId === undefined,
    );
  const { channelService, externalLink, schedulingType, ...post } = result.data;
  return {
    ...post,
    externalLink: publicLink(externalLink, channelService),
    schedulingType: schedulingType ?? undefined,
  };
}

type MutationResult = { __typename: string; post?: unknown; id?: string };

export async function schedulePost(key: string, p: Plan): Promise<RemotePost> {
  const { channel, asset, text, title, ai, promo } = p;
  // El plan gratuito de Buffer requiere aviso móvil para Shorts. Solo programar
  // el envío automático de YouTube si se ha elegido expresamente ese modo.
  const schedulingType = p.schedulingType ?? (channel.service === "youtube" ? "notification" : "automatic");
  if (
    channel.blocked ||
    !id.safeParse(channel.id).success ||
    !id.safeParse(asset).success ||
    !["tiktok", "youtube"].includes(channel.service)
  )
    throw new BufferError("Comprueba el canal y el vídeo de Buffer.");
  if (schedulingType === "notification" && !channel.hasActiveMemberDevice)
    throw new BufferError("Activa las notificaciones de la app móvil de Buffer antes de programar.");
  if (!Number.isFinite(Date.parse(p.dueAt)) || Date.parse(p.dueAt) <= Date.now())
    throw new BufferError("Elige una fecha futura.");
  const youtube = channel.service === "youtube";
  if (youtube && (!title.trim() || title.length > 100 || text.length > 5000 || /[<>]/.test(title + text)))
    throw new BufferError(
      "Revisa el título de YouTube (1 a 100 caracteres) y la descripción (hasta 5.000). Evita < y >.",
    );
  if (!youtube && text.length > 2200)
    throw new BufferError("El texto de TikTok admite hasta 2.200 caracteres.");
  if (!youtube && (text.match(/(?:^|\s)#[\p{L}\p{M}\p{N}_]+/gu)?.length ?? 0) > 5)
    throw new BufferError("TikTok admite hasta cinco hashtags por publicación.");
  const input = {
    channelId: channel.id,
    mode: "customScheduled",
    schedulingType,
    dueAt: new Date(p.dueAt).toISOString(),
    text,
    needsApproval: false,
    assets: [{ video: { id: asset } }],
    metadata: youtube
      ? {
          youtube: {
            type: "short",
            title: title.trim(),
            categoryId: "17",
            privacy: "public",
            madeForKids: false,
            isAiGenerated: ai,
          },
        }
      : { tiktok: { isBrandOrganic: promo, isBrandedContent: false, isAiGenerated: ai } },
  };
  const { createPost: r } = await graph<{ createPost: MutationResult }>(
    key,
    `mutation Schedule($input: CreatePostInput!){
    createPost(input:$input){ __typename ... on PostActionSuccess { post { ${selection} } } ... on MutationError {message} }
  }`,
    { input },
  );
  switch (r?.__typename) {
    case "LimitReachedError":
      throw new BufferError("Buffer alcanzó el límite de publicaciones. Revisa la cola del canal.");
    case "InvalidInputError":
      throw new BufferError(
        youtube && schedulingType === "automatic"
          ? "Buffer rechazó el Short. Revisa el vídeo, la fecha y si el plan permite envío automático."
          : "Buffer rechazó la publicación. Revisa el vídeo, el texto y la fecha.",
      );
    case "UnauthorizedError":
      throw new BufferError(denied);
    case "NotFoundError":
      throw new BufferError("Buffer no encontró el canal o el vídeo.");
    case "PostActionSuccess": {
      const post = readPost(r.post, channel);
      if (
        post.schedulingType !== schedulingType ||
        !post.dueAt ||
        Date.parse(post.dueAt) !== Date.parse(input.dueAt)
      )
        throw new BufferError(ambiguous, true);
      return post;
    }
    default:
      throw new BufferError(ambiguous, true);
  }
}

export async function getPost(key: string, channel: Channel, postId: string): Promise<RemotePost | null> {
  if (!id.safeParse(postId).success) throw new BufferError("Identificador de publicación inválido.");
  try {
    const { post } = await graph<{ post: unknown }>(
      key,
      `query ReadPost($id:PostId!){
      post(input:{id:$id}) { ${selection} }
    }`,
      { id: postId },
    );
    return post === null ? null : readPost(post, channel, postId);
  } catch (e) {
    if (e instanceof BufferError && e.message === missing) return null;
    throw e;
  }
}

export async function cancelPost(key: string, channel: Channel, postId: string): Promise<void> {
  // La mutación solo toma un id. Comprobar canal y estado justo antes de ejecutarla.
  const current = await getPost(key, channel, postId);
  if (!current || !["draft", "needs_approval", "scheduled"].includes(current.status))
    throw new BufferError("No se puede confirmar la cancelación. Revisa el estado en Buffer.");
  const { deletePost: r } = await graph<{ deletePost: MutationResult }>(
    key,
    `mutation Cancel($id:PostId!){
    deletePost(input:{id:$id}){ __typename ... on DeletePostSuccess {id} ... on MutationError {message} }
  }`,
    { id: postId },
  );
  if (r?.__typename !== "DeletePostSuccess" || r.id !== postId) throw new BufferError(ambiguous, true);
}
