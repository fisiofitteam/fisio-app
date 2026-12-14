import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOrigin, readJson, rateLimit } from "@/lib/public-wod/server";
import { ACTIVITIES, isOpen, validateAnswers } from "@/lib/launch/contracts";
import {
  requireEnrollment,
  getConfig,
  json,
  failure,
  LaunchError,
  responseDTO,
} from "@/lib/launch/server";
export const dynamic = "force-dynamic";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("welcome") }).strict(),
  z.object({ action: z.literal("whatsapp") }).strict(),
  z
    .object({
      action: z.literal("save"),
      activityId: z.string().max(40),
      answers: z.unknown(),
      step: z.number().int().min(0),
      revision: z.number().int().min(0),
      complete: z.boolean(),
    })
    .strict(),
]);
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req);
    const enrollment = await requireEnrollment();
    await rateLimit(req, "launch-save", 120, 60, enrollment.id);
    const input = schema.parse(await readJson(req, 24000));
    if (input.action === "whatsapp") {
      if (!(await getConfig()).whatsappUrl)
        throw new LaunchError(409, "El grupo aún no está disponible.");
      await prisma.launchEnrollment.updateMany({
        where: { id: enrollment.id, whatsappClicked: false },
        data: { whatsappClicked: true },
      });
      return json({ ok: true });
    }
    if (input.action === "welcome") {
      await prisma.launchEnrollment.updateMany({
        where: { id: enrollment.id, welcomeCompletedAt: null },
        data: { welcomeCompletedAt: new Date() },
      });
      return json({ ok: true });
    }
    const activity = ACTIVITIES.find((a) => a.id === input.activityId);
    if (!activity) throw new LaunchError(404, "Actividad no encontrada.");
    if (!isOpen(activity.date, new Date()))
      throw new LaunchError(423, "Esta actividad todavía no se ha abierto.");
    if (input.step >= activity.questions.length)
      throw new LaunchError(400, "Paso no válido.");
    let answers;
    try {
      answers = validateAnswers(activity, input.answers, input.complete);
    } catch (e) {
      throw new LaunchError(
        400,
        e instanceof Error ? e.message : "Revisa tus respuestas.",
      );
    }
    const where = {
      enrollmentId_activityId: {
        enrollmentId: enrollment.id,
        activityId: activity.id,
      },
    };
    const data = {
      answersJson: JSON.stringify(answers),
      step: input.step,
      revision: input.revision + 1,
      completedAt: input.complete ? new Date() : null,
    };
    const saved = await prisma.$transaction(async (tx) => {
      if (input.revision === 0)
        return tx.launchResponse.create({
          data: {
            enrollmentId: enrollment.id,
            activityId: activity.id,
            ...data,
          },
        });
      const changed = await tx.launchResponse.updateMany({
        where: {
          enrollmentId: enrollment.id,
          activityId: activity.id,
          revision: input.revision,
        },
        data,
      });
      if (!changed.count)
        throw new LaunchError(
          409,
          "Esta actividad ha cambiado en otra pestaña. Copia lo que acabas de escribir y vuelve a abrirla para cargar la última versión.",
        );
      return (await tx.launchResponse.findUnique({ where }))!;
    });
    return json({ response: responseDTO(saved) });
  } catch (e: any) {
    if (e?.code === "P2002")
      return failure(
        new LaunchError(
          409,
          "Esta actividad ha cambiado en otra pestaña. Vuelve a abrirla para cargar la última versión.",
        ),
      );
    return failure(e);
  }
}
