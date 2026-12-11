import type { FinanceLedgerEntry } from "./finance-ledger";

type Dependencies = {
  findEntry: (id: string) => Promise<FinanceLedgerEntry | undefined>;
  isDeleted: (id: string) => Promise<boolean>;
  saveDeletion: (id: string, actorId: string, entry: FinanceLedgerEntry) => Promise<void>;
};

export async function deleteFinanceContract(
  actor: { id: string; role: string } | null,
  id: string | null,
  deps: Dependencies,
): Promise<{ status: number; error?: string }> {
  if (!actor) return { status: 401, error: "Inicia sesión para continuar." };
  if (actor.role !== "ceo") return { status: 403, error: "Solo el CEO puede eliminar registros de facturación." };
  if (!id || id.length > 300 || !/^(sale|renewal|period|transaction):[^\s]+$/.test(id)) {
    return { status: 400, error: "El registro de facturación no es válido." };
  }
  if (await deps.isDeleted(id)) return { status: 200 };
  const entry = await deps.findEntry(id);
  if (!entry) return { status: 404, error: "El registro ya no está en la facturación. Actualiza la página." };
  await deps.saveDeletion(id, actor.id, entry);
  return { status: 200 };
}
