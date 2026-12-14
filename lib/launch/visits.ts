import { cookies, headers } from "next/headers";
import { getActiveProfessional } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { CAMPAIGN, SEEN_COOKIE, AUDIENCE_END } from "./contracts";

// Called once on the registration page, never from the account API. Middleware
// sets this flag only for an actual HTML navigation (not HEAD, prefetch or RSC).
// One row per campaign, no browser IDs, event records or joins with accounts.
export async function countLandingView(
  registrationOpen: boolean,
  enrolled: boolean,
) {
  if (!registrationOpen || enrolled || Date.now() >= Date.parse(AUDIENCE_END))
    return false;
  try {
    if (
      headers().get("x-recupera-document") !== "1" ||
      (await getActiveProfessional())
    )
      return false;
    const jar = cookies();
    // Honour any former refusal by counting only a page view, without storage.
    const declined = jar.get("ff-recupera-2027-choice")?.value === "v1.no";
    const first = !declined && jar.get(SEEN_COOKIE)?.value !== "1";
    await prisma.launchAudience.upsert({
      where: { campaignId: CAMPAIGN },
      create: { campaignId: CAMPAIGN, views: 1, visitors: Number(first) },
      update: {
        views: { increment: 1 },
        visitors: { increment: Number(first) },
      },
    });
    return first;
  } catch {
    // A counter failure must not stop athletes from registering.
    console.warn("RECUPERA: contador de página no disponible.");
    return false;
  }
}
