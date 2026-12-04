import test from "node:test";
import assert from "node:assert/strict";
import type { ContractListItem, DriverListItem, VehicleListItem } from "@gopark/contracts";
import { isValidIntakePhone, saveContractIntake, type IntakePorts } from "../src/lib/contract-intake.js";
const input={driver:{firstName:"Fixture",lastName:"Driver",phone:"0500000000",companyName:"Fixture Park"},car:{vin:"FIXTUREVIN00000001",plateNumber:"TEST001",make:"Fixture",model:"Example",companyName:"Fixture Park"},contract:{principalAmount:1000000,financedAmount:1000000,installmentAmount:2300,startDate:"2026-12-04",endDate:"2028-04-23"}};
function fixture(){
 const drivers:DriverListItem[]=[],cars:VehicleListItem[]=[],contracts:ContractListItem[]=[],writes:string[]=[];let failContract=false,loseResponse=false;
 const ports:IntakePorts={drivers:async()=>drivers,cars:async()=>cars,contracts:async()=>contracts,
 createDriver:async body=>{writes.push("driver");const d={...body,id:"driver-1",fullName:"Fixture Driver",status:"active",riskStatus:"normal",managerId:null,activeContractId:null,creditBalance:0};drivers.push(d);return d;},
 createCar:async body=>{writes.push("car");const c={...body,id:"car-1",status:"free",assignedDriverId:null} as VehicleListItem;cars.push(c);return c;},
 createContract:async body=>{writes.push("contract");if(failContract)throw Error("Неверные данные договора");const c={...body,id:"contract-1",contractNumber:"42",currentDebt:body.financedAmount,status:"active"};contracts.push(c);cars[0].status="assigned";if(loseResponse)throw Error("Сетевая ошибка");return c;}};
 return{drivers,cars,contracts,writes,ports,setFail:(v:boolean)=>failContract=v,setLose:(v:boolean)=>loseResponse=v};
}
test("invalid phones cannot match another empty-normalized phone or create any records",async()=>{
 const f=fixture();for(const p of["авп","abc","+","123","          "]){assert.equal(isValidIntakePhone(p),false);await assert.rejects(()=>saveContractIntake({...input,driver:{...input.driver,phone:p}},f.ports),/телефон/);}assert.deepEqual(f.writes,[]);
 assert.ok(isValidIntakePhone("+996 (500) 000-000"));assert.ok(isValidIntakePhone("500000000"));
});
test("failed contract save resumes persisted driver/car, including after component state loss",async()=>{
 const f=fixture();f.setFail(true);await assert.rejects(()=>saveContractIntake(input,f.ports),/Неверные/);assert.deepEqual(f.writes,["driver","car","contract"]);
 f.setFail(false);const result=await saveContractIntake(structuredClone(input),f.ports);assert.equal(result.contract.contractNumber,"42");assert.deepEqual(f.writes,["driver","car","contract","contract"]);assert.equal(f.drivers.length,1);assert.equal(f.cars.length,1);assert.equal(f.contracts.length,1);
});
test("lost successful contract response does not allocate another number on retry",async()=>{
 const f=fixture();f.setLose(true);await assert.rejects(()=>saveContractIntake(input,f.ports),/Сетевая/);const saved=await saveContractIntake(input,f.ports);assert.equal(saved.contract.id,"contract-1");assert.deepEqual(f.writes,["driver","car","contract"]);
});
test("conflicting car identity, active contract or company blocks additional writes",async()=>{
 const f=fixture();await saveContractIntake(input,f.ports);const before=[...f.writes];await assert.rejects(()=>saveContractIntake({...input,car:{...input.car,plateNumber:"DIFFERENT"}},f.ports),/другому автомобилю/);await assert.rejects(()=>saveContractIntake({...input,contract:{...input.contract,financedAmount:2000}},f.ports),/действующий договор/);await assert.rejects(()=>saveContractIntake({...input,car:{...input.car,companyName:"Other"}},f.ports),/одной компании/);assert.deepEqual(f.writes,before);
});
