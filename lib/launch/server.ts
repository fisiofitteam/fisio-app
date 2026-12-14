import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional, getSessionUser } from "@/lib/auth";
import {
  COOKIE as WOD_COOKIE,
  hashToken,
  newToken,
  requireProfile,
  PublicWodError,
  json,
  failure,
} from "@/lib/public-wod/server";
import {
  ACTIVITIES,
  CAMPAIGN,
  CLASS_DATE,
  CONSENT_VERSION,
  DEFAULT_CONFIG,
  configSchema,
  isOpen,
  type LaunchState,
  type LaunchConfig,
  type SavedResponse,
} from "./contracts";
import type { LaunchAccount, LaunchResponse, Prisma } from "@prisma/client";
export { PublicWodError as LaunchError, json, failure };
export const COOKIE = "fisio-launch";
const CONFIG_KEY = "launch-recupera-2027";
const SESSION_SECONDS = 90 * 86400;
export type Identity = {
  account: LaunchAccount | null;
  email: string;
  name: string;
  patientId?: string;
  wodProfileId?: string;
};
export async function getConfig(): Promise<LaunchConfig> {
  const row = await prisma.landingConfig.findUnique({
    where: { id: CONFIG_KEY },
  });
  return row ? configSchema.parse(JSON.parse(row.content)) : DEFAULT_CONFIG;
}
export async function saveConfig(config: LaunchConfig) {
  await prisma.landingConfig.upsert({
    where: { id: CONFIG_KEY },
    create: { id: CONFIG_KEY, content: JSON.stringify(config) },
    update: { content: JSON.stringify(config) },
  });
}
export async function getIdentity(): Promise<Identity | null> {
  const token = cookies().get(COOKIE)?.value;
  if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
    const row = await prisma.launchSession.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { account: true },
    });
    if (row && row.expiresAt > new Date())
      return {
        account: row.account,
        email: row.account.email,
        name: row.account.name,
      };
  }
  const user = await getSessionUser();
  if (user?.kind === "patient" && user.patient.email) {
    const email = user.patient.email.trim().toLowerCase();
    const account = await prisma.launchAccount.findUnique({ where: { email } });
    return {
      account,
      email,
      name: user.patient.fullName,
      patientId: user.patient.id,
    };
  }
  if (cookies().has(WOD_COOKIE)) {
    try {
      const profile = await requireProfile();
      // Only password accounts have an established login identity.
      if (profile.loginEmail && profile.passwordHash) {
        const account = await prisma.launchAccount.findUnique({
          where: { email: profile.loginEmail },
        });
        return {
          account,
          email: profile.loginEmail,
          name: profile.name,
          wodProfileId: profile.id,
        };
      }
    } catch (e) {
      if (!(e instanceof PublicWodError && e.status === 401)) throw e;
    }
  }
  return null;
}
export async function makeSession(
  tx: Prisma.TransactionClient,
  accountId: string,
) {
  const token = newToken();
  await tx.launchSession.create({
    data: {
      accountId,
      tokenHash: hashToken(token),
      expiresAt: new Date(Date.now() + SESSION_SECONDS * 1000),
    },
  });
  await tx.launchSession.deleteMany({
    where: { accountId, expiresAt: { lte: new Date() } },
  });
  return token;
}
export function setCookie(token: string) {
  cookies().set(COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_SECONDS,
  });
}
export async function logout() {
  const token = cookies().get(COOKIE)?.value;
  if (token)
    await prisma.launchSession.deleteMany({
      where: { tokenHash: hashToken(token) },
    });
  cookies().set(COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}
export async function enroll(
  tx: Prisma.TransactionClient,
  accountId: string,
  fromLanding: boolean,
) {
  // A retry or a returning participant must never attribute a second conversion.
  const id = newToken();
  const saved = await tx.launchEnrollment.upsert({
    where: { campaignId_accountId: { campaignId: CAMPAIGN, accountId } },
    create: {
      id,
      fromLanding,
      campaignId: CAMPAIGN,
      accountId,
      consentVersion: CONSENT_VERSION,
    },
    update: {},
  });
  return saved.id === id;
}
export async function requireEnrollment() {
  const identity = await getIdentity();
  if (!identity?.account)
    throw new PublicWodError(401, "Entra en tu cuenta para continuar.");
  const row = await prisma.launchEnrollment.findUnique({
    where: {
      campaignId_accountId: {
        campaignId: CAMPAIGN,
        accountId: identity.account.id,
      },
    },
  });
  if (!row)
    throw new PublicWodError(
      403,
      "Confirma tu inscripción para entrar en el reto.",
    );
  return row;
}
export function responseDTO(r: LaunchResponse): SavedResponse {
  return {
    answers: JSON.parse(r.answersJson),
    step: r.step,
    revision: r.revision,
    completedAt: r.completedAt?.toISOString() || null,
  };
}
export function stateDTO(
  config: LaunchConfig,
  now: Date,
  identity: { name: string } | null,
  enrolled: boolean,
  welcomeCompleted: boolean,
  responses: LaunchResponse[] = [],
): LaunchState {
  return {
    now: now.toISOString(),
    registrationOpen: config.registrationOpen,
    whatsappUrl: enrolled ? config.whatsappUrl : "",
    identity,
    enrolled,
    welcomeCompleted,
    welcomeVideo: enrolled ? config.welcomeVideo : "",
    classOpen: isOpen(CLASS_DATE, now),
    liveUrl: enrolled && isOpen(CLASS_DATE, now) ? config.liveUrl : "",
    activities: ACTIVITIES.map((a) => {
      const locked = !isOpen(a.date, now);
      const response = responses.find((r) => r.activityId === a.id);
      return {
        ...a,
        locked,
        questions: enrolled && !locked ? a.questions : [],
        video:
          enrolled && !locked
            ? config.activityVideos[
                a.id as keyof LaunchConfig["activityVideos"]
              ]
            : "",
        response:
          enrolled && !locked && response ? responseDTO(response) : null,
      };
    }),
  };
}
export async function getState(): Promise<LaunchState> {
  const [config, identity] = await Promise.all([getConfig(), getIdentity()]);
  const enrollment = identity?.account
    ? await prisma.launchEnrollment.findUnique({
        where: {
          campaignId_accountId: {
            campaignId: CAMPAIGN,
            accountId: identity.account.id,
          },
        },
        include: { responses: true },
      })
    : null;
  return stateDTO(
    config,
    new Date(),
    identity ? { name: identity.name } : null,
    !!enrollment,
    !!enrollment?.welcomeCompletedAt,
    enrollment?.responses,
  );
}
export async function requireManager() {
  const pro = await getActiveProfessional();
  if (!pro)
    throw new PublicWodError(401, "Inicia sesión con tu cuenta del equipo.");
  if (!pro.isManager)
    throw new PublicWodError(
      403,
      "Esta información está disponible para dirección y Head Success.",
    );
  return pro;
}
