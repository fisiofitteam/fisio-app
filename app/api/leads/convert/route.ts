import { notifyFounderOfSale } from "@/lib/founder-onboarding";
import { withClinicalAssignee, assigneeConflict } from "@/lib/clinical-assignment";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { notifyHeadSuccess } from "@/lib/notifications";

export async function POST(req: NextRequest) {
  const user = await getActiveProfessional();
  if (!user) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const {
    leadId,
    assignedProfessionalId,
    amountPaid,
    subscriptionPeriodMonths,
    programType,
    email,
    phone,
    paymentMethod,
  } = await req.json();

  const lead = await prisma.lead.findUnique({ where: { id: leadId } });
  if (!lead) return NextResponse.json({ error: "Lead not found" }, { status: 404 });

  if(lead.convertedPatientId || lead.status==="reserved") return NextResponse.json({error:"Este lead ya tiene ficha. Vende el programa desde la ficha de reserva."},{status:409});
  // Closer solo puede convertir SUS leads
  if (user.role === "closer" && lead.closerId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  // Email obligatorio para que el paciente pueda hacer login
  if (!email || !email.trim()) {
    return NextResponse.json(
      { error: "El email del paciente es obligatorio para que pueda acceder a la app" },
      { status: 400 }
    );
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Validar email único (otro paciente no tiene ese email ya)
  const conflict = await prisma.patient.findUnique({ where: { email: normalizedEmail } });
  if (conflict) {
    return NextResponse.json(
      { error: `Ya existe otro paciente con ese email: ${conflict.fullName}` },
      { status: 409 }
    );
  }

  // 1) Crear paciente (siempre como "fixed"; si es ADVANCE y se quiere mover a rolling,
  //    un manager lo hace después desde la ficha del paciente)
  const months = Number(subscriptionPeriodMonths) || 4;
  const startDate = new Date();
  startDate.setHours(0, 0, 0, 0);

  // Teléfono: preferimos el que llega del modal; si no viene, caemos al que
  // ya trae el lead (o al contactValue si el lead se registró por teléfono).
  const phoneFromLead = lead.contactType === "phone" ? lead.contactValue : lead.phone;
  const finalPhone = (typeof phone === "string" && phone.trim())
    ? phone.trim()
    : (phoneFromLead?.trim() || null);

  const periodEnd = new Date(startDate);
  periodEnd.setMonth(periodEnd.getMonth() + months);
  const patient = await withClinicalAssignee(assignedProfessionalId || null, tx => tx.patient.create({
    data: {
      fullName: lead.fullName,
      email: normalizedEmail,
      sport: "CrossFit",
      diagnosis: lead.aiSummary ?? null,
      country: lead.country ?? null,
      phone: finalPhone,
      // shippingPhone también, para que si el equipo manda algún regalo/camiseta
      // no tenga que pedirlo otra vez. El fisio puede cambiarlo después si
      // quiere distinguir móvil personal vs. envíos.
      shippingPhone: finalPhone,
      subscriptionStartDate: startDate,
      subscriptionPeriodMonths: months,
      subscriptionTotalMonths: months,
      assignedProfessionalId: assignedProfessionalId || null,
      programType: programType || null,
      programMode: "fixed",
      // Marca al paciente como onboarding real (no legacy) para que aparezca
      // en el bloque "🚀 Onboarding · Semana 0" hasta que se marque como
      // completada. Sin esto, la vista de pacientes lo trata como legacy
      // porque onboardingTasks queda null.
      onboardingTasks: { anamnesis: false, contract: false, firstSession: false },
      // El alta y su primer periodo se hacen visibles a la vez al dar de baja al fisio.
      renewals: { create: {
        programType: programType || null,
        periodMonths: months,
        startDate,
        endDate: periodEnd,
        status: "active",
        amountPaid: amountPaid && Number(amountPaid) > 0 ? Number(amountPaid) : null,
        notes: "Alta inicial (conversión de lead)",
      } },
    },
  }));
  if (!patient) return NextResponse.json({ error: assigneeConflict }, { status: 409 });

  // 2) Marcar lead como won + linkear paciente
  await prisma.lead.update({
    where: { id: leadId },
    data: {
      status: "won",
      decidedAt: new Date(),
      convertedPatientId: patient.id,
      inFollowUp: false,
    },
  });

  // 3) Crear ingreso "Nueva alta" en Transaction
  if (amountPaid && Number(amountPaid) > 0) {
    const methodTag = typeof paymentMethod === "string" && paymentMethod.trim()
      ? ` · ${paymentMethod.trim()}`
      : "";
    await prisma.transaction.create({
      data: {
        type: "income_new",
        amount: Number(amountPaid),
        description: `Alta - ${lead.fullName}${methodTag}`,
        occurredAt: new Date(),
        patientId: patient.id,
        professionalId: lead.closerId,
      },
    });
  }

  await notifyFounderOfSale(patient, lead.closerId ?? user.id);

  // 4) Notificar al head_success de que entra paciente nuevo. Mismo tipo
  // (`patient_new_unassigned`) que las altas manuales desde el modal
  // "Añadir paciente" y que el webhook Stripe, para que los head_success
  // no tengan que configurar toggles distintos.
  try {
    let fisioLabel = "Sin fisio asignado · falta asignarle uno";
    if (assignedProfessionalId) {
      const fisio = await prisma.professional.findUnique({
        where: { id: assignedProfessionalId },
        select: { fullName: true },
      });
      if (fisio) fisioLabel = `Fisio asignado: ${fisio.fullName}`;
    }
    await notifyHeadSuccess({
      type: "patient_new_unassigned",
      title: "Nuevo paciente (alta desde lead)",
      body: `${user.fullName} ha convertido a ${patient.fullName}. ${fisioLabel}.`,
      actionUrl: `/fisio/paciente/${patient.id}/ficha`,
    });
  } catch (err) {
    console.error("[leads/convert] Error notificando a head_success:", err);
  }

  return NextResponse.json({ ok: true, patientId: patient.id });
}
