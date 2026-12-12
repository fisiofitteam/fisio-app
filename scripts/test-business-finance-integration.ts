import assert from "node:assert/strict";
import test, { type TestContext } from "node:test";
import { prisma } from "../lib/prisma";
import { computeMonthlySalary } from "../lib/compensation";
import { computeBusinessMetrics, computeMonthlyBusinessMetrics } from "../lib/business-metrics";
import { calculateFinanceSummary, parseSpecificMonth, getPeriodRange } from "../lib/finance";
import { calculateSalesByCloser, calculateSalesMetrics } from "../lib/sales";
import { getFinanceLedger, type FinanceLedgerSources, type LedgerPeriod } from "../lib/finance-ledger";
import { moneyCents, roundMoney } from "../lib/money";

// Run with: node --import tsx scripts/test-business-finance-integration.ts
// All Prisma reads are mocked and fetch is forbidden. No DB/provider is called.
type FixtureRow = Record<string, any>;
type Fixture = Omit<FinanceLedgerSources, "renewals"> & {
  renewals: readonly (LedgerPeriod & { endDate?: Date; status?: string })[];
  inputs?: FixtureRow[];
  leads?: FixtureRow[];
  professionals?: FixtureRow[];
  patients?: FixtureRow[];
};
const date = (value: string) => new Date(value);
const monthRange = (year: number, month: number) => [
  new Date(Date.UTC(year, month, 1)), new Date(Date.UTC(year, month + 1, 1) - 1),
] as const;
const yearRange = (year: number) => [
  new Date(Date.UTC(year, 0, 1)), new Date(Date.UTC(year + 1, 0, 1) - 1),
] as const;

function matches(row: FixtureRow, where: FixtureRow | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, condition]) => {
    if (key === "OR") return (condition as FixtureRow[]).some((clause) => matches(row, clause));
    if (key === "AND") return (condition as FixtureRow[]).every((clause) => matches(row, clause));
    const actual = row[key];
    if (condition == null || typeof condition !== "object" || condition instanceof Date) {
      return actual === condition;
    }
    return Object.entries(condition).every(([operator, expected]) => {
      if (operator === "hasSome") return (expected as unknown[]).some(value => actual.includes(value));
      if (operator === "notIn") return !(expected as unknown[]).includes(actual);
      if (operator === "in") return (expected as unknown[]).includes(actual);
      if (operator === "not") return actual !== expected;
      if (operator === "gte") return actual != null && actual >= (expected as any);
      if (operator === "lte") return actual != null && actual <= (expected as any);
      return matches(actual ?? {}, { [operator]: expected });
    });
  });
}

