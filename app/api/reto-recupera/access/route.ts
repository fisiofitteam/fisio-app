import { NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { verifyPassword as verifyPatientPassword } from "@/lib/auth";
import { hashPassword, verifyPassword } from "@/lib/public-wod/passwords";
import {
  accountEmail,
  accountPassword,
} from "@/lib/public-wod/account-contracts";
import {
  requireOrigin,
  readJson,
  rateLimit,
  hashToken,
  newToken,
} from "@/lib/public-wod/server";
import {
  enroll,
  getConfig,
  getIdentity,
  makeSession,
  setCookie,
  logout,
  json,
  failure,
  LaunchError,
} from "@/lib/launch/server";
import { markConversion } from "@/lib/launch/visits";
import { sendLaunchReset } from "@/lib/launch/email";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const originFields = {
  landing: z.boolean().optional(),
  measure: z.boolean().optional(),
};
const schema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("register"),
      ...originFields,
      name: z.string().trim().min(2).max(100),
      email: accountEmail,
      password: accountPassword,
      consent: z.literal(true),
    })
    .strict(),
  z
    .object({
      action: z.literal("login"),
      email: accountEmail,
      password: z.string().min(1).max(128),
    })
    .strict(),
  z
    .object({
      action: z.literal("enroll"),
      ...originFields,
      consent: z.literal(true),
    })
    .strict(),
  z.object({ action: z.literal("logout") }).strict(),
  z
    .object({ action: z.literal("request-reset"), email: accountEmail })
    .strict(),
  z
    .object({
      action: z.literal("reset"),
      key: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
      password: accountPassword,
    })
    .strict(),
]);
const badLogin = () =>
  new LaunchError(
    401,
    "El email o la contraseña no son correctos. Si entras como paciente con un código, utiliza el acceso de paciente y vuelve aquí.",
  );
