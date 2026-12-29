import { BlobNotFoundError } from "@vercel/blob";
import { getActiveProfessional } from "@/lib/session";
import { mediaFailure, serveAssessmentMedia } from "@/lib/assessment-media";
import { previewSource, sampleKey } from "@/lib/trial-preview";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 90;

type Context = { params: { key: string } };

async function deliver(req: Request, { params }: Context, headOnly: boolean) {
  const who = await getActiveProfessional();
  if (who?.role !== "ceo") return mediaFailure(403);
  if (!sampleKey.safeParse(params.key).success) return mediaFailure(404);
  try {
    const file = await previewSource(params.key);
    if (!file) return mediaFailure(404);
    return serveAssessmentMedia(req, file.url, file.token, headOnly, false, '"' + params.key + '"');
  } catch (error) {
    return mediaFailure(error instanceof BlobNotFoundError ? 404 : 503);
  }
}

export function GET(req: Request, context: Context) {
  return deliver(req, context, false);
}

export function HEAD(req: Request, context: Context) {
  return deliver(req, context, true);
}
