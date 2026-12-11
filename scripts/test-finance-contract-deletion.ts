import assert from "node:assert/strict";
import test from "node:test";
import { deleteFinanceContract } from "../lib/finance-contract-deletion";
import type { FinanceLedgerEntry } from "../lib/finance-ledger";
const entry: FinanceLedgerEntry = { id: "sale:one", type: "income_new", amount: 597,
  occurredAt: new Date(), patientId: "patient", professionalId: null, programType: "CONSOLIDA", source: "sale" };
const actor = { id: "ceo", role: "ceo" };

test("unauthorized actors cannot read or change financial records", async () => {
  const forbidden = async (): Promise<never> => { throw new Error("must not access storage"); };
  const deps = { findEntry: forbidden, isDeleted: forbidden, saveDeletion: forbidden };
  assert.equal((await deleteFinanceContract(null, entry.id, deps)).status, 401);
  for (const role of ["fisio", "head_coach", "closer", "patient"]) {
    assert.equal((await deleteFinanceContract({ id: "other", role }, entry.id, deps)).status, 403);
  }
  for (const id of [null, "", "bad:one", "sale:", "sale:one two"]) {
    assert.equal((await deleteFinanceContract(actor, id, deps)).status, 400);
  }
});
test("CEO deletion preserves original snapshot, is idempotent and rejects missing entries", async () => {
  const deleted = new Map<string, { actorId: string; snapshot: FinanceLedgerEntry }>();
  const deps = {
    isDeleted: async (id: string) => deleted.has(id),
    findEntry: async (id: string) => id === entry.id ? entry : undefined,
    saveDeletion: async (id: string, actorId: string, snapshot: FinanceLedgerEntry) => { deleted.set(id, { actorId, snapshot }); },
  };
  assert.equal((await deleteFinanceContract(actor, "sale:missing", deps)).status, 404);
  assert.equal(deleted.size, 0);
  assert.equal((await deleteFinanceContract(actor, entry.id, deps)).status, 200);
  assert.deepEqual(deleted.get(entry.id), { actorId: actor.id, snapshot: entry });
  assert.equal((await deleteFinanceContract(actor, entry.id, deps)).status, 200);
  assert.equal(deleted.size, 1);
});