export async function POST(req: NextRequest) {
  try {
    requireOrigin(req);
    await rateLimit(req, "launch-access", 30, 900);
    const input = schema.parse(await readJson(req, 5000));
    if (input.action === "logout") {
      await logout();
      return json({ ok: true });
    }
    if (input.action === "request-reset") {
      await rateLimit(req, "launch-reset", 3, 3600, hashToken(input.email));
      if (!process.env.RESEND_API_KEY)
        throw new LaunchError(
          503,
          "No podemos enviar el correo ahora. Inténtalo más tarde.",
        );
      const row = await prisma.launchAccount.findUnique({
        where: { email: input.email },
      });
      if (row?.passwordHash && !row.patientId && !row.wodProfileId) {
        const key = newToken();
        await prisma.launchAccount.update({
          where: { id: row.id },
          data: {
            resetHash: hashToken(key),
            resetExpiresAt: new Date(Date.now() + 30 * 60000),
          },
        });
        if (!(await sendLaunchReset(input.email, key)))
          throw new LaunchError(
            503,
            "No hemos podido enviar el correo. Inténtalo más tarde.",
          );
      }
      return json({
        message:
          "Si creaste tu cuenta en el reto, recibirás un correo. Si usas tu cuenta del adaptador o de paciente, cambia la contraseña desde su acceso habitual.",
      });
    }
    if (input.action === "reset") {
      const row = await prisma.launchAccount.findUnique({
        where: { resetHash: hashToken(input.key) },
      });
      if (
        !row?.passwordHash ||
        row.patientId ||
        row.wodProfileId ||
        !row.resetExpiresAt ||
        row.resetExpiresAt <= new Date()
      )
        throw new LaunchError(
          400,
          "El enlace ha caducado o ya se ha usado. Solicita otro.",
        );
      const passwordHash = await hashPassword(input.password);
      await prisma.$transaction(async (tx) => {
        const changed = await tx.launchAccount.updateMany({
          where: {
            id: row.id,
            resetHash: hashToken(input.key),
            resetExpiresAt: { gt: new Date() },
          },
          data: { passwordHash, resetHash: null, resetExpiresAt: null },
        });
        if (!changed.count)
          throw new LaunchError(400, "El enlace ha caducado o ya se ha usado.");
        await tx.launchSession.deleteMany({ where: { accountId: row.id } });
      });
      return json({ message: "Contraseña guardada. Ya puedes entrar." });
    }
    if (input.action === "register") {
      if (!(await getConfig()).registrationOpen)
        throw new LaunchError(
          403,
          "Las inscripciones todavía no están abiertas.",
        );
      const [existing, patient, wod] = await Promise.all([
        prisma.launchAccount.findUnique({ where: { email: input.email } }),
        prisma.patient.findFirst({
          where: { email: { equals: input.email, mode: "insensitive" } },
          select: { id: true },
        }),
        prisma.publicWodProfile.findUnique({
          where: { loginEmail: input.email },
          select: { id: true },
        }),
      ]);
      if (existing || patient || wod)
        throw new LaunchError(
          409,
          "No se puede crear otra cuenta con este email. Prueba «Ya tengo cuenta» o recupera tu acceso.",
        );
      const passwordHash = await hashPassword(input.password);
      const { token, created } = await prisma.$transaction(async (tx) => {
        const account = await tx.launchAccount.create({
          data: { name: input.name, email: input.email, passwordHash },
        });
        const created = await enroll(tx, account.id, input.landing === true);
        return { token: await makeSession(tx, account.id), created };
      });
      if (created && input.landing && input.measure) await markConversion();
      setCookie(token);
      return json({ ok: true }, 201);
    }
    if (input.action === "enroll") {
      const identity = await getIdentity();
      if (!identity) throw new LaunchError(401, "Entra primero con tu cuenta.");
      if (!(await getConfig()).registrationOpen)
        throw new LaunchError(
          403,
          "Las inscripciones todavía no están abiertas.",
        );
      const { token, created } = await prisma.$transaction(async (tx) => {
        const account =
          identity.account ||
          (await tx.launchAccount.create({
            data: {
              email: identity.email,
              name: identity.name,
              patientId: identity.patientId,
              wodProfileId: identity.wodProfileId,
            },
          }));
        const created = await enroll(tx, account.id, input.landing === true);
        return { token: await makeSession(tx, account.id), created };
      });
      if (created && input.landing && input.measure) await markConversion();
      setCookie(token);
      return json({ ok: true });
    }
    await rateLimit(req, "launch-login-email", 10, 900, hashToken(input.email));
    const [account, patient, wod] = await Promise.all([
      prisma.launchAccount.findUnique({ where: { email: input.email } }),
      prisma.patient.findFirst({
        where: { email: { equals: input.email, mode: "insensitive" } },
        select: { id: true, fullName: true, passwordHash: true },
      }),
      prisma.publicWodProfile.findUnique({
        where: { loginEmail: input.email },
        select: { id: true, name: true, passwordHash: true },
      }),
    ]);
    // Linked accounts always verify against the original provider's current credential.
    const usePatient = account?.patientId
      ? patient?.id === account.patientId
      : !account && !!patient;
    const useWod = account?.wodProfileId
      ? wod?.id === account.wodProfileId
      : !account && !patient && !!wod;
    const hash = usePatient
      ? patient?.passwordHash
      : useWod
        ? wod?.passwordHash
        : account?.passwordHash;
    const matches =
      usePatient && hash
        ? verifyPatientPassword(input.password, hash)
        : await verifyPassword(input.password, hash || null);
    if (!matches) throw badLogin();
    const token = await prisma.$transaction(async (tx) => {
      // Check the credential inside the transaction before minting the session.
      const stillValid = usePatient
        ? await tx.patient.findFirst({
            where: { id: patient!.id, passwordHash: hash },
          })
        : useWod
          ? await tx.publicWodProfile.findFirst({
              where: { id: wod!.id, passwordHash: hash },
            })
          : await tx.launchAccount.findFirst({
              where: { id: account!.id, passwordHash: hash },
            });
      if (!stillValid) throw badLogin();
      const row =
        account ||
        (await tx.launchAccount.create({
          data: {
            email: input.email,
            name: usePatient ? patient!.fullName : wod!.name,
            patientId: usePatient ? patient!.id : undefined,
            wodProfileId: useWod ? wod!.id : undefined,
          },
        }));
      return makeSession(tx, row.id);
    });
    setCookie(token);
    return json({ ok: true });
  } catch (e: any) {
    if (e?.code === "P2002")
      return failure(
        new LaunchError(
          409,
          "Ya existe una cuenta con ese email. Inicia sesión para continuar.",
        ),
      );
    return failure(e);
  }
}
