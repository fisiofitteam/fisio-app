import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOrigin, readJson } from "@/lib/public-wod/server";
import { CAMPAIGN, VISIT_VERSION } from "@/lib/launch/contracts";
import { buildMetrics, fields, movements } from "@/lib/launch/metrics";
import { requireManager, failure, json } from "@/lib/launch/server";

export const dynamic = "force-dynamic";
const query = z
  .object({
    reading: z
      .object({
        movement: z.string().refine((m) => !m || movements.includes(m)),
        field: z.string().refine((k) => fields.some((f) => f.id === k)),
        search: z.string().max(100),
        topic: z.string().max(80),
        page: z.number().int().min(0).max(100000),
      })
      .strict()
      .optional(),
  })
  .strict();

// Keep words searched by the team out of URLs and access logs.
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req);
    await requireManager();
    const { reading } = query.parse(await readJson(req, 1500));
    const [rows, visits] = await Promise.all([
      prisma.launchEnrollment.findMany({
        where: { campaignId: CAMPAIGN },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          fromLanding: true,
          whatsappClicked: true,
          welcomeCompletedAt: true,
          responses: {
            select: {
              activityId: true,
              completedAt: true,
              answersJson: !!reading,
            },
          },
        },
      }),
      prisma.launchVisit.groupBy({
        by: ["converted"],
        where: { campaignId: CAMPAIGN, consentVersion: VISIT_VERSION },
        _count: { _all: true },
      }),
    ]);
    const visitors = visits.reduce((total, row) => total + row._count._all, 0);
    const converted = visits.find((v) => v.converted)?._count._all ?? 0;
    return json(buildMetrics(rows, visitors, converted, new Date(), reading));
  } catch (e) {
    return failure(e);
  }
}
