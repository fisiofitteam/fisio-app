import { prisma } from "@/lib/prisma";
import { skalexCredentials } from "@/lib/skalex/client";
import { runActivitySync, runForwardSync } from "@/lib/skalex/sync";
import { localDay } from "@/lib/trial-reels";

type Result = {
  status: "unconfigured" | "fresh" | "busy" | "already_run" | "ok" | "partial" | "failed";
  errors: number;
};

// Respaldo del cron de Skalex. Solo listados de actividad e inicios, sin
// consultas individuales, contextos de llamada ni generación de resúmenes.
export async function refreshTrialBulk(now = new Date()): Promise<Result> {
  if (!skalexCredentials()?.apiKey.trim()) return { status: "unconfigured", errors: 0 };
  try {
    const state = await prisma.skalexSyncState.findUnique({
      where: { id: "singleton" },
      select: { lastSuccessAt: true, lastRunAt: true },
    });
    if (state?.lastSuccessAt && now.getTime() - state.lastSuccessAt.getTime() < 12 * 3600000)
      return { status: "fresh", errors: 0 };
    if (state?.lastRunAt && now.getTime() - state.lastRunAt.getTime() < 10 * 60000)
      return { status: "busy", errors: 0 };

    // Registro aislado para evitar dos ejecuciones en la misma fecha, incluso
    // con varios procesos. El cursor ISO de singleton pertenece a runActivitySync.
    const id = "trial-bulk";
    const date = localDay(now);
    await prisma.skalexSyncState.createMany({ data: [{ id }], skipDuplicates: true });
    const claim = await prisma.skalexSyncState.updateMany({
      where: { id, OR: [{ cursor: null }, { cursor: { lt: date } }] },
      data: { cursor: date, lastRunAt: now, lastError: null },
    });
    if (!claim.count) return { status: "already_run", errors: 0 };

    const zone = new Intl.DateTimeFormat("en", { timeZone: "Europe/Madrid", timeZoneName: "longOffset" });
    const offset = zone
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")!
      .value.slice(3);
    const activity = await runActivitySync().catch(() => ({ errors: 1 }));
    const forward = await runForwardSync(3, offset).catch(() => ({ errors: 1 }));
    const errors = activity.errors + forward.errors;
    await prisma.skalexSyncState.updateMany({
      where: { id, cursor: date },
      data: errors ? { lastError: "Actualización de Skalex incompleta." } : { lastSuccessAt: new Date() },
    });
    return { status: !errors ? "ok" : activity.errors && forward.errors ? "failed" : "partial", errors };
  } catch {
    return { status: "failed", errors: 1 };
  }
}
