import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { hasRole } from "@/lib/auth";
import { meetingTabsFor, canSeeOtherMeeting, parseAttendeeIds } from "@/lib/team-meetings";
import { getAvailableSlots } from "@/lib/agendaSlots";
import { TeamCalendarView, type CalendarEventItem, type ProUI } from "@/components/TeamCalendarView";

export const dynamic = "force-dynamic";

// YYYY-MM-DD en Madrid
function madridYMD(d: Date): string {
  return d.toLocaleDateString("sv-SE", { timeZone: "Europe/Madrid" });
}

// Lunes 00:00 Madrid de la semana que contiene `date`.
function mondayMadrid(date: Date): Date {
  // Día de la semana en Madrid (1=Lun..7=Dom)
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Madrid", weekday: "short" });
  const wk = fmt.format(date);
  const map: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };
  const dow = map[wk] || 1;
  // Construimos lunes 00:00 Madrid restando días en UTC y luego ajustando a 00:00 local
  const ymd = madridYMD(date);
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d - (dow - 1)));
}

// El lunes civil sirve como clave de la cuadrícula. Para las citas se calcula
// cada límite por separado, también en semanas con cambio de hora.
function madridMidnight(monday: Date) {
  const hour = Number(monday.toLocaleString("en-GB", { timeZone: "Europe/Madrid", hour: "2-digit", hourCycle: "h23" }));
  return new Date(monday.getTime() - hour * 3600000);
}

function meetLink(value: string | null) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.origin === "https://meet.google.com" && !url.username && !url.password ? url.href : undefined;
  } catch { return undefined; }
}

