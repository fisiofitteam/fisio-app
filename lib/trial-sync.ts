import type { TrialReel } from "@prisma/client";
import { metaConfig } from "@/lib/meta";
import { prisma } from "@/lib/prisma";
import { igKey, type Variant } from "./trial-reels";

const hour = 3600000;
const tolerance = 15 * 60000; // La ficha se rellena en minutos. Meta devuelve segundos.
const width = 3 * hour;
const cuts = [
  { hours: 24, fields: ["views"] },
  { hours: 72, fields: ["shares", "saves", "reach72", "follows"] },
  { hours: 168, fields: ["reach"] },
] as const;
type Field = (typeof cuts)[number]["fields"][number];
const metric: Record<Field, string> = {
  views: "views",
  shares: "shares",
  saves: "saved",
  reach72: "reach",
  follows: "follows",
  reach: "reach",
};
const mediaFields = "id,permalink,media_product_type,timestamp";
const numeric = /^\d{10,30}$/;

type Media = {
  id: string;
  permalink?: string;
  media_product_type: string;
  timestamp: string;
  owner?: { id?: string };
};
type Insight = {
  name: string;
  period?: string;
  values?: { value?: unknown }[];
  total_value?: { value?: unknown };
};

// Las fechas de la ficha solo reducen la consulta. Para importar manda la de Meta.
export function publicationRanges(now: number) {
  return cuts.map(({ hours }) => ({
    published: {
      gt: new Date(now - hours * hour - width - tolerance),
      lte: new Date(now - hours * hour + tolerance),
    },
  }));
}

function missing(v: Variant, timestamp: number, now: number, margin = 0): Field[] {
  const age = now - timestamp;
  const cut = cuts.find((c) => age >= c.hours * hour - margin && age < c.hours * hour + width + margin);
  return cut ? cut.fields.filter((field) => v.m[field] === undefined) : [];
}

export function needsTrialCapture(row: TrialReel, now: number): boolean {
  if (!row.published || row.status !== "Publicado" || !row.mediaKey) return false;
  return missing(JSON.parse(row.payload), row.published.getTime(), now, tolerance).length > 0;
}

// El cliente general de métricas convierte valores ausentes en cero. En los
// cortes de Trial hay que conservar la distinción entre cero, pendiente y N/D.
async function graph<T>(path: string, query: Record<string, string>, token: string): Promise<T> {
  const version = process.env.META_GRAPH_VERSION || "v24.0";
  if (!/^v\d+\.\d+$/.test(version)) throw new Error("Versión de Meta no válida.");
  try {
    const url = new URL(`https://graph.facebook.com/${version}/${path}`);
    url.search = new URLSearchParams(query).toString();
    const response = await fetch(url, {
      cache: "no-store",
      redirect: "error",
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(4500),
    });
    if (!response.ok) throw new Error();
    const data = await response.json();
    if (!data || data.error) throw new Error();
    return data;
  } catch {
    throw new Error("No se pudo consultar Instagram.");
  }
}

