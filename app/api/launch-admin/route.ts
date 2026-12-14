import { NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireOrigin, readJson } from "@/lib/public-wod/server";
import { CAMPAIGN, configSchema } from "@/lib/launch/contracts";
import {
  requireManager,
  getConfig,
  saveConfig,
  responseDTO,
  json,
  failure,
  LaunchError,
} from "@/lib/launch/server";
export const dynamic = "force-dynamic";
export async function GET(req: NextRequest) {
  try {
    await requireManager();
    if (req.nextUrl.searchParams.get("config") === "1")
      return json({ config: await getConfig() });
    const id = req.nextUrl.searchParams.get("id");
    if (id) {
      const row = await prisma.launchEnrollment.findFirst({
        where: { id, campaignId: CAMPAIGN },
        include: {
          account: { select: { name: true, email: true } },
          responses: true,
        },
      });
      if (!row) throw new LaunchError(404, "Participante no encontrado.");
      return json({
        name: row.account.name,
        email: row.account.email,
        welcomeCompleted: !!row.welcomeCompletedAt,
        responses: row.responses.map((r) => ({
          activityId: r.activityId,
          ...responseDTO(r),
        })),
      });
    }
    const page = Math.max(
      0,
      Math.min(10000, Number(req.nextUrl.searchParams.get("page")) || 0),
    );
    const [config, rows, total, whatsappClicks] = await Promise.all([
      getConfig(),
      prisma.launchEnrollment.findMany({
        where: { campaignId: CAMPAIGN },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: Math.floor(page) * 50,
        take: 50,
        include: {
          account: { select: { name: true, email: true } },
          responses: { select: { activityId: true, completedAt: true } },
        },
      }),
      prisma.launchEnrollment.count({ where: { campaignId: CAMPAIGN } }),
      prisma.launchEnrollment.count({
        where: { campaignId: CAMPAIGN, whatsappClicked: true },
      }),
    ]);
    return json({
      config,
      total,
      whatsappClicks,
      participants: rows.map((r) => ({
        id: r.id,
        name: r.account.name,
        email: r.account.email,
        createdAt: r.createdAt.toISOString(),
        welcomeCompleted: !!r.welcomeCompletedAt,
        started: r.responses.map((x) => x.activityId),
        completed: r.responses
          .filter((x) => x.completedAt)
          .map((x) => x.activityId),
      })),
    });
  } catch (e) {
    return failure(e);
  }
}
export async function PUT(req: NextRequest) {
  try {
    requireOrigin(req);
    await requireManager();
    const config = configSchema.parse(await readJson(req, 12000));
    await saveConfig(config);
    return json({ config });
  } catch (e) {
    return failure(e);
  }
}
