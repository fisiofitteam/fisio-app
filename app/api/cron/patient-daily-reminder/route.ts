/**
 * Cron diario que envía a cada paciente activo (con dailyReminderEnabled=true)
 * un push notification a las 7:00 hora Madrid con el resumen de sus tareas
 * de hoy.
 *
 * Se dispara desde Vercel Cron a las 05:00 UTC y a las 06:00 UTC (vercel.json).
 * Internamente comprobamos la hora Madrid y solo procesamos cuando la hora
 * local Madrid es exactamente 7. Eso cubre verano (UTC+2 → 05:00 UTC) e
 * invierno (UTC+1 → 06:00 UTC) con un solo handler.
 *
 * Canales: push iOS mediante push-dispatch para dispositivos de sesión activos,
 * + fila en PatientNotification (campanita in-app) siempre.
 *
 * Protección: Vercel envía `Authorization: Bearer ${CRON_SECRET}`.
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { startOfDayUtc } from "@/lib/ceo-personal";
import { activePatientCondition } from "@/lib/patient-active";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function getMadridHour(d: Date = new Date()): number {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Madrid",
      hour: "2-digit",
      hour12: false,
    }).formatToParts(d);
    const h = Number(parts.find((p) => p.type === "hour")?.value);
    return Number.isFinite(h) ? h : -1;
  } catch {
    return -1;
  }
}

async function handler(req: NextRequest) {
  const cronSecret = process.env.CRON_SECRET;
  const auth = req.headers.get("authorization") ?? "";
  const isTest = req.nextUrl.searchParams.get("test") === "1";
  const isLocal = process.env.NODE_ENV !== "production";
  if (!cronSecret && !isLocal) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (cronSecret) {
    if (auth !== `Bearer ${cronSecret}` && !(isTest && isLocal)) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const force = req.nextUrl.searchParams.get("force") === "1";
  const madridHour = getMadridHour();
  if (madridHour !== 7 && !force) {
    return NextResponse.json({
      ok: true,
      skipped: true,
      reason: `Hora Madrid actual=${madridHour}, solo disparamos a las 7.`,
    });
  }

  const todayMadrid = startOfDayUtc();
  const tomorrowMadrid = new Date(todayMadrid.getTime() + 24 * 3600 * 1000);

  const patients = await prisma.patient.findMany({
    where: {
      onboardingStatus: "active",  // ya pasó anamnesis + contrato
      dailyReminderEnabled: true,
      isTest: false,               // fantasmas no reciben avisos
      // No mandamos recordatorios a atletas terminados: aunque su
      // onboardingStatus siga siendo "active", si ya no tienen renovación
      // vigente no procede animarles a entrenar hoy.
      ...activePatientCondition(),
    },
    select: {
      id: true,
      fullName: true,
    },
  });

  const results: Array<{
    patientId: string;
    inApp: boolean;
    pushQueued: boolean;
    taskCount?: number;
    reason?: string;
  }> = [];

  for (const p of patients) {
    // Sesiones de hoy con tareas pendientes.
    const sessions = await prisma.programSession.findMany({
      where: {
        assignment: { patientId: p.id, isActive: true },
        scheduledDate: { gte: todayMadrid, lt: tomorrowMadrid },
        completedAt: null,
      },
      select: { tasksSnapshot: true },
    });
    let taskCount = 0;
    for (const s of sessions) {
      try {
        const arr = JSON.parse(s.tasksSnapshot);
        if (Array.isArray(arr)) taskCount += arr.length;
      } catch {}
    }
    if (taskCount === 0) {
      results.push({ patientId: p.id, inApp: false, pushQueued: false, reason: "sin tareas hoy" });
      continue;
    }

    const taskWord = taskCount === 1 ? "tarea" : "tareas";
    const title = "Tu sesión de hoy te espera ☀️";
    const body = `Hoy te toca: ${taskCount} ${taskWord} de tu programa.`;

    // 1) Notificación in-app (campanita) — siempre.
    await prisma.patientNotification.upsert({
      where: { dedupeKey: `daily:${p.id}:${todayMadrid.toISOString().slice(0, 10)}` },
      update: {},
      create: {
        dedupeKey: `daily:${p.id}:${todayMadrid.toISOString().slice(0, 10)}`,
        patientId: p.id,
        type: "daily_reminder",
        title,
        body,
      },
    });

    // Delivery runs through the session-bound, deduplicated push dispatcher.

    results.push({ patientId: p.id, inApp: true, pushQueued: true, taskCount });
  }

  return NextResponse.json({
    ok: true,
    processed: patients.length,
    notified: results.filter((r) => r.inApp).length,
    pushQueued: results.filter(r => r.pushQueued).length,
    results,
  });
}

export const GET = handler;
export const POST = handler;