// Se reutiliza una sola lista durante cada ejecución del cron. Nunca se
// comparte la respuesta entre peticiones, cuentas ni ventanas de medición.
export function createTrialSync() {
  const { igUserId, token } = metaConfig();
  let recent: Promise<{ data: Media[] }> | undefined;

  async function resolveMedia(key: string, linked: string | null) {
    const id = key.startsWith("id:") ? key.slice(3) : linked;
    if (id && !numeric.test(id)) return;
    let media: Media | undefined;
    if (id) {
      media = await graph<Media>(id, { fields: mediaFields + ",owner" }, token);
      if (media.id !== id || (media.owner?.id && media.owner.id !== igUserId)) return;
    }
    if (!media?.owner?.id) {
      recent ??= graph<{ data: Media[] }>(`${igUserId}/media`, { fields: mediaFields, limit: "50" }, token);
      media = (await recent).data.find((m) => (id ? m.id === id : igKey(m.permalink || "") === key));
    }
    if (
      !media ||
      typeof media.id !== "string" ||
      !numeric.test(media.id) ||
      media.media_product_type !== "REELS"
    )
      return;
    if (media.owner?.id && media.owner.id !== igUserId) return;
    if (linked && media.id !== linked) return;
    if (key.startsWith("slug:") && igKey(media.permalink || "") !== key) return;
    return media;
  }

  return async (row: TrialReel): Promise<{ row: TrialReel; message: string }> => {
    const v: Variant = JSON.parse(row.payload);
    const key = igKey(v.instagram);
    if (!token.trim() || !/^\d{1,30}$/.test(igUserId)) throw new Error("Instagram no está configurado.");
    if (!row.published || row.status !== "Publicado" || !key || row.mediaKey !== key) {
      return { row, message: "Comprueba el estado, la fecha y el enlace o ID de Instagram." };
    }
    const media = await resolveMedia(key, row.mediaId);
    if (!media)
      return {
        row,
        message:
          "No se pudo verificar el reel en la cuenta conectada. Comprueba el enlace o usa el ID de Instagram.",
      };
    const timestamp = Date.parse(media.timestamp);
    if (!Number.isFinite(timestamp) || Math.abs(timestamp - row.published.getTime()) > tolerance) {
      return {
        row,
        message:
          "La fecha de Instagram no coincide con la ficha. Revisa la hora de publicación antes de importar.",
      };
    }

    const fields = missing(v, timestamp, Date.now());
    const captures: Record<string, string> = JSON.parse(row.captures);
    let count = 0;
    if (fields.length) {
      const path = `${media.id}/insights`;
      async function read(requested: Field[]): Promise<Insight[]> {
        if (!requested.length) return [];
        const { data } = await graph<{ data: Insight[] }>(
          path,
          { metric: requested.map((field) => metric[field]).join(",") },
          token,
        );
        return Array.isArray(data)
          ? data.filter((i) => i && requested.some((f) => i.name === metric[f]))
          : [];
      }
      // Meta puede rechazar «follows» para reels. Su consulta independiente no
      // bloquea las otras lecturas ni rellena con un cero una cifra ausente.
      const [core, follows] = await Promise.all([
        read(fields.filter((f) => f !== "follows")),
        read(fields.filter((f) => f === "follows")).catch(() => []),
      ]);
      const data = [...core, ...follows];
      const now = Date.now();
      // Si la respuesta llegó después de cerrar la ventana, no se retrodata.
      for (const field of missing(v, timestamp, now)) {
        if (!fields.includes(field)) continue;
        const insight = data.find((i) => i.name === metric[field] && (!i.period || i.period === "lifetime"));
        const value = insight?.values?.[0]?.value ?? insight?.total_value?.value;
        if (typeof value !== "number" || !Number.isSafeInteger(value) || value < 0 || value > 1e10) continue;
        if (field === "reach" && value < (v.m.cold ?? 0)) continue;
        v.m[field] = value;
        captures[field] = new Date(now).toISOString();
        count++;
      }
    }

    const message =
      fields.includes("follows") && v.m.follows === undefined
        ? `Métricas importadas · ${count}. Si Instagram muestra los nuevos seguidores de este reel a las 72 h, puedes anotarlos en la ficha.`
        : count
          ? `Métricas importadas de Instagram · ${count}.`
          : fields.length
            ? "Instagram aún no ofrece cifras válidas para este corte."
            : "Reel verificado. Ahora no hay un corte abierto con métricas de Instagram pendientes.";
    if (!count && row.mediaId === media.id) return { row, message };
    const updated = await prisma.trialReel.update({
      where: { id: row.id, version: row.version },
      data: {
        mediaId: media.id,
        version: { increment: 1 },
        payload: JSON.stringify(v),
        captures: JSON.stringify(captures),
      },
    });
    return { row: updated, message };
  };
}

export async function syncTrial(row: TrialReel) {
  return createTrialSync()(row);
}
