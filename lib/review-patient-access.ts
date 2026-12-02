import { timingSafeEqual } from "node:crypto";
import type { Prisma } from "@prisma/client";

function normalized(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
export function reviewPatientEmails(): string[] {
  return [...new Set([process.env.DEMO_PATIENT_EMAIL, process.env.PLAY_REVIEW_PATIENT_EMAIL]
    .map(normalized).filter(Boolean))];
}
export function isReviewPatientEmail(email: unknown): boolean {
  return reviewPatientEmails().includes(normalized(email));
}

// A separate Play account never turns a real patient into a fixed-code login.
// Existing Apple review credentials remain unchanged.
export function reviewPatientLoginWhere(email: unknown, code: unknown): Prisma.PatientWhereInput | null {
  const accountEmail = normalized(email);
  const supplied = typeof code === "string" ? code.trim() : "";
  const accounts = [
    { email: normalized(process.env.DEMO_PATIENT_EMAIL), code: process.env.DEMO_PATIENT_CODE?.trim(), testOnly: false },
    { email: normalized(process.env.PLAY_REVIEW_PATIENT_EMAIL), code: process.env.PLAY_REVIEW_PATIENT_CODE?.trim(), testOnly: true },
  ];
  for (const account of accounts) {
    if (!account.email || !account.code || account.email !== accountEmail) continue;
    if (account.testOnly && !/^\d{6}$/.test(account.code)) continue;
    const a = Buffer.from(supplied), b = Buffer.from(account.code);
    if (a.length !== b.length || !timingSafeEqual(a, b)) continue;
    return { email: { equals: accountEmail, mode: "insensitive" }, ...(account.testOnly ? { isTest: true } : {}) };
  }
  return null;
}

export function reviewChallengeResultsWhere(patient: { id: string; email: string | null }): Prisma.MonthlyChallengeResultWhereInput {
  if (isReviewPatientEmail(patient.email)) return { patientId: patient.id };
  const emails = reviewPatientEmails();
  return emails.length ? { patient: { OR: [{ email: null }, { email: { notIn: emails, mode: "insensitive" } }] } } : {};
}