function installFixture(t: TestContext, fixture: Fixture) {
  const savedFixture = structuredClone(fixture);
  const withPatient = (row: FixtureRow) => ({
    ...row, patient: { isTest: row.isTest ?? false, assignedProfessionalId: "coach" },
  });
  const patch = (delegate: object, method: string, handler: (args: any) => Promise<unknown>) => {
    // Prisma delegates expose methods through a Proxy; their own descriptors
    // contain undefined, which node:test mock.method cannot replace directly.
    const target = delegate as Record<string, (args: any) => Promise<unknown>>;
    const original = target[method];
    target[method] = handler;
    t.after(() => { target[method] = original; });
    assert.equal(target[method], handler, `Prisma ${method} read must be mocked before testing`);
  };
  const read = (rows: readonly FixtureRow[]) => async (args: any = {}) =>
    structuredClone(rows.filter((row) => matches(row, args.where)));

  patch(prisma.financeContractDeletion, "findMany", read((fixture.deletedContractIds ?? []).map(entryId => ({ entryId }))));
  patch(prisma.transaction, "findMany", read(fixture.transactions));
  patch(prisma.sale, "findMany", read(fixture.sales.map(withPatient)));
  patch(prisma.renewalCheckout, "findMany", read(fixture.checkouts.map(withPatient)));
  patch(prisma.subscriptionRenewal, "findMany", read(fixture.renewals.map(withPatient)));
  patch(prisma.businessMonthlyInput, "findMany", read(fixture.inputs ?? []));
  patch(prisma.lead, "findMany", read(fixture.leads ?? []));
  patch(prisma.lead, "count", async (args: any) =>
    (fixture.leads ?? []).filter((row) => matches(row, args.where)).length);
  patch(prisma.professional, "findMany", read(fixture.professionals ?? []));
  patch(prisma.patient, "findMany", read(fixture.patients ?? []));
  patch(prisma.transaction, "groupBy", async (args: any) => {
    const grouped = new Map<string | null, number>();
    for (const row of fixture.transactions.filter((tx) => matches(tx, args.where))) {
      grouped.set(row.patientId, (grouped.get(row.patientId) ?? 0) + row.amount);
    }
    return [...grouped].map(([patientId, amount]) => ({ patientId, _sum: { amount } }));
  });
  t.mock.method(globalThis, "fetch", async () => {
    throw new Error("Unexpected provider/network call in a read-only metrics test");
  });
  // Test cleanup restores methods even on failure. Assert the actual
  // source rows remain untouched as well as forbidding database/network IO.
  t.after(() => assert.deepEqual(fixture, savedFixture));
  return patch;
}

function program(
  paidAt: string, receiptDates: string[], amountCents = 120000,
  receiptAmounts = [400, 400, 400],
): Fixture {
  const at = date(paidAt);
  return {
    sales: [{ id: "sale", patientId: "patient", closerId: "closer", status: "paid",
      paidAt: at, amountCents, programType: "RECUPERA", durationMonths: 4, isReservation: false }],
    checkouts: [],
    renewals: [{ id: "initial", patientId: "patient", amountPaid: amountCents / 100,
      decidedAt: at, startDate: at, programType: "RECUPERA", periodMonths: 4, isReservation: false }],
    transactions: receiptDates.map((value, index) => ({
      id: `receipt-${index}`, type: "income_new", amount: receiptAmounts[index],
      occurredAt: date(value), patientId: "patient", professionalId: "closer",
      category: "RECUPERA 4M",
      description: `Cobro [ff-receipt:v1 provider=stripe receipt=in_${index} contract=sale:sale subscription=sub_1]`,
    })),
  };
}

test("integration: one 1200 contract, three 400 cash months, one annual alta", async (t) => {
  const fixture = program("2025-01-05T12:00:00Z", [
    "2025-01-05T12:00:00Z", "2025-02-05T12:00:00Z", "2025-03-05T12:00:00Z",
  ]);
  installFixture(t, fixture);
  const grid = await computeMonthlyBusinessMetrics(2025);
  assert.equal(grid.months.length, 12);
  assert.deepEqual(grid.months.slice(0, 3).map((row) => ({
    billed: row.billed, cash: row.income, altas: row.altasCount,
  })), [
    { billed: 1200, cash: 400, altas: 1 },
    { billed: 0, cash: 400, altas: 0 },
    { billed: 0, cash: 400, altas: 0 },
  ]);
  assert.deepEqual(grid.annual.altasByProgram, { RECUPERA: 1 });
  assert.deepEqual(grid.annual.altasRevenueByProgram, { RECUPERA: 1200 });
  assert.equal(grid.annual.altasCount, 1);
  assert.equal(grid.annual.billed, 1200);
  assert.equal(grid.annual.income, 1200);
  for (let month = 0; month < 3; month++) {
    const summary = await calculateFinanceSummary(...monthRange(2025, month));
    const business = await computeBusinessMetrics(...monthRange(2025, month));
    assert.equal(summary.billed, grid.months[month].billed);
    assert.equal(summary.income, grid.months[month].income);
    assert.equal(summary.countNew, grid.months[month].altasCount);
    assert.equal(business.billed, summary.billed);
    assert.equal(business.income, summary.income);
    assert.equal(business.newAltas, summary.countNew);
    assert.equal(business.newSaleRevenue, month === 0 ? 1200 : 0);
    assert.equal(business.ticketAvg, month === 0 ? 1200 : null);
    assert.equal(business.closerCommission, month === 0 ? 120 : 0);
  }
  const annual = await calculateFinanceSummary(...yearRange(2025));
  assert.equal(annual.billed, grid.annual.billed);
  assert.equal(annual.income, grid.annual.income);
  assert.equal(annual.countNew, grid.annual.altasCount);
  assert.equal(annual.collectedCountNew, 3);
});

