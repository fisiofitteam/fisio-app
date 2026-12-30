// YouTube Data API v3. Consultas de lectura separadas de la única escritura.
// https://developers.google.com/youtube/v3/docs/commentThreads/list
// https://developers.google.com/youtube/v3/docs/comments/insert
import { createHash } from "node:crypto";

export type YComment = {
  id: string;
  text: string;
  author: string;
  url: string;
  publishedAt: string;
  version: string;
  videoId: string;
  threadId?: string;
};
type Comment = {
  id: string;
  snippet: {
    authorChannelId?: { value?: string };
    authorDisplayName?: string;
    channelId?: string;
    videoId?: string;
    postId?: string;
    parentId?: string;
    moderationStatus?: string;
    textDisplay?: string;
    publishedAt?: string;
    updatedAt?: string;
  };
};
type Thread = {
  id: string;
  snippet: {
    channelId: string;
    videoId: string;
    postId?: string;
    isPublic: boolean;
    canReply: boolean;
    topLevelComment: Comment;
    totalReplyCount: number;
  };
  replies?: { comments?: Comment[] };
};
type Video = { id: string; snippet?: { channelId: string }; status?: { privacyStatus: string } };
type Page<T> = { items: T[]; nextPageToken?: string };
type Params = Record<string, string>;
const validComment = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9._-]{1,256}$/.test(value);
const validVideo = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9_-]{11}$/.test(value);
const validChannel = (value: unknown): value is string =>
  typeof value === "string" && /^UC[A-Za-z0-9_-]{22}$/.test(value);
const unavailable = "No se ha podido consultar YouTube. Revisa la conexión del canal.";
const uncertain =
  "YouTube no ha confirmado la respuesta. Comprueba el comentario en YouTube Studio antes de responder.";
const changed = "El comentario ha cambiado, ya se respondió o no admite respuesta pública.";
const permissions =
  "Vuelve a conectar el canal de YouTube y permite gestionar los comentarios (youtube.force-ssl).";

function apiFailure(status: number, body: unknown, write: boolean) {
  const error = (body as { error?: { errors?: { reason?: string }[]; details?: { reason?: string }[] } })
    ?.error;
  const reasons = [error?.errors?.[0]?.reason, error?.details?.[0]?.reason];
  if (reasons.includes("SERVICE_DISABLED") || reasons.includes("accessNotConfigured"))
    return new Error("Habilita YouTube Data API v3 en el proyecto de Google Cloud de FisioFit.");
  if (
    status === 429 ||
    reasons.some(
      (x) =>
        x &&
        ["quotaExceeded", "dailyLimitExceeded", "rateLimitExceeded", "userRateLimitExceeded"].includes(x),
    )
  )
    return new Error("YouTube ha alcanzado el límite de solicitudes.");
  if (status === 404 || reasons.includes("commentsDisabled") || reasons.includes("operationNotSupported"))
    return new Error(changed);
  if (status === 401 || status === 403 || reasons.includes("ACCESS_TOKEN_SCOPE_INSUFFICIENT"))
    return new Error(permissions);
  return new Error(write ? uncertain : unavailable);
}

