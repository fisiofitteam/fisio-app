import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashToken } from "@/lib/public-wod/server";
import { CAMPAIGN, VISIT_SECONDS, VISIT_VERSION } from "./contracts";

export const VISITOR_COOKIE = "ff-recupera-2027-visit";
export function visitKey(token = cookies().get(VISITOR_COOKIE)?.value) {
  return token && /^[A-Za-z0-9_-]{43}$/.test(token)
    ? hashToken(CAMPAIGN + ":" + token)
    : null;
}
export function setVisitor(token: string) {
  cookies().set(VISITOR_COOKIE, token, {
    path: "/api/reto-recupera",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: token ? VISIT_SECONDS : 0,
  });
}

// Runs only after the account transaction commits. Analytics cannot roll it back.
export async function markConversion() {
  const id = visitKey();
  if (!id) return;
  await prisma.launchVisit
    .updateMany({
      where: {
        id,
        campaignId: CAMPAIGN,
        consentVersion: VISIT_VERSION,
        converted: false,
      },
      data: { converted: true },
    })
    .catch(() => {
      console.warn("RECUPERA: no se pudo contabilizar una conversión.");
    });
}
