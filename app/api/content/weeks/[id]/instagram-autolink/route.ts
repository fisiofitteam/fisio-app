import { feedDay, loadTrialReservations, matchesFeedPost } from "@/lib/trial-reservations";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { metaConfigured, getRecentMedia, getMediaInsights } from "@/lib/meta";

function canAccess(role: string) {
  return role === "ceo" || role === "setter";
}

// POST /api/content/weeks/[id]/instagram-autolink
// Vincula automáticamente las piezas de la semana (sin vincular) con el post de
// Instagram cuya fecha coincide. Solo enlaza cuando hay UN post ese día (sin
// ambigüedad) y sincroniza sus métricas. Devuelve { linked, skipped }.
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  const user = await getActiveProfessional();
  if (!user || !canAccess(user.role)) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  if (!metaConfigured()) return NextResponse.json({ error: "Meta no configurado" }, { status: 400 });

  const week = await prisma.contentWeek.findUnique({
    where: { id: params.id },
    include: { pieces: { where: { igMediaId: null, status: "published" }, select: { id: true, dayOfWeek: true, format: true } } },
  });
  if (!week) return NextResponse.json({ error: "Semana no encontrada" }, { status: 404 });

  let media;
  try { media = await getRecentMedia(30); } catch (e: any) { return NextResponse.json({ error: e.message }, { status: 502 }); }

  const trials = await loadTrialReservations();
  const linkedPosts = await prisma.contentPiece.findMany({
    where: { igMediaId: { in: media.map(m => m.id) } }, select: { igMediaId: true },
  });
  const used = new Set(linkedPosts.map(p => p.igMediaId));
  const available = media.filter(m => !used.has(m.id) && !trials.reserved(m));
  let linked = 0, skipped = 0;
  for (const p of week.pieces) {
    const day = feedDay(week.startDate, p.dayOfWeek);
    const candidates = available.filter(m => matchesFeedPost(m, day, p.format));
    if (candidates.length !== 1) { skipped++; continue; }
    const post = candidates[0];
    if (week.pieces.some(other => other.id !== p.id && other.dayOfWeek === p.dayOfWeek &&
      matchesFeedPost(post, day, other.format))) { skipped++; continue; }
    try {
      const ins = await getMediaInsights(post.id);
      await prisma.contentPiece.update({
        where: { id: p.id, igMediaId: null, status: "published" },
        data: {
          igMediaId: post.id,
          metricsReach: ins.reach, metricsSaves: ins.saved, metricsShares: ins.shares,
          metricsComments: ins.comments, metricsLikes: ins.likes, metricsFilledAt: new Date(),
        },
      });
      linked++;
    } catch { skipped++; }
  }

  return NextResponse.json({ ok: true, linked, skipped });
}
