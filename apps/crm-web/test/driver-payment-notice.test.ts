import test from "node:test";
import assert from "node:assert/strict";
import { getDriverPaymentNotice } from "../src/lib/driver-payment-notice.js";

test("small first remainder does not replace full arrears across months", () => {
  const debt = { driverId: "fixture", totalDebt: 100000, creditBalance: 0,
    overdueDebt: 48500, nextPaymentAmount: 200, nextPaymentDate: "2026-11-19",
    overdueSinceDate: "2026-11-19", overdueUntilDate: "2026-12-16" };
  assert.deepEqual(getDriverPaymentNotice(debt), {
    title: "Общая просрочка", amount: 48500, overdue: true, from: "2026-11-19", to: "2026-12-16",
  });
  assert.equal(getDriverPaymentNotice({...debt, overdueDebt: 46200})?.amount, 46200);
  assert.equal(getDriverPaymentNotice({...debt, overdueDebt: 0, nextPaymentDate: "2026-12-18"})?.title, "Ближайшее обязательство");
  assert.equal(getDriverPaymentNotice({...debt, overdueDebt: 0, nextPaymentAmount: 0}), null);
});