export default async function CalendarioPage({
  searchParams,
}: {
  searchParams: { w?: string };
}) {
  const user = await getActiveProfessional();
  if (!user) redirect("/login");

  // Lunes de la semana visible
  let weekStart: Date;
  if (searchParams.w) {
    const d = new Date(searchParams.w + "T00:00:00Z");
    weekStart = isNaN(d.getTime()) ? mondayMadrid(new Date()) : mondayMadrid(d);
  } else {
    weekStart = mondayMadrid(new Date());
  }
  const weekEnd = new Date(weekStart);
  weekEnd.setUTCDate(weekEnd.getUTCDate() + 7);

  const dates = { gte: madridMidnight(weekStart), lt: madridMidnight(weekEnd) };

  // ── Permisos por rol ────────────────────────────────────────────────────
  const isManager = user.role === "ceo" || user.role === "head_success";
  const seesAllCalls = isManager || user.role === "setter";
  const seesOwnCalls = !seesAllCalls && hasRole(user, "closer");
  const seesSlots = isManager || user.role === "setter";
  // Llamadas fisio↔paciente: managers ven todas, fisios solo las suyas,
  // setter/closer no ven ninguna (son eventos clínicos, no comerciales).
  const seesAllPatientCalls = isManager;
  const seesOwnPatientCalls = !isManager && hasRole(user, "fisio");
  // Sidebar 'Mis calendarios': solo CEO y head-success. La setter ve directamente
  // todos los eventos relevantes sin selector (cierra el ruido de pestaña vacía).
  const showFilterSidebar = isManager;

  // ── Profesionales (para colores y filtro del sidebar) ───────────────────
  // CEO ve a todo el equipo; head-success solo se ve a sí mismo y a los fisios
  // (no muestra el equipo comercial).
  const proWhere: any = { active: true };
  if (user.role === "head_success") {
    proWhere.OR = [{ id: user.id }, { role: "fisio" }];
  }
  const allPros = await prisma.professional.findMany({
    where: proWhere,
    select: { id: true, fullName: true, role: true },
    orderBy: { fullName: "asc" },
  });

  // ── Llamadas ────────────────────────────────────────────────────────────
  // Solo aparecen si están activas (agendada/vendida/perdida) o en follow-up.
  // Las canceladas y no-show no se muestran (se considera que ese hueco se libera).
  let calls: any[] = [];
  if (seesAllCalls || seesOwnCalls) {
    calls = await prisma.lead.findMany({
      where: {
        callScheduledAt: dates,
        status: { notIn: ["cancelled", "no_show"] },
        OR: [
          { status: { in: ["scheduled", "reserved", "won", "lost"] } },
          { inFollowUp: true },
        ],
        ...(seesOwnCalls ? { closerId: user.id } : {}),
      },
      select: {
        id: true, fullName: true, callScheduledAt: true, meetingUrl: true, status: true, inFollowUp: true,
        closer: { select: { id: true, fullName: true } },
      },
      orderBy: { callScheduledAt: "asc" },
    });
  }

  // ── Llamadas fisio↔paciente (optimización/renovación) ──────────────────
  // Se muestran las que ya están reservadas (scheduled) o completadas dentro
  // de la ventana. Las pending (link generado sin reservar) no salen porque
  // aún no tienen hora concreta.
  let patientCalls: any[] = [];
  if (seesAllPatientCalls || seesOwnPatientCalls) {
    patientCalls = await prisma.patientCall.findMany({
      where: {
        scheduledAt: dates,
        status: { in: ["scheduled", "completed"] },
        ...(seesOwnPatientCalls ? { professionalId: user.id } : {}),
      },
      select: {
        id: true,
        type: true,
        scheduledAt: true,
        durationMin: true,
        meetingUrl: true,
        patient: { select: { id: true, fullName: true } },
        professional: { select: { id: true, fullName: true } },
      },
      orderBy: { scheduledAt: "asc" },
    });
  }

  // Solo citas manuales sin reserva vinculada. La reserva tiene prioridad
  // incluso si se canceló o se movió de semana.
  const categories = meetingTabsFor(user).filter(c => c !== "clinical");
  const [manualCalls, meetings] = await Promise.all([
    seesAllPatientCalls || seesOwnPatientCalls ? prisma.scheduledCall.findMany({
      where: {
        scheduledAt: dates, patientCalls: { none: {} },
        ...(seesOwnPatientCalls ? { patient: { assignedProfessionalId: user.id } } : {}),
      },
      select: { id: true, type: true, scheduledAt: true,
        patient: { select: { id: true, fullName: true, assignedProfessionalId: true } } },
    }) : [],
    prisma.teamMeeting.findMany({
      where: { scheduledAt: dates, category: { in: categories }, status: { in: ["upcoming", "done"] } },
      select: { id: true, title: true, category: true, scheduledAt: true, attendeeIds: true },
    }),
  ]);

  // ── Tareas puntuales del equipo (FisioTask) ─────────────────────────────
  // Solo las NO recurrentes (recurrenceType="none") — el usuario no quiere
  // ver las semanales que se autogeneran. Se muestran en la fila "todo el
  // día" del calendario porque el modelo solo tiene fecha, no hora.
  //
  // Permisos: managers ven todas; el resto ve solo las asignadas a él
  // (por `assignedToProfessionalId` — CSV multiasignados se resuelve con
  // `assignedTo contains` como fallback). Las completadas se ocultan para
  // no saturar la vista.
  const taskWhere: any = {
    dueDate: { gte: weekStart, lt: weekEnd },
    completedAt: null,
    recurrenceType: "none",
  };
  if (!isManager) {
    taskWhere.OR = [
      { assignedToProfessionalId: user.id },
      { assignedTo: { contains: user.id } },
    ];
  }
  const tasks = await prisma.fisioTask.findMany({
    where: taskWhere,
    select: {
      id: true,
      title: true,
      priority: true,
      dueDate: true,
      assignedToProfessional: { select: { id: true, fullName: true } },
      patient: { select: { id: true, fullName: true } },
      lead: { select: { id: true, fullName: true } },
    },
    orderBy: { dueDate: "asc" },
  });

  // ── Vacaciones (que solapen con la semana) ──────────────────────────────
  const leaves = await prisma.professionalLeave.findMany({
    where: {
      status: { in: ["scheduled", "applied"] },
      startDate: { lt: weekEnd },
      endDate: { gte: weekStart },
    },
    include: { professional: { select: { id: true, fullName: true } } },
    orderBy: { startDate: "asc" },
  });

  // ── Huecos públicos (solo setter/managers) ──────────────────────────────
  let slotsThisWeek: { startISO: string; endISO: string }[] = [];
  if (seesSlots) {
    try {
      const all = await getAvailableSlots();
      slotsThisWeek = all
        .filter((s) => {
          const t = new Date(s.startISO).getTime();
          return t >= weekStart.getTime() && t < weekEnd.getTime();
        })
        .map((s) => ({ startISO: s.startISO, endISO: s.endISO }));
    } catch {
      slotsThisWeek = [];
    }
  }

  // ── Unificar eventos ────────────────────────────────────────────────────
  const events: CalendarEventItem[] = [];

  for (const c of calls) {
    const start = c.callScheduledAt as Date;
    const end = new Date(start.getTime() + 60 * 60 * 1000);
    events.push({
      id: `call-${c.id}`,
      kind: "call",
      title: `📞 ${c.fullName}`,
      subtitle: c.closer ? c.closer.fullName.split(" ")[0] : "sin closer",
      startISO: start.toISOString(),
      endISO: end.toISOString(),
      ownerId: c.closer?.id ?? null,
      meetUrl: c.closer?.id === user.id ? meetLink(c.meetingUrl) : undefined,
      href: `/fisio/llamadas-venta?closer=${encodeURIComponent(c.closer?.id || "")}&status=${encodeURIComponent(c.status)}${c.inFollowUp ? "&view=followup" : ""}`,
    });
  }

  for (const pc of patientCalls) {
    const start = pc.scheduledAt as Date;
    const end = new Date(start.getTime() + (pc.durationMin ?? 45) * 60 * 1000);
    const icon = pc.type === "optimization" ? "🔧" : "🔁";
    events.push({
      id: `pcall-${pc.id}`,
      kind: "patient_call",
      title: `${icon} ${pc.patient.fullName}`,
      subtitle: (pc.type === "optimization" ? "Optimización" : "Renovación") + " · " + pc.professional.fullName.split(" ")[0],
      meetUrl: pc.professional.id === user.id ? meetLink(pc.meetingUrl) : undefined,
      startISO: start.toISOString(),
      endISO: end.toISOString(),
      ownerId: pc.professional.id,
      href: `/fisio/paciente/${pc.patient.id}/formularios`,
    });
  }

  for (const c of manualCalls) {
    if (!c.scheduledAt) continue;
    const renewal = c.type === "renovacion" || c.type === "renewal";
    events.push({
      id: "manual-" + c.id, kind: "patient_call",
      title: (renewal ? "🔁 " : "🔧 ") + c.patient.fullName,
      subtitle: renewal ? "Renovación" : "Optimización",
      startISO: c.scheduledAt.toISOString(),
      endISO: new Date(c.scheduledAt.getTime() + 45 * 60000).toISOString(),
      ownerId: c.patient.assignedProfessionalId, href: "/fisio/llamadas",
    });
  }

  for (const m of meetings) {
    if (!m.scheduledAt) continue;
    if (m.category === "other" && !canSeeOtherMeeting(user.role, user.id, parseAttendeeIds(m.attendeeIds))) continue;
    events.push({
      id: "meeting-" + m.id, kind: "meeting", title: "👥 " + m.title,
      subtitle: m.category === "comercial" ? "Equipo comercial" : m.category === "head_success" ? "Head Success" : "Reunión",
      startISO: m.scheduledAt.toISOString(),
      endISO: new Date(m.scheduledAt.getTime() + 3600000).toISOString(),
      ownerId: null, href: `/fisio/reuniones?category=${m.category}#meeting-${m.id}`,
    });
  }

  for (const t of tasks) {
    if (!t.dueDate) continue;
    // Prefijo con paciente/lead si hay contexto, así se lee de un vistazo.
    const context = t.patient?.fullName ?? t.lead?.fullName ?? null;
    const priorityIcon = t.priority === "high" ? "🔴" : t.priority === "low" ? "🔵" : "🟡";
    events.push({
      id: `task-${t.id}`,
      kind: "task",
      title: `${priorityIcon} ${t.title}`,
      subtitle: context
        ? `${context}${t.assignedToProfessional ? " · " + t.assignedToProfessional.fullName.split(" ")[0] : ""}`
        : (t.assignedToProfessional?.fullName.split(" ")[0] ?? ""),
      startISO: t.dueDate.toISOString(),
      endISO: new Date(t.dueDate.getTime() + 86_400_000).toISOString(),
      ownerId: t.assignedToProfessional?.id ?? null,
      href: "/fisio/tareas",
      allDay: true,
    });
  }

  for (const lv of leaves) {
    events.push({
      id: `leave-${lv.id}`,
      kind: "leave",
      title: `🌴 ${lv.professional.fullName.split(" ")[0]}`,
      subtitle: lv.notes ?? "Vacaciones",
      startISO: lv.startDate.toISOString(),
      endISO: new Date(lv.endDate.getTime() + 86400000).toISOString(), // inclusivo
      ownerId: lv.professional.id,
      allDay: true,
    });
  }

  for (const s of slotsThisWeek) {
    events.push({
      id: `slot-${s.startISO}`,
      kind: "slot",
      title: "Hueco libre",
      subtitle: "",
      startISO: s.startISO,
      endISO: s.endISO,
      ownerId: null,
    });
  }

  const pros: ProUI[] = allPros.map((p) => ({ id: p.id, fullName: p.fullName, role: p.role }));

  return (
    <TeamCalendarView
      events={events}
      weekStartISO={weekStart.toISOString()}
      pros={pros}
      currentUserId={user.id}
      showFilterSidebar={showFilterSidebar}
      canSeeSlots={seesSlots}
    />
  );
}