async function request<T>(
  token: string,
  resource: "commentThreads" | "comments" | "videos" | "channels",
  params: Params,
  reply?: { parentId: string; textOriginal: string },
): Promise<T> {
  const url = "https://youtube.googleapis.com/youtube/v3/" + resource + "?" + new URLSearchParams(params);
  if (!token || /[\s\x00-\x1f]/.test(token)) throw new Error(permissions);
  let response: Response, data: unknown;
  try {
    response = await fetch(url, {
      method: reply ? "POST" : "GET",
      headers: { Authorization: "Bearer " + token, ...(reply ? { "Content-Type": "application/json" } : {}) },
      body: reply ? JSON.stringify({ snippet: reply }) : undefined,
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    data = await response.json().catch(() => null);
  } catch {
    throw new Error(reply ? uncertain : unavailable);
  }
  if (!response.ok) throw apiFailure(response.status, data, !!reply);
  if (!data || typeof data !== "object" || "error" in data) throw new Error(reply ? uncertain : unavailable);
  return data as T;
}
async function page<T>(
  token: string,
  resource: "commentThreads" | "comments" | "videos" | "channels",
  params: Params,
) {
  const data = await request<Page<T>>(token, resource, params);
  if (!Array.isArray(data.items)) throw new Error(unavailable);
  return data;
}

const replyFields = "id,snippet(parentId,authorChannelId/value)";
const threadParams = {
  part: "snippet,replies",
  textFormat: "plainText",
  fields:
    "nextPageToken,items(id,snippet(channelId,videoId,isPublic,canReply,totalReplyCount,topLevelComment(id,snippet(channelId,videoId,parentId,authorChannelId/value,authorDisplayName,moderationStatus,textDisplay,publishedAt,updatedAt))),replies/comments(" +
    replyFields +
    "))",
};
function candidate(t: Thread, channelId: string, since: number): YComment | null {
  const s = t?.snippet,
    top = s?.topLevelComment,
    comment = top?.snippet,
    author = comment?.authorChannelId?.value;
  if (
    !validComment(t?.id) ||
    !validComment(top?.id) ||
    !validChannel(author) ||
    author === channelId ||
    s?.channelId !== channelId ||
    !validVideo(s.videoId) ||
    s.isPublic !== true ||
    s.canReply !== true ||
    s.postId ||
    !Number.isInteger(s.totalReplyCount) ||
    s.totalReplyCount < 0 ||
    comment?.channelId !== channelId ||
    comment.videoId !== s.videoId ||
    comment.parentId ||
    comment.postId ||
    (comment.moderationStatus !== undefined && comment.moderationStatus !== "published") ||
    typeof comment.textDisplay !== "string" ||
    !comment.textDisplay.trim() ||
    typeof comment.publishedAt !== "string" ||
    !(Date.parse(comment.publishedAt) > since) ||
    Date.parse(comment.publishedAt) > Date.now()
  )
    return null;
  const text = comment.textDisplay,
    publishedAt = comment.publishedAt,
    videoId = s.videoId;
  const version = createHash("sha256")
    .update(JSON.stringify([channelId, t.id, top.id, videoId, author, text, publishedAt, comment.updatedAt]))
    .digest("hex");
  return {
    id: top.id,
    videoId,
    threadId: t.id,
    author: comment.authorDisplayName || author,
    text,
    publishedAt,
    version,
    url: "https://www.youtube.com/watch?v=" + videoId + "&lc=" + encodeURIComponent(top.id),
  };
}

async function publicVideos(token: string, channelId: string, ids: string[]) {
  const result = new Set<string>();
  const unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 50) {
    const videos = await page<Video>(token, "videos", {
      part: "snippet,status",
      id: unique.slice(i, i + 50).join(","),
      fields: "items(id,snippet/channelId,status/privacyStatus)",
    });
    for (const video of videos.items)
      if (video?.snippet?.channelId === channelId && video.status?.privacyStatus === "public")
        result.add(video.id);
  }
  return result;
}
function otherAuthors(replies: Comment[], channelId: string, parentId: string) {
  return replies.every(
    (r) =>
      validComment(r?.id) &&
      r.snippet?.parentId === parentId &&
      validChannel(r.snippet?.authorChannelId?.value) &&
      r.snippet.authorChannelId.value !== channelId,
  );
}
// commentThreads puede traer solo cinco respuestas. Si no se puede revisar todo
// el hilo en una lectura acotada, se deja para revisión personal en Studio.
async function noOwnReply(token: string, channelId: string, parentId: string, total: number) {
  if (total > 100) return false;
  const replies = await page<Comment>(token, "comments", {
    part: "snippet",
    parentId,
    maxResults: "100",
    fields: "nextPageToken,items(" + replyFields + ")",
  });
  return (
    !replies.nextPageToken &&
    new Set(replies.items.map((r) => r?.id)).size >= total &&
    otherAuthors(replies.items, channelId, parentId)
  );
}
export async function youtubeNew(token: string, channelId: string, since: Date): Promise<YComment[]> {
  if (!validChannel(channelId) || !Number.isFinite(since.getTime())) throw new Error(unavailable);
  const pool = new Map<string, { c: YComment; t: Thread }>();
  let cursor: string | undefined;
  for (let i = 0; i < 2; i++) {
    const result: Page<Thread> = await page<Thread>(token, "commentThreads", {
      ...threadParams,
      allThreadsRelatedToChannelId: channelId,
      moderationStatus: "published",
      order: "time",
      maxResults: "100",
      ...(cursor ? { pageToken: cursor } : {}),
    });
    for (const t of result.items) {
      const c = candidate(t, channelId, since.getTime());
      if (!c) continue;
      if (!otherAuthors(t.replies?.comments || [], channelId, c.id)) continue;
      pool.set(c.id, { c, t });
    }
    cursor = result.nextPageToken;
    if (
      !cursor ||
      result.items.length === 0 ||
      result.items.every(
        (t) => Date.parse(t?.snippet?.topLevelComment?.snippet?.publishedAt || "") <= since.getTime(),
      )
    )
      break;
  }
  const videos = await publicVideos(
    token,
    channelId,
    Array.from(pool.values(), (v) => v.c.videoId),
  );
  const output: YComment[] = [];
  let extra = 0;
  for (const { c, t } of pool.values()) {
    if (!videos.has(c.videoId)) continue;
    const n = t.snippet.totalReplyCount;
    if (
      new Set(t.replies?.comments?.map((r) => r.id)).size !== n &&
      (n > 100 || extra++ >= 5 || !(await noOwnReply(token, channelId, c.id, n)))
    )
      continue;
    output.push(c);
  }
  return output;
}

export async function youtubeReply(
  token: string,
  channelId: string,
  c: YComment,
  text: string,
  beforeSend: () => Promise<boolean>,
): Promise<void> {
  const threadId = c.threadId || c.id;
  if (
    !validChannel(channelId) ||
    !validVideo(c.videoId) ||
    !validComment(c.id) ||
    !validComment(threadId) ||
    !text.trim() ||
    text.length > 500 ||
    /[\x00-\x1f\x7f]/.test(text)
  )
    throw new Error(changed);
  // No mezclar la identidad del canal conectado con la del vídeo o el hilo.
  const mine = await page<{ id: string }>(token, "channels", {
    part: "id",
    mine: "true",
    fields: "nextPageToken,items/id",
  });
  if (mine.nextPageToken || mine.items.length !== 1 || mine.items[0]?.id !== channelId)
    throw new Error(permissions);
  const videos = await publicVideos(token, channelId, [c.videoId]);
  if (!videos.has(c.videoId)) throw new Error(changed);
  const { items } = await page<Thread>(token, "commentThreads", { ...threadParams, id: threadId });
  const t = items[0],
    fresh = t && candidate(t, channelId, 0);
  if (
    items.length !== 1 ||
    !fresh ||
    fresh.id !== c.id ||
    fresh.videoId !== c.videoId ||
    fresh.text !== c.text ||
    fresh.version !== c.version ||
    fresh.publishedAt !== c.publishedAt ||
    !otherAuthors(t.replies?.comments || [], channelId, c.id) ||
    !(await noOwnReply(token, channelId, c.id, t.snippet.totalReplyCount))
  )
    throw new Error(changed);
  if (!(await beforeSend())) throw new Error("La respuesta se ha detenido antes del envío.");
  const result = await request<Comment>(
    token,
    "comments",
    { part: "snippet", fields: "id,snippet(parentId,authorChannelId/value)" },
    { parentId: c.id, textOriginal: text },
  );
  if (
    !validComment(result.id) ||
    result.snippet?.parentId !== c.id ||
    result.snippet?.authorChannelId?.value !== channelId
  )
    throw new Error(uncertain);
}
