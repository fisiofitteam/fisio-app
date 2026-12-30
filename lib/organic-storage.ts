import { randomUUID } from "node:crypto";
import { head } from "@vercel/blob";
import { generateClientTokenFromReadWriteToken } from "@vercel/blob/client";
import { recordingToken } from "./recordings";
import { mediaFailure, serveAssessmentMedia } from "./assessment-media";
export const keyPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(mp4|jpg)$/;
const pathFor = (file: string) => {
  if (!keyPattern.test(file)) throw Error("Fichero inválido");
  return "organic-trials/" + file;
};
const mime = (file: string) => (file.endsWith(".mp4") ? "video/mp4" : "image/jpeg");
const limit = (file: string) => (file.endsWith(".mp4") ? 150_000_000 : 6_000_000);
export async function uploadTicket(ext: "mp4" | "jpg") {
  const file = randomUUID() + "." + ext;
  const path = pathFor(file);
  const token = await generateClientTokenFromReadWriteToken({
    token: recordingToken(),
    pathname: path,
    validUntil: Date.now() + 20 * 60000,
    allowedContentTypes: [mime(file)],
    maximumSizeInBytes: limit(file),
    addRandomSuffix: false,
    allowOverwrite: false,
  });
  return { file, path, token };
}
export async function inspectFile(file: string) {
  const path = pathFor(file);
  const token = recordingToken();
  const blob = await head(path, { token, abortSignal: AbortSignal.timeout(6000) });
  const url = new URL(blob.url);
  if (
    blob.pathname !== path ||
    blob.size < 1 ||
    blob.size > limit(file) ||
    blob.contentType !== mime(file) ||
    !/^[a-z0-9-]+\.private\.blob\.vercel-storage\.com$/.test(url.hostname) ||
    blob.url !== "https://" + url.hostname + "/" + path
  )
    throw Error("Fichero inválido");
  return { token, url };
}
export async function deliverFile(req: Request, file: string) {
  try {
    const { url, token } = await inspectFile(file);
    const headOnly = req.method === "HEAD";
    if (file.endsWith(".mp4"))
      return await serveAssessmentMedia(req, url, token, headOnly, false, '"' + file + '"');
    const response = await fetch(url, {
      headers: { Authorization: "Bearer " + token },
      method: headOnly ? "HEAD" : "GET",
      cache: "no-store",
      redirect: "error",
      signal: req.signal,
    });
    if (!response.ok) return mediaFailure(404);
    const headers = new Headers({
      "Content-Type": "image/jpeg",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    const size = response.headers.get("content-length");
    if (size) headers.set("Content-Length", size);
    return new Response(headOnly ? null : response.body, { headers });
  } catch {
    return mediaFailure(404);
  }
}
