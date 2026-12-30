import { getActiveProfessional } from "@/lib/session";
import { deliverFile } from "@/lib/organic-storage";
import { mediaFailure } from "@/lib/assessment-media";
export const dynamic = "force-dynamic";
export const maxDuration = 120;
export async function GET(req: Request) {
  if ((await getActiveProfessional())?.role !== "ceo") return mediaFailure(403);
  return deliverFile(req, new URL(req.url).searchParams.get("file") || "");
}
export const HEAD = GET;
