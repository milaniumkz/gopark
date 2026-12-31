import assert from "node:assert/strict";
import test from "node:test";
import { DashboardService } from "./dashboard.service.js";

for (const paid of [2300, 6900]) {
  test(`dashboard keeps charged amount separate from unpaid amount after payment of ${paid}`, async () => {
    const service = new DashboardService();
    Object.assign(service, {
      driverRepository: { list: async () => [{ id: "driver", status: "active" }] },
      carRepository: { list: async () => [] },
      incidentRepository: { list: async () => [] },
      statusRequestPolicyService: { getEffectiveCurrentStatuses: async () => ({ driver: "active" }),getEffectiveDebtPolicies:async()=>({driver:{currentDebt:6900-paid}}) },
      obligationRepository: {
        getOpenDueByDriversInPeriod: async () => 6900 - paid,
        getTotalDueByDriversInPeriod: async () => 6900,
        countPaidByDrivers: async () => 1,
        countUnpaidByDrivers: async () => 0,
      },
      paymentRepository: { list: async () => [{ driverId: "driver", status: "succeeded", paymentForDate: "2026-10-06", appliedAmount: paid }] },
    });
    const overview = await service.getOverview("today", null, "2026-10-06", "2026-10-06");
    assert.equal(overview.plannedPayment, 6900);
    assert.equal(overview.debt, 6900 - paid);
    assert.equal(overview.actualPayment, paid);
    assert.equal(overview.overpayment, 0);
  });
}

test("fleet counters follow vehicle-list filters, not open accident incidents or raw idle alone",async()=>{
 const service=new DashboardService();
 const cars=[{status:"office",assignedDriverId:null},{status:"free",assignedDriverId:null},{status:"office",assignedDriverId:"linked"},{status:"active_installment",assignedDriverId:"working"},{status:"repair",assignedDriverId:null},{status:"written_off",assignedDriverId:null}];
 Object.assign(service,{
  driverRepository:{list:async()=>[{id:"working",status:"active",creditBalance:0}]},carRepository:{list:async()=>cars},
  incidentRepository:{list:async()=>[{id:"old-dtp",status:"open",incidentType:"accident",title:"ДТП"}]},
  statusRequestPolicyService:{getEffectiveCurrentStatuses:async()=>({working:"active"}),getEffectiveDebtPolicies:async()=>({working:{currentDebt:120}})},
  obligationRepository:{getTotalDueByDriversInPeriod:async()=>500},
  paymentRepository:{list:async()=>[{driverId:"working",status:"succeeded",paymentForDate:"2026-12-31",amount:160,appliedAmount:100,unappliedAmount:60},{driverId:"working",status:"succeeded",paymentForDate:"2026-12-31",amount:120,appliedAmount:100,unappliedAmount:20},{driverId:"working",status:"failed",paymentForDate:"2026-12-31",appliedAmount:999,unappliedAmount:999}]},
 });
 const overview=await service.getOverview("today",null,"2026-12-31","2026-12-31");
 assert.equal(overview.vehicles.accident,0,"an accident incident is not a vehicle in accident status");
 assert.equal(overview.vehicles.idle,5,"free/offline vehicles are included, including unassigned ones");
 assert.equal(overview.vehicles.office,2,"office requires an unassigned free/office vehicle");
 assert.equal(overview.vehicles.installment,1,"legacy line statuses are included");
 assert.equal(overview.overpayment,80,"free balance equals unapplied successful payments in the period");
 assert.equal(overview.actualPayment,280,"actual receipts include the free credit part as in the payment list");assert.equal(overview.debt,120,"same effective debt policies as the driver list");
 assert.equal(overview.drivers.paid,1,"count distinct drivers, not thousands of obligations");assert.equal(overview.drivers.unpaid,1);
});
