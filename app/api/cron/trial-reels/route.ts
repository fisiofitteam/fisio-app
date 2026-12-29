import { NextResponse } from "next/server";
import { metaConfig } from "@/lib/meta";
import { prisma } from "@/lib/prisma";
import { createTrialSync, needsTrialCapture, publicationRanges } from "@/lib/trial-sync";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret?.trim() || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  const { igUserId, token } = metaConfig();
  if (!igUserId || !token) return NextResponse.json({ ok: false, reason: "meta_not_configured" });

  const now = Date.now();
  try {
    const rows = await prisma.trialReel.findMany({
      where: { status: "Publicado", mediaKey: { not: null }, OR: publicationRanges(now) },
      orderBy: [{ published: "asc" }, { id: "asc" }],
      take: 60,
    });
    const sync = createTrialSync();
    let checked = 0,
      updated = 0,
      failed = 0;
    const queue = rows.values();
    // Cuatro lectores comparten la cola. Reservar hasta tres consultas de
    // 4,5 s más la escritura antes de que Vercel finalice la ejecución.
    async function worker() {
      while (Date.now() - now < 40000) {
        const row = queue.next().value;
        if (!row) return;
        try {
          if (!needsTrialCapture(row, now)) continue;
          checked++;
          const result = await sync(row);
          if (result.row.version !== row.version) updated++;
        } catch {
          // Un conflicto de edición o un reel no disponible no bloquea el lote.
          failed++;
        }
      }
    }
    await Promise.all(Array.from({ length: Math.min(4, rows.length) }, worker));
    return NextResponse.json({ ok: true, checked, updated, failed });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
