import { redirect } from "next/navigation";
import { getActiveProfessional } from "@/lib/session";
import { BufferStudio } from "@/components/BufferStudio";
import { ContentNav } from "@/components/ContentNav";
export const dynamic = "force-dynamic";
export default async function Studio({ searchParams }: { searchParams: { piece?: string } }) {
  const member = await getActiveProfessional();
  if (member?.role !== "ceo") redirect("/fisio");
  return (
    <main className="min-w-0">
      <ContentNav active="buffer" role={member.role} />
      <BufferStudio pieceId={searchParams.piece} />
    </main>
  );
}
