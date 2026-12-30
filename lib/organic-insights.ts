import { metaConfig } from "./meta";
import { igKey } from "./trial-reels";

export type OrganicInsights = {
  reach: number | null;
  views: number | null;
  shares: number | null;
  saves: number | null;
  follows: number | null;
  comments: number | null;
  leads: number | null;
  permalink: string | null;
};

type Media = {
  id: string;
  owner?: { id?: string };
  media_product_type: string;
  comments_count?: number;
  permalink?: string;
  username?: string;
};
type Insight = {
  name: string;
  period?: string;
  values?: { value?: unknown }[];
  total_value?: { value?: unknown };
};
type CommentPage = {
  data: { text?: string; parent_id?: string; from?: { id?: string; username?: string } }[];
  paging?: { next?: string; cursors?: { after?: string } };
};
type ReadGraph = <T>(path: string, query: Record<string, string>) => Promise<T>;

function counter(value: unknown): number | null {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0 && value <= 1e10
    ? value
    : null;
}

// /comments solo lista comentarios principales. Los identificadores y textos
// se procesan en memoria y se devuelve únicamente el número de autores.
async function countAuthors(read: ReadGraph, media: Media, account: string, keyword: string) {
  const word = keyword.trim().normalize("NFKC").toLowerCase();
  if (!/^[\p{L}\p{N}_]{1,80}$/u.test(word)) return null;
  const authors = new Set<string>();
  const cursors = new Set<string>();
  let after = "";
  let seen = false;
  for (let page = 0; page < 20; page++) {
    const { data, paging } = await read<CommentPage>(media.id + "/comments", {
      fields: "text,from,parent_id",
      limit: "50",
      ...(after ? { after } : {}),
    });
    if (!Array.isArray(data)) return null;
    for (const comment of data) {
      if (comment?.parent_id) continue;
      if (typeof comment?.text !== "string") return null;
      seen = true;
      const words = comment.text
        .normalize("NFKC")
        .toLowerCase()
        .match(/[\p{L}\p{N}_]+/gu);
      if (!words?.includes(word)) continue;
      const author = comment.from?.id;
      if (typeof author !== "string" || !/^\d{1,30}$/.test(author)) return null;
      if (author === account || (media.username && comment.from?.username === media.username)) continue;
      authors.add(author);
    }
    if (paging != null && (typeof paging !== "object" || Array.isArray(paging))) return null;
    if (paging?.next == null) {
      // Una página vacía sin confirmación puede deberse a falta de permisos.
      return seen || media.comments_count === 0 ? authors.size : null;
    }
    // No seguimos la URL devuelta por Graph. Solo se usa el cursor en el mismo recurso.
    const cursor = paging.cursors?.after;
    if (
      typeof paging.next !== "string" ||
      !paging.next ||
      typeof cursor !== "string" ||
      !cursor ||
      cursor.length > 2048 ||
      cursors.has(cursor)
    )
      return null;
    cursors.add(cursor);
    after = cursor;
  }
  return null; // Un recuento parcial sesgaría la elección.
}

// El cron controla la ventana de 24 h. Instagram devuelve acumulados al consultar.
export async function readOrganicInsights(mediaId: string, keyword: string): Promise<OrganicInsights> {
  const { igUserId, token } = metaConfig();
  const version = process.env.META_GRAPH_VERSION || "v24.0";
  if (!/^\d{10,30}$/.test(mediaId)) throw new Error("ID de reel incorrecto.");
  if (!token.trim() || !/^\d{1,30}$/.test(igUserId) || !/^v\d+\.\d+$/.test(version))
    throw new Error("Revisa la configuración de Instagram.");

  const signal = AbortSignal.timeout(8000);
  const read: ReadGraph = async (path, query) => {
    try {
      const url = new URL("https://graph.facebook.com/" + version + "/" + path);
      url.search = new URLSearchParams(query).toString();
      const response = await fetch(url, {
        cache: "no-store",
        redirect: "error",
        headers: { Authorization: "Bearer " + token },
        signal,
      });
      if (!response.ok) throw new Error();
      const result = await response.json();
      if (!result || result.error) throw new Error();
      return result;
    } catch {
      throw new Error("No se pudo consultar Instagram.");
    }
  };

  const fields = "id,media_product_type,comments_count,permalink,username";
  const media = await read<Media>(mediaId, { fields: fields + ",owner" });
  if (media.id !== mediaId || media.media_product_type !== "REELS")
    throw new Error("No se pudo verificar el reel.");
  let own = media.owner?.id === igUserId;
  if (!media.owner?.id) {
    const recent = await read<{ data: Media[] }>(igUserId + "/media", { fields: "id", limit: "50" });
    own = Array.isArray(recent.data) && recent.data.some((item) => item?.id === mediaId);
  }
  if (!own) throw new Error("No se pudo verificar el reel en la cuenta conectada.");

  async function metrics(metric: string): Promise<Insight[]> {
    const response = await read<{ data: Insight[] }>(mediaId + "/insights", { metric });
    return Array.isArray(response.data) ? response.data : [];
  }
  // Meta puede denegar «follows» o la lectura de comentarios de forma independiente.
  const [core, followerData, leads] = await Promise.all([
    metrics("reach,views,shares,saved").catch(() => []),
    metrics("follows").catch(() => []),
    countAuthors(read, media, igUserId, keyword).catch(() => null),
  ]);
  function metric(name: string) {
    const data = name === "follows" ? followerData : core;
    const item = data.find((i) => i?.name === name && (!i.period || i.period === "lifetime"));
    return counter(item?.values?.[0]?.value ?? item?.total_value?.value);
  }
  const key = typeof media.permalink === "string" ? igKey(media.permalink) : "";
  return {
    reach: metric("reach"),
    views: metric("views"),
    shares: metric("shares"),
    saves: metric("saved"),
    follows: metric("follows"),
    comments: counter(media.comments_count),
    leads,
    permalink: key.startsWith("slug:") ? "https://www.instagram.com/reel/" + key.slice(5) + "/" : null,
  };
}
