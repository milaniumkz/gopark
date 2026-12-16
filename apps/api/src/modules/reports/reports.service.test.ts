import test from "node:test";
import assert from "node:assert/strict";
import { ReportsService } from "./reports.service.js";

test("report period limits operation counts and batches scoped obligation totals", async () => {
  const service = new ReportsService();
  const calls: unknown[][] = [];
  Object.assign(service, {
    driverRepository: { listByCompany: async (company: string) => {
      assert.equal(company, "TEST");
      return [{ id: "driver-1" }];
    } },
    incidentRepository: { listByCompany: async () => [
      { status: "open", occurredAt: "2026-12-10T12:00:00Z" },
      { status: "open", occurredAt: "2026-12-20T12:00:00Z" },
      { status: "closed", occurredAt: "2026-12-10T12:00:00Z" },
    ] },
    payoutRepository: { listByCompany: async () => [
      { status: "requested", createdAt: "2026-12-10T12:00:00Z" },
      { status: "requested", createdAt: "2026-12-20T12:00:00Z" },
    ] },
    outboxRepository: { listByCompany: async () => [
      { status: "pending", createdAt: "2026-12-10T12:00:00Z" },
      { status: "pending", createdAt: "2026-12-20T12:00:00Z" },
    ] },
    obligationRepository: {
      getTotalDueByDriversInPeriod: async (...args: unknown[]) => { calls.push(args); return 10000; },
      getTotalPaidByDriversInPeriod: async (...args: unknown[]) => { calls.push(args); return 6000; },
      getBasePolicies: async () => ({ "driver-1": { overdueDebt: 4000 } }),
    },
  });
  assert.deepEqual(await service.getOverview("TEST", "2026-12-01", "2026-12-10"), {
    collectionRatePercent: 60, overdueDebtTotal: 4000, openIncidentsCount: 1,
    requestedPayoutsCount: 1, pendingOutboxCount: 1,
  });
  assert.deepEqual(calls, [
    [["driver-1"], "2026-12-01", "2026-12-10"],
    [["driver-1"], "2026-12-01", "2026-12-10"],
  ]);
  await assert.rejects(service.getOverview("TEST", "2026-02-30", "2026-03-01"), /корректный период/);
  await assert.rejects(service.getOverview("TEST", "2026-12-20", "2026-12-01"), /позже/);
});
