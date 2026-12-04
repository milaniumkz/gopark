import test from "node:test";
import assert from "node:assert/strict";
import { ConflictException } from "@nestjs/common";
import { throwCarConflict } from "./cars.service.js";
test("duplicate vehicle identity returns a useful conflict instead of an internal error",()=>{
 for(const target of[["vin"],["plate_number"]])assert.throws(()=>throwCarConflict({code:"P2002",meta:{target}}),e=>e instanceof ConflictException&&e.getStatus()===409);
 assert.throws(()=>throwCarConflict({code:"P2002",meta:{target:["vin"]}}),/VIN/);assert.doesNotThrow(()=>throwCarConflict({code:"P1001"}));
});
