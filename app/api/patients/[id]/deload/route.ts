import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { evidencePatientScope } from "@/lib/patient-evidence";
import { pilotSameOrigin } from "@/lib/shoulder-request-origin";

const error = (message: string, status: number) => NextResponse.json({ error: message }, { status });

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  if (!pilotSameOrigin(req)) return error("Origen no permitido.", 403);
  const actor = await getActiveProfessional();
  if (!actor) return error("Inicia sesión para continuar.", 401);
  const scope = evidencePatientScope(actor);
  if (!scope) return error("Sin permiso para configurar la descarga.", 403);
  if (!params.id) return error("Falta el paciente.", 400);
  const body = await req.json().catch(() => null);
  if (typeof body?.enabled !== "boolean" || Object.keys(body).length !== 1) {
    return error("Indica si quieres activar o desactivar la descarga.", 400);
  }

  // Autorización y programa en la misma escritura ante derivaciones o cambios concurrentes.
  const result = await prisma.patient.updateMany({
    where: { id: params.id, programType: "RECUPERA", ...scope },
    data: { deloadRecupera: body.enabled },
  });
  if (!result.count) return error("No se encontró un paciente de Recupera accesible para este cambio.", 404);
  return NextResponse.json({ enabled: body.enabled }, { headers: { "Cache-Control": "private, no-store" } });
}