test("integration: installments cross years without another sale or boundary loss", async (t) => {
  installFixture(t, program("2024-12-31T23:59:59.999Z", [
    "2024-12-31T23:59:59.999Z", "2025-01-01T00:00:00.000Z", "2025-02-01T00:00:00.000Z",
  ]));
  const firstYear = await computeMonthlyBusinessMetrics(2024);
  const secondYear = await computeMonthlyBusinessMetrics(2025);
  assert.deepEqual([firstYear.annual.billed, firstYear.annual.income, firstYear.annual.altasCount], [1200, 400, 1]);
  assert.deepEqual([secondYear.annual.billed, secondYear.annual.income, secondYear.annual.altasCount], [0, 800, 0]);
  assert.deepEqual(secondYear.months.slice(0, 2).map((row) => row.income), [400, 400]);
  const followingYear = await computeBusinessMetrics(...yearRange(2025));
  assert.equal(followingYear.newAltas, 0);
  assert.equal(followingYear.billed, 0);
  assert.equal(followingYear.income, 800);
  const followingJanuary = await calculateFinanceSummary(...monthRange(2025, 0));
  assert.equal(followingJanuary.billedNew, 0);
  assert.equal(followingJanuary.incomeNew, 400);
});

test("integration: cents and expenses reconcile between monthly grid and annual summary", async (t) => {
  const fixture = program("2025-01-01T00:00:00Z", [
    "2025-01-01T00:00:00Z", "2025-02-01T00:00:00Z", "2025-03-01T00:00:00Z",
  ], 100001, [333.33, 333.33, 333.35]);
  fixture.transactions = [...fixture.transactions, {
    id: "expense", type: "expense", amount: 0.03,
    occurredAt: date("2025-01-31T23:59:59.999Z"), patientId: null, professionalId: null,
  }];
  installFixture(t, fixture);
  const grid = await computeMonthlyBusinessMetrics(2025);
  const annual = await calculateFinanceSummary(...yearRange(2025));
  assert.equal(grid.annual.billed, 1000.01);
  assert.equal(grid.annual.income, 1000.01);
  assert.equal(grid.months[0].expense, 0.03);
  assert.equal(grid.months[0].profit, 333.30);
  assert.equal(grid.annual.profit, 999.98);
  assert.equal(annual.billed, grid.annual.billed);
  assert.equal(annual.income, grid.annual.income);
  assert.equal(annual.expense, grid.annual.expense);
  assert.equal(annual.profit, grid.annual.profit);
});

