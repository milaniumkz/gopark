import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_VEHICLE_CATALOG } from "@gopark/contracts";
import { changeVehicleCatalog, VehicleCatalogService } from "./vehicle-catalog.service.js";

test("catalog supports make/model lifecycle, stable IDs and independent model ownership", () => {
  const original = structuredClone(DEFAULT_VEHICLE_CATALOG);
  let data = changeVehicleCatalog(original, { type: "make.add", name: " Fixture Motors " });
  const make = data.makes.at(-1)!;
  data = changeVehicleCatalog(data, {type:"model.add",makeId:make.id,name:"First Model"});
  const model = data.makes.find(m=>m.id===make.id)!.models[0]!;
  data = changeVehicleCatalog(data, {type:"model.rename",makeId:make.id,modelId:model.id,name:"Renamed Model"});
  data = changeVehicleCatalog(data, {type:"make.rename",makeId:make.id,name:"Renamed Motors"});
  assert.equal(data.makes.find(m=>m.id===make.id)!.models[0]!.id,model.id);
  assert.equal(data.makes.find(m=>m.id===make.id)!.models[0]!.name,"Renamed Model");
  assert.throws(()=>changeVehicleCatalog(data,{type:"make.add",name:" renamed   motors "}),/уже существует/);
  assert.throws(()=>changeVehicleCatalog(data,{type:"model.add",makeId:make.id,name:" renamed model "}),/уже есть/);
  assert.throws(()=>changeVehicleCatalog(data,{type:"model.delete",makeId:original.makes[0]!.id,modelId:model.id}),/не найдена/);
  data = changeVehicleCatalog(data,{type:"model.delete",makeId:make.id,modelId:model.id});
  assert.equal(data.makes.find(m=>m.id===make.id)!.models.length,0);
  data = changeVehicleCatalog(data,{type:"make.delete",makeId:make.id});
  assert.deepEqual(data,original);
  assert.deepEqual(original,DEFAULT_VEHICLE_CATALOG);
});
test("invalid edits leave catalog intact and a deliberately emptied catalog stays empty", async () => {
  assert.throws(()=>changeVehicleCatalog(DEFAULT_VEHICLE_CATALOG,{type:"make.add",name:"   "}),/Укажите название/);
  assert.throws(()=>changeVehicleCatalog(DEFAULT_VEHICLE_CATALOG,{type:"make.delete",makeId:"missing"}),/не найдена/);
  const service = new VehicleCatalogService();
  (service as any).prisma={client:{vehicleCatalog:{findUnique:async()=>({data:{makes:[]}})}}};
  assert.deepEqual(await service.get(),{makes:[]});
});

test("model specifications support common values, year overrides and deletion without copying per-car identities", async()=>{
 const original=structuredClone(DEFAULT_VEHICLE_CATALOG),make=original.makes.find(m=>m.name==="BYD")!,model=make.models.find(m=>m.name==="E2")!;
 const profile={vehicleCategory:"M1",vehiclePower:"70 кВт",vehicleUnladenMass:"1350 кг",vehicleCountry:"Китай",vehicleEngineType:"Электро"};
 const input={type:"model.specifications.set" as const,makeId:make.id,modelId:model.id,year:null,specifications:profile};
 const common=changeVehicleCatalog(original,input);
 const annual=changeVehicleCatalog(common,{...input,year:2024,specifications:{...profile,vehiclePower:"100 кВт"}});
 const {vehicleCatalogTechnicalDefaults}=await import("@gopark/contracts");
 assert.equal(vehicleCatalogTechnicalDefaults(common,"BYD","E2","2024").vehiclePower,"70 кВт");
 assert.equal(vehicleCatalogTechnicalDefaults(annual," byd ","e2"," 2024 ").vehiclePower,"100 кВт");
 assert.equal(vehicleCatalogTechnicalDefaults(annual,"BYD","E2","2023").vehiclePower,"70 кВт");
 assert.deepEqual(vehicleCatalogTechnicalDefaults(annual,"BYD","Han","2024"),{});
 assert.deepEqual(original,DEFAULT_VEHICLE_CATALOG);assert.equal(vehicleCatalogTechnicalDefaults(common,"BYD","E2","2024").vehiclePower,"70 кВт","year override must not mutate the common catalog");
 assert.throws(()=>changeVehicleCatalog(common,{...input,specifications:{...profile,vehicleChassisBody:"PRIVATE-VIN"} as any}),/VIN/);
 assert.throws(()=>changeVehicleCatalog(common,{...input,specifications:{...profile,vehicleRegistrationDocument:"PRIVATE-STS"} as any}),/VIN/);
 assert.throws(()=>changeVehicleCatalog(common,{...input,year:20.24}),/год/);
 assert.throws(()=>changeVehicleCatalog(common,{...input,specifications:{...profile,vehiclePower:" "}}),/все пять/);
 assert.throws(()=>changeVehicleCatalog(common,{...input,specifications:{...profile,vehiclePower:"bad\u0000value"}}),/поле/);
 const renamed=changeVehicleCatalog(annual,{...input,name:"E2 Updated"});
 assert.equal(vehicleCatalogTechnicalDefaults(renamed,"BYD","E2 Updated","2024").vehiclePower,"100 кВт");
 assert.deepEqual(vehicleCatalogTechnicalDefaults(annual,"BYD","E2 Updated","2024"),{});
 const removed=changeVehicleCatalog(annual,{type:"model.specifications.delete",makeId:make.id,modelId:model.id,year:2024});
 assert.equal(vehicleCatalogTechnicalDefaults(removed,"BYD","E2","2024").vehiclePower,"70 кВт");
});
