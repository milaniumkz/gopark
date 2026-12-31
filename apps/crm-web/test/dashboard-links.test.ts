import test from "node:test";
import assert from "node:assert/strict";
import {dashboardListHref,dashboardNavigationPeriod} from "../src/lib/dashboard-links.js";
import {matchesVehicleStatus,countVehicleStatuses} from "@gopark/contracts";
test("each fleet count equals its list, including office, legacy states, unassigned and overlapping offline states",()=>{
 const cars=[{status:"free"},{status:"office"},{status:"office",assignedDriverId:"d"},{status:"assigned",assignedDriverId:"d"},{status:"active_installment"},{status:"repair"},{status:"accident"},{status:"impound"},{status:"written_off"},{status:"sold"}];
 const counts=countVehicleStatuses(cars);
 for(const [status,value]of Object.entries(counts))assert.equal(cars.filter(c=>matchesVehicleStatus(c,status)).length,value,status);
 assert.equal(counts.office,2);assert.equal(counts.idle,7);assert.equal(counts.assigned,2);
});
test("drilldown preserves its status and company and explicitly resets a remembered period for current lists",()=>{
 const href=dashboardListHref('/vehicles?status=idle','ГОУ Парк');const p=new URLSearchParams(href.split('?')[1]);
 assert.equal(p.get('status'),'idle');assert.equal(p.get('companyName'),'ГОУ Парк');assert.deepEqual(dashboardNavigationPeriod(p.toString()),{from:'',to:''});
 assert.equal(new URLSearchParams(dashboardListHref('/users?role=all','all').split('?')[1]).get('role'),'all');
 assert.equal(dashboardNavigationPeriod('?status=idle'),null,'normal section filters remain untouched');
});
test("financial drilldown overrides the target period with the exact dashboard dates",()=>{
 assert.deepEqual(dashboardNavigationPeriod('?source=dashboard&paymentDateFrom=2026-12-01&paymentDateTo=2026-12-31'),{from:'2026-12-01',to:'2026-12-31'});
 assert.deepEqual(dashboardNavigationPeriod('?source=dashboard&dueDateFrom=2026-12-31'),{from:'2026-12-31',to:'2026-12-31'});
});

test("terminated counters include the same problem-contract group as the contract list",async()=>{
 const {matchesContractStatus}=await import("@gopark/contracts");
 assert.equal([{status:"active"},{status:"terminated"},{status:"defaulted"},{status:"closed"}].filter(c=>matchesContractStatus(c,"terminated")).length,2);
});