test("integration: sub-cent movements round individually before any monthly, category or annual sum", async (t) => {
  const fixture: Fixture = { sales: [], checkouts: [], renewals: [], transactions: [0, 1].flatMap((month) =>
    ["expense", "income_new", "income_other"].map((type) => ({
      id: `fraction-${type}-${month}`, type, amount: 10.004,
      occurredAt: new Date(Date.UTC(2025, month, 5)), patientId: null, professionalId: null,
      description: "cuota histórica", category: "otros",
    }))),
  };
  installFixture(t, fixture);
  const grid = await computeMonthlyBusinessMetrics(2025);
  const annual = await calculateFinanceSummary(...yearRange(2025));
  const ledger = await getFinanceLedger(...yearRange(2025));
  assert.deepEqual(grid.months.slice(0, 2).map((row) => [row.expense, row.income]), [[10, 20], [10, 20]]);
  assert.equal(grid.annual.expense, 20);
  assert.equal(grid.annual.income, 40);
  assert.equal(annual.expense, grid.annual.expense);
  assert.equal(annual.income, grid.annual.income);
  assert.equal(annual.incomeNew, 20);
  assert.equal(annual.incomeOther, 20);
  assert.equal(annual.profit, grid.annual.profit);
  assert.ok([...ledger.expenseEntries, ...ledger.receiptEntries].every((row) => row.amount === 10));
  assert.ok(ledger.warnings.some((warning) => warning.includes("6 movimientos históricos tienen fracciones de céntimo")));
  assert.ok(fixture.transactions.every((row) => row.amount === 10.004));
});

test("integration: decimal half-cents and negative cash/expense adjustments round symmetrically", async (t) => {
  for (const [value, expected] of [[1.005, 101], [10.075, 1008], [-1.005, -101], [-10.075, -1008]]) {
    assert.equal(moneyCents(value), expected);
    assert.equal(roundMoney(value), expected / 100);
  }
  const fixture: Fixture = { sales: [], checkouts: [], renewals: [], transactions: [0, 1].flatMap((month) =>
    ["expense", "income_other"].flatMap((type) => [1.005, 10.075].map((amount, index) => ({
      id: `half-${type}-${month}-${index}`, type, amount: month ? -amount : amount,
      occurredAt: new Date(Date.UTC(2025, month, 5)), patientId: null, professionalId: null,
      description: "cuota histórica",
    })))),
  };
  installFixture(t, fixture);
  const grid = await computeMonthlyBusinessMetrics(2025);
  const annual = await calculateFinanceSummary(...yearRange(2025));
  assert.deepEqual(grid.months.slice(0, 2).map((row) => [row.expense, row.income]), [[11.09, 11.09], [-11.09, -11.09]]);
  assert.equal(grid.annual.expense, 0);
  assert.equal(grid.annual.income, 0);
  assert.equal(annual.expense, grid.annual.expense);
  assert.equal(annual.income, grid.annual.income);
  assert.equal(annual.collectedCountOther, 4);
});

test("integration: ordinary Float noise does not produce sub-cent warnings", async (t) => {
  installFixture(t, { sales: [], checkouts: [], renewals: [], transactions: [{
    id: "binary-noise", type: "expense", amount: 0.1 + 0.2,
    occurredAt: new Date("2025-01-05T12:00:00Z"), patientId: null, professionalId: null,
  }] });
  const ledger = await getFinanceLedger(...yearRange(2025));
  assert.equal(ledger.expenseEntries[0].amount, 0.3);
  assert.ok(!ledger.warnings.some((warning) => warning.includes("fracciones de céntimo")));
});

test("integration: retention decisions do not manufacture renewal cash", async (t) => {
  const fixture = program("2024-09-01T00:00:00Z", ["2024-09-01T00:00:00Z"], 120000, [1200]);
  fixture.renewals = [
    { ...fixture.renewals[0], endDate: date("2025-01-01T00:00:00Z"), status: "finished" },
    { id: "follow-up", patientId: "patient", amountPaid: 900,
      decidedAt: date("2025-01-01T00:00:00Z"), startDate: date("2025-01-01T00:00:00Z"),
      endDate: date("2025-07-01T00:00:00Z"), status: "active", programType: "CONSOLIDA",
      periodMonths: 6, isReservation: false },
  ];
  fixture.patients = [{ id: "patient", assignedProfessionalId: "coach", isTest: false }];
  installFixture(t, fixture);
  const monthly = await computeMonthlyBusinessMetrics(2025);
  const summary = await computeBusinessMetrics(...monthRange(2025, 0));
  assert.equal(monthly.months[0].renewedCount, 1);
  assert.equal(monthly.months[0].billedRenewal, 900);
  assert.equal(monthly.months[0].incomeRenewal, 0);
  assert.equal(summary.renewedCount, 1);
  assert.equal(summary.billedRenewal, 900);
  assert.equal(summary.income, 0);
  assert.equal(summary.newAltas, 0);
});

