import { identityAccount, identityOriginCheck } from "@/lib/identity/session";
import { normalizePhone, validPhone } from "@/lib/identity/security";
/**
 * POST /api/agenda/book
 *
 * Público (sin auth). Recibe el formulario completo de la landing y:
 *  1. Valida los datos
 *  2. Revalida horario, bloqueos y disponibilidad del slot
 *  3. Crea evento en Calendar con Meet automático
 *  4. Crea Lead en BD con todos los campos
 *  5. Asigna el closer de la franja validada
 *  6. Devuelve { leadId } para que el frontend redirija a /agenda/gracias
 */
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { createEventWithMeet, getMeetLink, listEvents } from "@/lib/googleCalendar";
import { findConfiguredSlot } from "@/lib/agendaSlots";
import { notifySetters } from "@/lib/notifications";
import { resolveReferralAttribution } from "@/lib/patient-referrals-server";

type BookBody = {
  fullName: string;
  email: string;
  phone: string;
  country: string;
  instagram: string;
  // Opcionales desde 2026-09-27: el lead decide en la landing con un
  // checkbox si quiere contar su caso ya o esperar a la llamada.
  motivo?: string;
  tratamientosPrevios?: string;
  impactoCrossfit?: string;
  startISO: string; // ISO del slot elegido
  endISO: string;
  // Atribución de marketing: la landing los toma del query string ?utm_*=...
  utmCampaign?: string;
  utmSource?: string;
  utmMedium?: string;
  utmContent?: string;
  referralCode?: string;
};

