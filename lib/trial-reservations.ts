import {organicReservations} from "./organic-trials";
import { metaConfig, type MetaPost } from "@/lib/meta";
import { prisma } from "@/lib/prisma";
import { igKey } from "./trial-reels";

type Post = Pick<MetaPost, "id" | "permalink" | "timestamp" | "mediaType">;
type Reservation = { mediaId: string | null; mediaKey: string | null; published: Date | null };

const mediaTypes: Record<string, string> = {
  reel: "VIDEO",
  carousel: "CAROUSEL_ALBUM",
  infographic: "IMAGE",
  image: "IMAGE",
};

// El calendario almacena fechas civiles en UTC. El instante de Instagram se
// convierte al día de publicación en Madrid antes de comparar ambos.
export function feedDay(start: Date, dayOfWeek: number) {
  const d = new Date(start);
  d.setUTCDate(d.getUTCDate() + dayOfWeek - 1);
  return d.toISOString().slice(0, 10);
}

const madrid = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" });
export function matchesFeedPost(m: Post, day: string, format: string) {
  const time = Date.parse(m.timestamp);
  return mediaTypes[format] === m.mediaType && Number.isFinite(time) && madrid.format(time) === day;
}

export function trialReservations(rows: Reservation[]) {
  const ids = new Set(rows.map((t) => t.mediaId).filter(Boolean));
  const keys = new Set(rows.map((t) => t.mediaKey).filter(Boolean));
  const unlinked = rows.flatMap((t) =>
    !t.mediaKey && !t.mediaId && t.published ? [t.published.getTime()] : [],
  );
  const pendingLink = rows.some((t) => !t.mediaId && t.mediaKey?.startsWith("slug:"));

  function byId(id: string) {
    return ids.has(id) || keys.has("id:" + id);
  }

  function reserved(post: Post, automatic = true) {
    if (byId(post.id) || keys.has(igKey(post.permalink || ""))) return true;
    if (post.mediaType !== "VIDEO") return false;
    if (pendingLink && !igKey(post.permalink || "")) return true;
    // Mientras falte el enlace, evita adjudicar al feed un ensayo por fecha.
    // Para una selección explícita se aplica el mismo margen de 15 minutos
    // que al verificar la hora del ensayo en Instagram.
    const margin = automatic ? 86400000 : 15 * 60000;
    return unlinked.some((time) => Math.abs(time - Date.parse(post.timestamp)) <= margin);
  }

  // Los vínculos manuales y los antiguos pueden llegar solo con ID. Solicita
  // el permalink a Meta únicamente si hay ensayos aún sin ID para contrastar.
  async function reservedId(id: string) {
    if (byId(id)) return true;
    if (!pendingLink && !unlinked.length) return false;
    const { token } = metaConfig();
    const version = process.env.META_GRAPH_VERSION || "v24.0";
    if (!token || !/^\d{10,30}$/.test(id) || !/^v\d+\.\d+$/.test(version)) return true;
    const res = await fetch(
      `https://graph.facebook.com/${version}/${id}?fields=id,permalink,media_type,timestamp`,
      {
        headers: { Authorization: `Bearer ${token}` },
        cache: "no-store",
        redirect: "error",
        signal: AbortSignal.timeout(4500),
      },
    );
    if (!res.ok) throw new Error("No se pudo comprobar el reel en Instagram.");
    const m = await res.json();
    if (m.id !== id || !m.media_type || !Number.isFinite(Date.parse(m.timestamp))) return true;
    return reserved({ id, permalink: m.permalink, timestamp: m.timestamp, mediaType: m.media_type }, false);
  }
  return { reserved, reservedId };
}

export async function loadTrialReservations() {
  const rows = await prisma.trialReel.findMany({
    where: { OR: [{ mediaId: { not: null } }, { mediaKey: { not: null } }, { published: { not: null } }] },
    select: { mediaId: true, mediaKey: true, published: true },
  });
  const organic = await prisma.organicTrial.findMany({
    where: { approvedAt: { not: null } }, select: {payload: true}
  }).catch(error => { if (error.code === "P2021") return []; throw error; });
  return trialReservations([...rows, ...organic.flatMap(row => organicReservations(JSON.parse(row.payload)))]);
}
