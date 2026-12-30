import { metaConfig } from "./meta";
import { igKey } from "./trial-reels";

export type FeedItem = { media: string; link: string; caption: string; due: Date };
type Row = {
  id?: string;
  username?: string;
  owner?: { id?: string };
  media_product_type?: string;
  permalink?: string;
  timestamp?: string;
  caption?: string;
};
export type Feed = { entries: FeedItem[]; unavailable: boolean };

// No rescatamos publicaciones anteriores a la puesta en marcha del piloto.
const start = Date.parse("2026-12-30T10:40:00Z");
export function ownPosts(rows: Row[], owner: string, now: Date): FeedItem[] {
  const entries: FeedItem[] = [];
  for (const row of rows) {
    if (
      row?.username?.toLowerCase() !== "fisiofitcross" ||
      !owner ||
      row.owner?.id !== owner ||
      !["FEED", "REELS"].includes(row.media_product_type || "") ||
      !row.id ||
      !igKey(row.id).startsWith("id:") ||
      !row.permalink ||
      !igKey(row.permalink).startsWith("slug:") ||
      !/^https:\/\/(?:www\.)?instagram\.com\/(?:fisiofitcross\/)?(?:p|reels?)\//i.test(row.permalink)
    )
      continue;
    const due = new Date(row.timestamp || "");
    if (!Number.isFinite(+due) || +due < Math.max(start, +now - 14 * 86400000) || due > now) continue;
    entries.push({
      media: row.id,
      link: row.permalink.split(/[?#]/)[0],
      caption: typeof row.caption === "string" ? row.caption.trim() : "",
      due,
    });
  }
  return entries;
}
export async function readFeed(now = new Date()): Promise<Feed> {
  const { token, igUserId } = metaConfig();
  const version = process.env.META_GRAPH_VERSION || "v27.0";
  const failed = { entries: [], unavailable: true };
  if (!token || !/^\d{10,30}$/.test(igUserId) || !/^v\d+\.\d+$/.test(version)) return failed;
  try {
    const url = new URL("https://graph.facebook.com/" + version + "/" + igUserId + "/media");
    url.search = new URLSearchParams({
      fields: "id,username,owner,media_product_type,permalink,timestamp,caption",
      limit: "50",
    }).toString();
    const res = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(4200),
    });
    if (!res.ok) return failed;
    const data = await res.json();
    if (
      data.error ||
      !Array.isArray(data.data) ||
      (data.data.length &&
        !data.data.some(
          (row: Row) => row.owner?.id === igUserId && row.username?.toLowerCase() === "fisiofitcross",
        ))
    )
      return failed;
    return { entries: ownPosts(data.data, igUserId, now), unavailable: false };
  } catch {
    return failed;
  }
}