test("integration: sales confirmed after the won decision stay in their billing month and closer", async (t) => {
  const fixture = program("2025-02-05T12:00:00Z", ["2025-02-05T12:00:00Z"], 120000, [400]);
  fixture.leads = [{
    id: "lead", closerId: "closer", status: "won",
    callScheduledAt: date("2025-01-30T12:00:00Z"), decidedAt: date("2025-01-31T12:00:00Z"),
    convertedPatient: { id: "patient", programType: "RECUPERA" },
  }];
  installFixture(t, fixture);
  const january = await calculateSalesMetrics(...monthRange(2025, 0), "closer");
  const february = await calculateSalesMetrics(...monthRange(2025, 1), "closer");
  const otherCloser = await calculateSalesMetrics(...monthRange(2025, 1), "someone-else");
  assert.equal(january.won, 1);
  assert.equal(january.revenue, 0);
  assert.equal(january.ticketAvg, null);
  assert.equal(february.won, 0);
  assert.equal(february.revenue, 1200);
  assert.equal(february.ticketAvg, 1200);
  assert.equal(otherCloser.revenue, 0);
});

test("integration: a receipt at the final millisecond of a reporting period is retained", async (t) => {
  const ranges = [parseSpecificMonth("2024-02")!, ...(["month", "quarter", "year"] as const).map(getPeriodRange)];
  const fixture: Fixture = {
    sales: [], checkouts: [], renewals: [],
    transactions: ranges.map((range, index) => ({
      id: `boundary-${index}`, type: "income_other", amount: 17.25,
      occurredAt: range.end, patientId: null, professionalId: null,
      category: null, description: "Movimiento manual",
    })),
  };
  installFixture(t, fixture);
  for (const range of ranges) {
    assert.equal(range.end.getMilliseconds(), 999);
    const expected = fixture.transactions.filter((tx) => tx.occurredAt >= range.start && tx.occurredAt <= range.end)
      .reduce((sum, tx) => sum + tx.amount, 0);
    const summary = await calculateFinanceSummary(range.start, range.end);
    assert.equal(summary.income, expected);
  }
});

