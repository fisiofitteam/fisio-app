import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireOrigin, readJson } from "@/lib/public-wod/server";
import { CAMPAIGN } from "@/lib/launch/contracts";
import {
  requireManager,
  failure,
  json,
  LaunchError,
} from "@/lib/launch/server";
import { messageDays } from "@/components/launch/whatsappMessages";

export const dynamic = "force-dynamic";

// Keep each message independent of the public launch settings and of other edits.
const prefix = CAMPAIGN + ":whatsapp:";
const templates = messageDays.flatMap((day) => day.messages);
const field = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !!value.trim());
const saved = z
  .object({
    revision: z.number().int().nonnegative(),
    title: field(150),
    text: field(12000),
    poll: z
      .object({
        question: field(300),
        options: z.array(field(200)).length(4),
      })
      .strict()
      .optional(),
  })
  .strict();
const edit = saved.extend({ id: z.string() });

export async function GET() {
  try {
    await requireManager();
    const rows = await prisma.landingConfig.findMany({
      where: { id: { in: templates.map(({ id }) => prefix + id) } },
      select: { id: true, content: true },
    });
    const overrides = Object.fromEntries(
      rows.map(({ id, content }) => [
        id.slice(prefix.length),
        saved.parse(JSON.parse(content)),
      ]),
    );
    return json({ overrides });
  } catch (e) {
    return failure(e);
  }
}

export async function PUT(req: NextRequest) {
  try {
    requireOrigin(req);
    const user = await requireManager();
    const input = edit.safeParse(await readJson(req, 64000));
    if (!input.success) {
      throw new LaunchError(
        400,
        "Revisa los campos del mensaje. No pueden estar vacíos.",
      );
    }
    const { id, revision, ...fields } = input.data;
    const template = templates.find((item) => item.id === id);
    if (!template || Boolean(template.poll) !== Boolean(fields.poll)) {
      throw new LaunchError(
        400,
        "El mensaje no coincide con el calendario del reto.",
      );
    }

    const key = prefix + id;
    const message = { ...fields, revision: revision + 1 };
    const data = { content: JSON.stringify(message), updatedById: user.id };
    const conflict = new LaunchError(
      409,
      "Otra persona o pestaña ha cambiado este mensaje. Tu borrador sigue aquí.",
    );

    if (revision === 0) {
      try {
        await prisma.landingConfig.create({ data: { id: key, ...data } });
      } catch (e) {
        if (e && typeof e === "object" && "code" in e && e.code === "P2002")
          throw conflict;
        throw e;
      }
    } else {
      const row = await prisma.landingConfig.findUnique({ where: { id: key } });
      if (!row || saved.parse(JSON.parse(row.content)).revision !== revision)
        throw conflict;
      // Guard the write as well as the read so simultaneous saves cannot overwrite each other.
      const result = await prisma.landingConfig.updateMany({
        where: { id: key, content: row.content },
        data,
      });
      if (result.count !== 1) throw conflict;
    }
    return json({ message });
  } catch (e) {
    return failure(e);
  }
}
