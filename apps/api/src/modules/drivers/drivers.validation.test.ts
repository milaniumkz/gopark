import test from "node:test";
import assert from "node:assert/strict";
import { BadRequestException } from "@nestjs/common";
import { DriversService } from "./drivers.service.js";
import type { AuditLogService } from "../audit/audit-log.service.js";
test("invalid driver phone is rejected before any account or audit is created",async()=>{
 let audits=0;const s=new DriversService({write:async()=>{audits++;}} as unknown as AuditLogService);
 for(const phone of["авп","abc","123","+"])await assert.rejects(()=>s.create({firstName:"Fixture",lastName:"Driver",phone}),e=>e instanceof BadRequestException&&e.getStatus()===400);
 assert.equal(audits,0);
});
