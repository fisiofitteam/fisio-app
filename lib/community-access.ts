import type { Prisma } from "@prisma/client";
import type { CommunityActor } from "./community-actor";
import { isReviewPatientEmail, reviewPatientEmails } from "./review-patient-access";

type CommunityPatient = { id: string; email: string | null };
type CommunityReader = Pick<Prisma.TransactionClient, "patient" | "communityFeedPost">;

export function isCommunityDemoPatient(patient: CommunityPatient): boolean {
  return isReviewPatientEmail(patient.email);
}

// Each review account has its own wall. Normal patients never see test posts.
export function patientCommunityPostWhere(patient: CommunityPatient): Prisma.CommunityFeedPostWhereInput {
  if (isCommunityDemoPatient(patient)) return { published: true, patientAuthorId: patient.id };
  const emails = reviewPatientEmails();
  return {
    published: true,
    ...(emails.length ? {
      OR: [
        { patientAuthorId: null },
        { patientAuthor: { email: null } },
        { patientAuthor: { email: { notIn: emails, mode: "insensitive" } } },
      ],
    } : {}),
  };
}

// Protect direct comment/reaction requests as well as the visible feed.
export async function canAccessCommunityPost(db: CommunityReader, actor: CommunityActor, postId: string): Promise<boolean> {
  if (actor.kind === "professional") return true;
  const patient = await db.patient.findUnique({
    where: { id: actor.patientId },
    select: { id: true, email: true },
  });
  if (!patient) return false;
  return !!(await db.communityFeedPost.findFirst({
    where: { AND: [{ id: postId }, patientCommunityPostWhere(patient)] },
    select: { id: true },
  }));
}