export async function POST(req: NextRequest) {
  let body: BookBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Body inválido" }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ ok: false, error: "Body inválido" }, { status: 400 });
  }

  // Validación campo a campo. Las 3 preguntas del caso (motivo,
  // tratamientosPrevios, impactoCrossfit) son opcionales: el lead
  // decide en la landing si quiere contar su caso ya o esperar a la
  // llamada. Solo son obligatorios los datos de contacto y el slot.
  const required: (keyof BookBody)[] = [
    "fullName",
    "email",
    "phone",
    "country",
    "instagram",
    "startISO",
    "endISO",
  ];
  for (const k of required) {
    if (typeof body[k] !== "string" || !body[k].trim()) {
      return NextResponse.json({ ok: false, error: `Falta el campo: ${k}` }, { status: 400 });
    }
  }
  // Normalizamos las 3 opcionales a string (posiblemente vacío) para
  // que el resto del handler no tenga que hacer optional chaining.
  const motivoIn = typeof body.motivo === "string" ? body.motivo.trim() : "";
  const tratamientosIn = typeof body.tratamientosPrevios === "string" ? body.tratamientosPrevios.trim() : "";
  const impactoIn = typeof body.impactoCrossfit === "string" ? body.impactoCrossfit.trim() : "";

  const startDate = new Date(body.startISO);
  const endDate = new Date(body.endISO);
  if (isNaN(startDate.getTime()) || isNaN(endDate.getTime()) || endDate <= startDate) {
    return NextResponse.json({ ok: false, error: "Fecha del slot inválida" }, { status: 400 });
  }
  if (startDate <= new Date()) {
    return NextResponse.json({ ok: false, error: "El slot ya ha pasado" }, { status: 400 });
  }

  const email = body.email.trim().toLowerCase();
  const fullName = body.fullName.trim();
  const phone = body.phone.trim();
  // Normalizar el handle de Instagram: minúsculas, sin espacios, asegurando @ al inicio
  const igRaw = body.instagram.trim().replace(/^@+/, "").toLowerCase().replace(/\s+/g, "");
  const instagram = igRaw ? `@${igRaw}` : "";

  // Check the optional identity before any calendar side effects.
  let identity: Awaited<ReturnType<typeof identityAccount>> = null;
  try { identity = await identityAccount(); if (identity) identityOriginCheck(req); }
  catch { return NextResponse.json({ ok: false, error: "Abre de nuevo la agenda e inténtalo otra vez." }, { status: 403 }); }

  // Un enlace de referido debe validarse antes de tocar el calendario.
  // La identidad del recomendador se resuelve siempre en el servidor.
  let referral: { referredByPatientId: string } | null = null;
  if (body.referralCode !== undefined) {
    const referralError = "El enlace de referido no es válido para esta reserva. Revisa el enlace recibido.";
    if (typeof body.referralCode !== "string" || !body.referralCode.trim()) {
      return NextResponse.json({ ok: false, error: referralError }, { status: 400 });
    }
    referral = await resolveReferralAttribution(body.referralCode.trim(), { email, phone });
    if (!referral) {
      return NextResponse.json({ ok: false, error: referralError }, { status: 400 });
    }
  }

  // ─── Comprobación última de disponibilidad (race condition) ───
  // En el tiempo entre que cargamos los slots y el lead pulsa "confirmar",
  // alguien podría haber agendado ese mismo slot. Comprobamos eventos
  // existentes que solapen.
  let closerId: string;
  try {
    const configuredSlot = await findConfiguredSlot(body.startISO, body.endISO);
    if (!configuredSlot) {
      return NextResponse.json(
        { ok: false, error: "Ese horario ya no está disponible. Elige otro hueco." },
        { status: 409 }
      );
    }
    closerId = configuredSlot.closerId;
    const events = await listEvents(body.startISO, body.endISO);
    const overlap = events.some(
      (e) =>
        e.status !== "cancelled" &&
        e.start?.dateTime &&
        e.end?.dateTime &&
        new Date(e.start.dateTime).getTime() < endDate.getTime() &&
        new Date(e.end.dateTime).getTime() > startDate.getTime()
    );
    if (overlap) {
      return NextResponse.json(
        { ok: false, error: "Lo sentimos, ese hueco se acaba de ocupar. Elige otro." },
        { status: 409 }
      );
    }
  } catch (e: any) {
    console.error("Check overlap error:", e);
    return NextResponse.json(
      { ok: false, error: "No pudimos verificar la disponibilidad. Inténtalo de nuevo." },
      { status: 500 }
    );
  }

  // ─── Crear evento en Calendar ───
  let calendarEvent;
  try {
    const descriptionLines = [
      `Valoración FisioFit con ${fullName}`,
      ``,
      `Teléfono: ${phone}`,
      `Email: ${email}`,
    ];
    // Solo añadimos el cuestionario al evento si el lead lo rellenó.
    if (motivoIn || tratamientosIn || impactoIn) {
      descriptionLines.push(``, `─── Cuestionario previo ───`);
      if (motivoIn) descriptionLines.push(``, `Motivo de consulta:`, motivoIn);
      if (tratamientosIn) descriptionLines.push(``, `Tratamientos previos probados:`, tratamientosIn);
      if (impactoIn) descriptionLines.push(``, `Cómo le afecta a su CrossFit:`, impactoIn);
    } else {
      descriptionLines.push(``, `(El lead prefirió no rellenar el cuestionario previo.)`);
    }
    const description = descriptionLines.join("\n");

    calendarEvent = await createEventWithMeet({
      title: `FisioFit Call · ${fullName}`,
      description,
      startISO: body.startISO,
      endISO: body.endISO,
      attendeeEmail: email,
      attendeeName: fullName,
    });
  } catch (e: any) {
    console.error("Calendar create error:", e);
    return NextResponse.json(
      { ok: false, error: "No pudimos crear la cita. Por favor inténtalo de nuevo en unos minutos." },
      { status: 500 }
    );
  }

  const meetingUrl = getMeetLink(calendarEvent);


  // ─── Crear Lead ───
  const lead = await prisma.lead.create({
    data: {
      ...(identity && identity.email === email ? { identityAccountId: identity.id } : {}),
      fullName,
      contactType: "email",
      contactValue: email,
      email,
      phone,
      country: body.country.trim(),
      instagram: instagram || null,
      motivo: motivoIn || null,
      tratamientosPrevios: tratamientosIn || null,
      impactoCrossfit: impactoIn || null,
      callScheduledAt: startDate,
      status: "scheduled",
      source: referral ? "referral" : "landing",
      ...(referral ? { referredByPatientId: referral.referredByPatientId } : {}),
      bookedAt: new Date(),
      meetingUrl,
      googleEventId: calendarEvent.id,
      googleCalendarEmail: calendarEvent.googleCalendarEmail,
      closerId,
      aiSummary: motivoIn
        ? `Reservado desde landing. Motivo: ${motivoIn.slice(0, 200)}`
        : `Reservado desde landing. Sin cuestionario previo (lead lo rellenará en la llamada).`,
      // Atribución a anuncios (si la URL traía utms)
      adUtmCampaign: typeof body.utmCampaign === "string" && body.utmCampaign.trim() ? body.utmCampaign.trim().slice(0, 100) : null,
      adUtmSource: typeof body.utmSource === "string" && body.utmSource.trim() ? body.utmSource.trim().slice(0, 50) : null,
      adUtmMedium: typeof body.utmMedium === "string" && body.utmMedium.trim() ? body.utmMedium.trim().slice(0, 50) : null,
      adUtmContent: typeof body.utmContent === "string" && body.utmContent.trim() ? body.utmContent.trim().slice(0, 100) : null,
    },
  });

  if (identity && identity.email === email && validPhone(phone)) {
    await prisma.identityAccount.update({ where: { id: identity.id }, data: { name: fullName.slice(0, 100), phone: normalizePhone(phone) } }).catch(() => {});
  }

  // ─── Notificación in-app a setters ───
  // Flujo: el setter ve la notificación, contacta al lead por WhatsApp y le
  // dice quién es su closer. Cuando marca "avisado", se dispara la
  // notificación al closer (en /api/leads/notify-closer).
  try {
    const dateLabel = startDate.toLocaleDateString("es-ES", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    await notifySetters({
      type: "lead_new",
      title: `Lead nuevo · ${fullName}`,
      body: `Llamada el ${dateLabel}. Contáctale por WhatsApp y dile quién le atenderá.`,
      leadId: lead.id,
      actionUrl: "/fisio/llamadas-venta",
    });
  } catch (notifyError) {
    // Loggeamos pero no rompemos el flujo de booking
    console.error("Notification error:", notifyError);
  }

  return NextResponse.json({ ok: true, leadId: lead.id });
}
