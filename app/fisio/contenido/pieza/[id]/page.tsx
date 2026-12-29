import { feedDay, loadTrialReservations, matchesFeedPost } from "@/lib/trial-reservations";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { PieceEditor } from "@/components/PieceEditor";
import { metaConfigured, getMediaInsights, getRecentMedia, type MetaPost } from "@/lib/meta";

export const dynamic = "force-dynamic";

export default async function PiecePage({ params }: { params: { id: string } }) {
  const user = (await getActiveProfessional())!;
  if (user.role !== "ceo" && user.role !== "setter") redirect("/fisio");

  const piece = await prisma.contentPiece.findUnique({
    where: { id: params.id },
    include: {
      week: true,
    },
  });
  if (!piece) notFound();

  // Hermanas (mismas semana) para navegación
  const siblings = await prisma.contentPiece.findMany({
    where: { weekId: piece.weekId },
    orderBy: { dayOfWeek: "asc" },
    select: { id: true, dayOfWeek: true, format: true, status: true },
  });

  const idx = siblings.findIndex((s) => s.id === piece.id);
  const prevId = idx > 0 ? siblings[idx - 1].id : null;
  const nextId = idx < siblings.length - 1 ? siblings[idx + 1].id : null;

  const blocks = JSON.parse(piece.blocks) as { id: string; label: string; content: string; order: number }[];

  // ── Instagram: sincroniza métricas si la pieza está vinculada; si no, sugiere
  // el post por fecha de publicación (week.startDate + dayOfWeek). ──────────────
  let metrics = {
    reach: piece.metricsReach, saves: piece.metricsSaves,
    shares: piece.metricsShares, comments: piece.metricsComments, likes: piece.metricsLikes,
    filledAt: piece.metricsFilledAt?.toISOString() ?? null,
  };
  let igSuggestion: MetaPost | null = null;
  let igRecent: MetaPost[] = [];

  if (metaConfigured()) {
    try {
      const trials = await loadTrialReservations();
      if (piece.igMediaId) {
        if (!await trials.reservedId(piece.igMediaId)) {
          const m = await getMediaInsights(piece.igMediaId);
          const now = new Date();
          await prisma.contentPiece.update({
            where: { id: piece.id, igMediaId: piece.igMediaId },
            data: { metricsReach: m.reach, metricsSaves: m.saved, metricsShares: m.shares, metricsComments: m.comments, metricsLikes: m.likes, metricsFilledAt: now },
          });
          metrics = { reach: m.reach ?? metrics.reach, saves: m.saved ?? metrics.saves, shares: m.shares ?? metrics.shares, comments: m.comments ?? metrics.comments, likes: m.likes ?? metrics.likes, filledAt: now.toISOString() };
        }
      } else {
        igRecent = (await getRecentMedia(15)).filter(m => !trials.reserved(m, false));
        const day = feedDay(piece.week.startDate, piece.dayOfWeek);
        const candidates = igRecent.filter(m => matchesFeedPost(m, day, piece.format) && !trials.reserved(m));
        if (candidates.length === 1) igSuggestion = candidates[0];
      }
    } catch { /* Si no se puede comprobar el vínculo, conserva las métricas guardadas. */ }
  }

  return (
    <PieceEditor
      piece={{
        id: piece.id,
        weekId: piece.weekId,
        dayOfWeek: piece.dayOfWeek,
        format: piece.format,
        title: piece.title,
        goals: piece.goals,
        goal: piece.goal,
        ctaType: piece.ctaType,
        dmKeyword: piece.dmKeyword,
        hook: piece.hook,
        blocks,
        caption: piece.caption,
        recordingLocation: piece.recordingLocation,
        recordingOutfit: piece.recordingOutfit,
        recordingMaterial: piece.recordingMaterial,
        consentSigned: piece.consentSigned,
        finalFileUrl: piece.finalFileUrl,
        editorNotes: piece.editorNotes,
        status: piece.status,
        metricsReach: metrics.reach,
        metricsSaves: metrics.saves,
        metricsShares: metrics.shares,
        metricsComments: metrics.comments,
        metricsLikes: metrics.likes,
        metricsDmKeyword: piece.metricsDmKeyword,
        metricsConversions: piece.metricsConversions,
        metricsFilledAt: metrics.filledAt,
        igMediaId: piece.igMediaId,
      }}
      instagram={{
        metaEnabled: metaConfigured(),
        suggestion: igSuggestion,
        recent: igRecent,
      }}
      week={{
        id: piece.week.id,
        centralTheme: piece.week.centralTheme,
        leadMagnetKeyword: piece.week.leadMagnetKeyword,
      }}
      prevId={prevId}
      nextId={nextId}
      canUseAI={user.role === "ceo"}
    />
  );
}
