/**
 * GET/POST /api/cron/sync-content-metrics
 *
 * Cron diario que trae las últimas ~50 publicaciones de Instagram y actualiza
 * las métricas de cada ContentPiece publicada:
 *  1. Si igMediaId ya está vinculado → refresca métricas (reach/saves/etc).
 *  2. Si no está vinculado → intenta emparejar por día de Madrid + formato.
 *     Si hay match único, guarda el igMediaId y vuelca las métricas.
 *
 * Protección: Vercel Cron envía Authorization: Bearer $CRON_SECRET.
 * Modo manual (desde UI CEO/setter): se puede llamar con ?manual=1 y sesión.
 */
import { NextRequest, NextResponse } from "next/server";
import { feedDay, loadTrialReservations, matchesFeedPost } from "@/lib/trial-reservations";
import { prisma } from "@/lib/prisma";
import { getRecentMedia, getMediaInsights, metaConfigured } from "@/lib/meta";
import { getActiveProfessional } from "@/lib/session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

async function handler(req: NextRequest) {
  const isManual = req.nextUrl.searchParams.get("manual") === "1";
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const isLocal = process.env.NODE_ENV !== "production";

  if (isManual) {
    // Modo manual: exige sesión CEO/setter/head_success.
    const user = await getActiveProfessional();
    if (!user || (user.role !== "ceo" && user.role !== "head_success" && user.role !== "setter")) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }
  } else {
    if ((!cronSecret?.trim() || auth !== `Bearer ${cronSecret}`) && !isLocal) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  if (!metaConfigured()) {
    return NextResponse.json({ ok: false, reason: "meta_not_configured" });
  }

  // 1. Trae las 50 publicaciones más recientes.
  let media: Awaited<ReturnType<typeof getRecentMedia>>;
  try {
    media = await getRecentMedia(50);
  } catch (e: any) {
    return NextResponse.json({ ok: false, error: `meta_error: ${e?.message ?? "?"}` }, { status: 502 });
  }
  if (media.length === 0) return NextResponse.json({ ok: true, mediaFetched: 0, refreshed: 0, matched: 0, ambiguous: 0 });

  const trials = await loadTrialReservations();
  const mediaById = new Map(media.map((m) => [m.id, m]));
  const now = new Date();

  // 2. Refrescar piezas ya vinculadas.
  const linkedPieces = await prisma.contentPiece.findMany({
    where: { igMediaId: { not: null } },
  });
  const alreadyLinkedIds = new Set(linkedPieces.map((p) => p.igMediaId!).filter(Boolean));

  let refreshed = 0;
  let refreshFailed = 0;
  for (const p of linkedPieces) {
    const mediaId = p.igMediaId!;
    const m = mediaById.get(mediaId);
    try {
      if (m ? trials.reserved(m, false) : await trials.reservedId(mediaId)) continue;
      const { reach, saved, shares, likes, comments } = m ? m.observed ?? m : await getMediaInsights(mediaId);
      if ([reach, saved, shares, likes, comments].every(x => x == null)) { refreshFailed++; continue; }
      await prisma.contentPiece.update({
        where: { id: p.id, igMediaId: mediaId },
        data: {
          metricsReach: reach,
          metricsSaves: saved,
          metricsShares: shares,
          metricsLikes: likes,
          metricsComments: comments,
          metricsFilledAt: now,
        },
      });
      refreshed++;
    } catch {
      refreshFailed++;
    }
  }

  // 3. Emparejar piezas publicadas sin vincular por fecha + formato.
  const unlinkedPublished = await prisma.contentPiece.findMany({
    where: { status: "published", igMediaId: null },
    include: { week: { select: { startDate: true } } },
  });

  let matched = 0;
  let ambiguous = 0;
  const byDay = new Map<string, typeof unlinkedPublished>();
  for (const p of unlinkedPublished) {
    const day = feedDay(p.week.startDate, p.dayOfWeek);
    const group = byDay.get(day) ?? [];
    group.push(p);
    byDay.set(day, group);
  }
  for (const [day, group] of byDay) for (const p of group) {
    const candidates = media.filter(m =>
      !alreadyLinkedIds.has(m.id) && matchesFeedPost(m, day, p.format) && !trials.reserved(m)
    );
    // Un mismo reel tampoco debe adjudicarse a la primera de dos fichas posibles.
    const uniquePiece = !group.some(other => other.id !== p.id &&
      candidates.some(m => matchesFeedPost(m, day, other.format)));

    if (candidates.length === 1 && uniquePiece) {
      const m = candidates[0];
      const counters = m.observed ?? m;
      const saved = await prisma.contentPiece.updateMany({
        where: { id: p.id, igMediaId: null, status: "published" },
        data: {
          igMediaId: m.id,
          metricsReach: counters.reach,
          metricsSaves: counters.saved,
          metricsShares: counters.shares,
          metricsLikes: counters.likes,
          metricsComments: counters.comments,
          metricsFilledAt: now,
        },
      });
      if (!saved.count) continue;
      alreadyLinkedIds.add(m.id);
      matched++;
    } else if (candidates.length > 0) {
      ambiguous++;
    }
  }

  return NextResponse.json({
    ok: true,
    mediaFetched: media.length,
    refreshed,
    refreshFailed,
    matched,
    ambiguous,
    unlinkedRemaining: unlinkedPublished.length - matched,
  });
}

export async function GET(req: NextRequest) { return handler(req); }
export async function POST(req: NextRequest) { return handler(req); }
