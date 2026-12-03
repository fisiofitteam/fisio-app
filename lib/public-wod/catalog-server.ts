import { prisma } from "@/lib/prisma";
import type { LibraryCategory } from "./catalog";
// The same live category rules used by the patient adapter. No copied substitutions.
export async function getPublicWodCatalog(): Promise<LibraryCategory[]> {
  return prisma.movementCategory.findMany({
    select: { id:true, name:true, slug:true,
      movements:{select:{id:true,canonicalName:true,displayName:true,aliases:true,isOverhead:true,isKipping:true}},
      levels:{orderBy:{order:"asc"},select:{id:true,name:true,order:true,rules:{select:{id:true,movementId:true,state:true,substitutionText:true,loadConstraint:true,physioWarning:true}}}},
    },
    orderBy:{order:"asc"},
  });
}
