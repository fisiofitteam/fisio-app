import { loadTrialReservations } from "@/lib/trial-reservations";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { getMediaInsights } from "@/lib/meta";

function canAccess(role: string) {
  return role === "ceo" || role === "setter";
}

// POST /api/content/pieces/[id]/instagram
//   body { mediaId }        → vincula el post y sincroniza métricas
//   body { action:"unlink"} → desvincula
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getActiveProfessional();
  if (!user || !canAccess(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const b = await req.json().catch(() => ({}));

  if (b?.action === "unlink") {
    await prisma.contentPiece.update({ where: { id: params.id }, data: { igMediaId: null } });
    return NextResponse.json({ ok: true, unlinked: true });
  }

  const mediaId = typeof b?.mediaId === "string" ? b.mediaId : "";
  if (!/^\d{10,30}$/.test(mediaId)) return NextResponse.json({ error: "mediaId requerido" }, { status: 400 });

  try {
    const trials = await loadTrialReservations();
    if (await trials.reservedId(mediaId)) {
      return NextResponse.json({ error: "Publicación reservada para Trial Reels. Comprueba el enlace del ensayo." }, { status: 409 });
    }
    const m = await getMediaInsights(mediaId);
    const updated = await prisma.contentPiece.update({
      where: { id: params.id },
      data: {
        igMediaId: mediaId,
        metricsReach: m.reach,
        metricsSaves: m.saved,
        metricsShares: m.shares,
        metricsComments: m.comments,
        metricsLikes: m.likes,
        metricsFilledAt: new Date(),
      },
      select: { metricsReach: true, metricsSaves: true, metricsShares: true, metricsComments: true, metricsLikes: true },
    });
    return NextResponse.json({ ok: true, metrics: updated });
  } catch (e: any) {
    return NextResponse.json({ error: e.message }, { status: 502 });
  }
}
