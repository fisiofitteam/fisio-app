import { head, list } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { z } from "zod";
import { recordingToken } from "@/lib/recordings";

// Muestras de revisión interna. Este prefijo no participa en las colas de montaje ni de publicación.
export const sampleKey = z.string().uuid();
const prefix = "trial-previews/";
const limit = 60_000_000;
const pathFor = (key: string) => prefix + sampleKey.parse(key) + ".mp4";

export async function previewTicket(key: string) {
  const path = pathFor(key);
  const token = await generateClientTokenFromReadWriteToken({
    token: recordingToken(),
    pathname: path,
    allowedContentTypes: ["video/mp4"],
    maximumSizeInBytes: limit,
    validUntil: Date.now() + 12 * 60_000,
    allowOverwrite: false,
    addRandomSuffix: false,
  });
  return { path, token };
}

function privateSample(blob: { url: string; pathname: string; size: number }, path: string) {
  if (blob.pathname !== path || !(blob.size > 0 && blob.size <= limit)) return null;
  try {
    const url = new URL(blob.url);
    if (url.protocol !== "https:" || !/^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/.test(url.hostname))
      return null;
    return blob.url === "https://" + url.hostname + "/" + path ? url : null;
  } catch {
    return null;
  }
}

// Devuelve solo el UUID. El navegador no recibe ni la URL de origen ni el token.
export async function latestTrialPreview(): Promise<string | null> {
  try {
    const token = recordingToken();
    const abortSignal = AbortSignal.timeout(3500);
    let cursor: string | undefined;
    let latest: string | null = null;
    let time = -Infinity;
    for (let page = 0; page < 5; page++) {
      const result = await list({ token, prefix, limit: 500, cursor, abortSignal });
      for (const blob of result.blobs) {
        const key = blob.pathname.slice(prefix.length, -4);
        if (!sampleKey.safeParse(key).success || !privateSample(blob, pathFor(key))) continue;
        const stamp = blob.uploadedAt.getTime();
        if (stamp > time) {
          latest = key;
          time = stamp;
        }
      }
      if (!result.hasMore) return latest;
      if (!result.cursor || result.cursor === cursor) return null;
      cursor = result.cursor;
    }
  } catch {
    // Un almacén sin configurar o temporalmente inaccesible no afecta al piloto.
  }
  return null;
}

export async function previewSource(key: string) {
  const path = pathFor(key);
  const token = recordingToken();
  const blob = await head(path, { token, abortSignal: AbortSignal.timeout(5000) });
  const url = privateSample(blob, path);
  return url && blob.contentType === "video/mp4" ? { url, token } : null;
}
