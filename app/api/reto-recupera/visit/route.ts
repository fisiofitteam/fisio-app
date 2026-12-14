import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/auth";
import { CAMPAIGN, VISIT_VERSION } from "@/lib/launch/contracts";
import { failure, getConfig, getIdentity, json } from "@/lib/launch/server";
import { setVisitor, visitKey } from "@/lib/launch/visits";
import {
  newToken,
  rateLimit,
  readJson,
  requireOrigin,
} from "@/lib/public-wod/server";

export const dynamic = "force-dynamic";
const optIn = z
  .object({ consent: z.literal(true), version: z.literal(VISIT_VERSION) })
  .strict();
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req);
    optIn.parse(await readJson(req, 256));
    await rateLimit(req, "launch-visit", 40, 60);
    if (
      !(await getConfig()).registrationOpen ||
      (await getActiveProfessional())
    )
      return json({ ok: true });
    const identity = await getIdentity();
    if (
      identity?.account &&
      (await prisma.launchEnrollment.findUnique({
        where: {
          campaignId_accountId: {
            campaignId: CAMPAIGN,
            accountId: identity.account.id,
          },
        },
        select: { id: true },
      }))
    )
      return json({ ok: true });
    const existing = visitKey();
    const token = newToken();
    const id = existing || visitKey(token)!;
    await prisma.launchVisit.upsert({
      where: { id },
      create: { id, campaignId: CAMPAIGN, consentVersion: VISIT_VERSION },
      update: {},
    });
    if (!existing) setVisitor(token);
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}

export async function DELETE(req: NextRequest) {
  try {
    requireOrigin(req);
    const id = visitKey();
    if (id)
      await prisma.launchVisit.deleteMany({
        where: { id, campaignId: CAMPAIGN },
      });
    setVisitor("");
    return json({ ok: true });
  } catch (e) {
    return failure(e);
  }
}
