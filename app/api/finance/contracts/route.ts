import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getActiveProfessional } from "@/lib/session";
import { getFinanceLedger } from "@/lib/finance-ledger";
import { deleteFinanceContract } from "@/lib/finance-contract-deletion";

export async function DELETE(req: NextRequest) {
  const result = await deleteFinanceContract(
    await getActiveProfessional(), req.nextUrl.searchParams.get("id"), {
      isDeleted: async (entryId) => !!await prisma.financeContractDeletion.findUnique({ where: { entryId } }),
      findEntry: async (id) => (await getFinanceLedger(new Date("1970-01-01"), new Date("9999-12-31")))
        .billedEntries.find((entry) => entry.id === id),
      saveDeletion: async (entryId, deletedBy, entry) => {
        await prisma.financeContractDeletion.upsert({
          where: { entryId }, update: {},
          create: { entryId, deletedBy, snapshot: JSON.stringify(entry) },
        });
      },
    },
  );
  if (result.error) return NextResponse.json({ error: result.error }, { status: result.status });
  revalidatePath("/fisio", "layout");
  return NextResponse.json({ ok: true });
}
