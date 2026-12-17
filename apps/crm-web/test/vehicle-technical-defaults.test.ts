import assert from "node:assert/strict";
import test from "node:test";
import {vehicleTechnicalDefaults} from "@gopark/contracts";
import {normalizeVehiclePrintProfile} from "../../api/src/common/contracts/vehicle-print-profile.js";
test("vehicle defaults match make, model and exact year without copying personal registration data",()=>{
 const cars=[{make:"BYD",model:"E2",productionYear:2024,printProfile:{vehiclePower:"70 кВт",vehicleCategory:"B",vehicleCountry:"Китай",vehicleChassisBody:"PRIVATE-BODY",vehicleRegistrationDocument:"PRIVATE-STS",vehicleRegistrationDate:"2024-03-01"}},{make:"BYD",model:"E2",productionYear:2025,printProfile:{vehiclePower:"100 кВт"}}];
 assert.deepEqual(vehicleTechnicalDefaults(cars," byd ","e2","2024"),{vehicleCategory:"B",vehiclePower:"70 кВт",vehicleCountry:"Китай"});
 assert.deepEqual(vehicleTechnicalDefaults(cars,"BYD","E2","2025"),{vehiclePower:"100 кВт"});
 assert.deepEqual(vehicleTechnicalDefaults(cars,"BYD","E2","2023"),{});
 assert.deepEqual(normalizeVehiclePrintProfile({vehicleCategory:" B ",vin:"forged",vehicleRegistrationDate:"2024-03-01"}),{vehicleCategory:"B",vehicleRegistrationDate:"2024-03-01"});
 assert.throws(()=>normalizeVehiclePrintProfile({vehicleRegistrationDate:"2024-02-30"}),/СТС/);
});

test("print requirements follow selected documents and never require optional addresses",async()=>{
 const {requiredContractPrintFields}=await import("@gopark/contracts");
 const keys=requiredContractPrintFields({revision:"fixture",documents:[{id:"purchase",title:"Fixture",pages:[{type:"doc",content:[{type:"printField",attrs:{key:"driverName"}},{type:"printField",attrs:{key:"driverActualAddress"}}]}]}]});
 assert.deepEqual(keys,["driverLicenseNumber","driverLicenseIssuedDate","driverName"]);
 assert.ok(!keys.includes("vehicleCountry"));
});

test("catalog constants are selected by make/model/year and never include VIN or registration data",async()=>{
 const {vehicleCatalogTechnicalDefaults}=await import("@gopark/contracts");
 const catalog={makes:[{id:"make",name:"BYD",models:[{id:"model",name:"E2",specifications:{vehicleCategory:"M1",vehiclePower:"70",vehicleCountry:"Китай",vehicleChassisBody:"FORBIDDEN"} as any,yearSpecifications:{"2024":{vehiclePower:"100"}}}]}]};
 assert.deepEqual(vehicleCatalogTechnicalDefaults(catalog,"BYD","E2","2024"),{vehicleCategory:"M1",vehiclePower:"100",vehicleCountry:"Китай"});
 assert.equal(vehicleCatalogTechnicalDefaults(catalog,"BYD","E2","2022").vehiclePower,"70");
 assert.deepEqual(vehicleCatalogTechnicalDefaults(catalog,"BYD","Han","2024"),{});
 assert.deepEqual(vehicleCatalogTechnicalDefaults(catalog,"BYD","E2",""),{});
});
