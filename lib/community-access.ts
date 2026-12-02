import type { Prisma } from "@prisma/client";
import type { CommunityActor } from "./community-actor";

type CommunityPatient = { id: string; email: string | null };
type CommunityReader = Pick<Prisma.TransactionClient, "patient" | "communityFeedPost">;

export function isCommunityDemoPatient(patient: CommunityPatient): boolean {
  const email = process.env.DEMO_PATIENT_EMAIL?.trim().toLowerCase();
  return !!email && patient.email?.trim().toLowerCase() === email;
}

// The review account has its own wall. Normal patients never see its test posts.
// Professional moderation remains available in the team panel.
export function patientCommunityPostWhere(patient: CommunityPatient): Prisma.CommunityFeedPostWhereInput {
  if (isCommunityDemoPatient(patient)) {
    return { published: true, patientAuthorId: patient.id };
  }
  const email = process.env.DEMO_PATIENT_EMAIL?.trim().toLowerCase();
  return {
    published: true,
    ...(email ? {
      OR: [
        { patientAuthorId: null },
        { patientAuthor: { email: null } },
        { patientAuthor: { email: { not: email } } },
      ],
    } : {}),
  };
}

// Apply the same boundary to direct comment/reaction requests, not only the UI.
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
