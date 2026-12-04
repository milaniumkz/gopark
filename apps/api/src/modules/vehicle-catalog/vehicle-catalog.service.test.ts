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