test("free test period and paid signal don't make the first verified program a renewal or a loss", async (t) => {
  const before = date("2025-09-01T12:00:00Z"), paid = date("2025-11-01T12:00:00Z"), next = date("2026-02-28T12:00:00Z");
  const paidPeriod = { id: "first-program", patientId:"test-athlete", isReservation:false, status:"active",
    programType:"RECUPERA",periodMonths:4, startDate:paid,endDate:next,decidedAt:paid,amountPaid:1097 };
  const patch = installFixture(t,{
    patients:[{id:paidPeriod.patientId,isTest:false,assignedProfessionalId:"coach"}],sales:[],
    renewals:[
      {...paidPeriod,id:"test-access",status:"assessment_only",amountPaid:null,decidedAt:before,startDate:before,endDate:paid},
      {...paidPeriod,id:"deposit",isReservation:true,status:"reserved",periodMonths:0,amountPaid:100,decidedAt:before,startDate:before,endDate:paid,reservationConsumedAt:paid},
      paidPeriod,
      {...paidPeriod,id:"real-continuation",decidedAt:next,startDate:next,endDate:date("2026-06-28T12:00:00Z"),amountPaid:500},
    ],
    checkouts:[{id:"verified-link",status:"paid",patientId:paidPeriod.patientId,amountCents:109700,grossAmountCents:109700,
      depositAppliedCents:0,paidAt:paid,isReservation:false,isInitialSale:true,renewalId:paidPeriod.id,
      createdById:"closer",programType:"RECUPERA",durationMonths:4}],
    transactions:[
      {id:"paid-signal",type:"income_new",patientId:paidPeriod.patientId,professionalId:"closer",amount:100,occurredAt:before,description:"Alta - Caso sintético"},
      {id:"first-installment",type:"income_new",patientId:paidPeriod.patientId,professionalId:"closer",amount:182.83,occurredAt:paid,description:"Pago [ff-receipt:v1 provider=stripe receipt=inv_fake contract=renewal:verified-link]"},
    ],
  });
  const month = await computeMonthlyBusinessMetrics(2025);
  assert.equal(month.months[8].altasCount,0);
  assert.equal(month.months[8].incomeNew,100);
  assert.equal(month.months[10].billedNew,1097);
  assert.equal(month.months[10].incomeNew,182.83);
  assert.equal(month.months[10].renewedCount,0); assert.equal(month.months[10].lostCount,0);
  assert.equal(month.annual.altasCount,1);
  const nextYear=await computeMonthlyBusinessMetrics(2026);
  assert.equal(nextYear.months[1].renewedCount,1);

  patch(prisma.compensation, "findUnique", async () => ({
    baseSalary: 0, perActivePatient: 0, renewalOwnPct: 10, renewalOthersPct: 0,
    newSaleCommissionPct: 0, newSaleScope: "own", notes: null,
  }));
  patch(prisma.patient, "count", async () => 0);
  patch(prisma.professionalLeave, "findMany", async () => []);
  patch(prisma.payrollAdjustment, "findMany", async () => []);
  const initialSalary = await computeMonthlySalary("coach", 2025, 10);
  const continuingSalary = await computeMonthlySalary("coach", 2026, 1);
  assert.deepEqual([initialSalary.renewalOwnCount, initialSalary.breakdown.renewals], [0, 0]);
  assert.deepEqual([continuingSalary.renewalOwnCount, continuingSalary.breakdown.renewals], [1, 50]);
});


test("deleted billing stays excluded from monthly and annual summaries while cash is preserved", async (t) => {
  const fixture = program("2025-01-05T12:00:00Z", ["2025-01-05T12:00:00Z", "2025-02-05T12:00:00Z", "2025-03-05T12:00:00Z"]);
  fixture.deletedContractIds = ["sale:sale"];
  installFixture(t, fixture);
  const month = await calculateFinanceSummary(...monthRange(2025, 0));
  const year = await calculateFinanceSummary(...yearRange(2025));
  assert.equal(month.billed, 0);
  assert.equal(month.income, 400);
  assert.equal(year.billed, 0);
  assert.equal(year.countNew, 0);
  assert.equal(year.income, 1200);
});

test("sales breakdown includes active secondary closers once and preserves historical attribution", async (t) => {
  const at = date("2025-01-05T12:00:00Z");
  const fixture = program(at.toISOString(), []);
  const base = { active: true, deletedAt: null, role: "closer", extraRoles: [] };
  fixture.professionals = [
    { ...base, id: "ceo", role: "ceo", extraRoles: ["closer"] },
    { ...base, id: "closer", role: "fisio", extraRoles: ["closer"] },
    { ...base, id: "inactive", active: false },
    { ...base, id: "former", deletedAt: at },
    { ...base, id: "coach", role: "fisio" },
  ];
  fixture.leads = ["closer", "former"].map(closerId => ({
    closerId, callScheduledAt: at, decidedAt: at, status: "won",
  }));
  installFixture(t, fixture);
  const range = monthRange(2025, 0);
  const rows = await calculateSalesByCloser(...range);
  assert.deepEqual(rows.map(r => [r.id, r.scheduled, r.won, r.revenue]), [
    ["ceo", 0, 0, 0], ["closer", 1, 1, 1200],
  ]);
  assert.equal((await calculateSalesMetrics(...range)).won, 2);
});
