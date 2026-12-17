import {randomUUID} from "node:crypto";
import test from "node:test";
import assert from "node:assert/strict";
import { PrismaClient } from "@prisma/client";
import { VehicleCatalogService } from "./vehicle-catalog.service.js";

test("catalog updates persist concurrently without touching vehicle records", {skip:process.env.VEHICLE_CATALOG_INTEGRATION!=="true"}, async () => {
  const url = new URL(process.env.DATABASE_URL!);
  assert.ok(["localhost","127.0.0.1"].includes(url.hostname) && url.pathname.includes("test"),"Catalog integration requires an isolated test database");
  const p = new PrismaClient();
  const first=new VehicleCatalogService(), second=new VehicleCatalogService();
  let fixtureCarId="";
  try {
    assert.equal(await p.vehicleCatalog.findUnique({where:{id:"default"}}),null);
    const before=await p.car.findMany({orderBy:{id:"asc"},select:{id:true,make:true,model:true}});
    await Promise.all([first.change({type:"make.add",name:"Fixture Alpha"}),second.change({type:"make.add",name:"Fixture Beta"})]);
    const saved=await second.get();
    const a=saved.makes.find(m=>m.name==="Fixture Alpha")!;
    assert.ok(a);
    assert.ok(saved.makes.some(m=>m.name==="Fixture Beta"));
    await first.change({type:"model.add",makeId:a.id,name:"Fixture Model"});
    const model=(await first.get()).makes.find(m=>m.id===a.id)!.models[0]!;
    const vehicle=await p.car.create({data:{vin:`CAT-${randomUUID()}`,plateNumber:`CAT-${randomUUID()}`,make:a.name,model:model.name,productionYear:2024,contractPrintProfile:{vehiclePower:"EXISTING",vehicleChassisBody:"PRIVATE-VIN",vehicleRegistrationDocument:"PRIVATE-STS"}}});fixtureCarId=vehicle.id;
    await first.change({type:"model.specifications.set",makeId:a.id,modelId:model.id,year:2024,specifications:{vehicleCategory:"M1",vehiclePower:"70 кВт",vehicleUnladenMass:"1350",vehicleCountry:"Китай",vehicleEngineType:"Электро"}});
    assert.equal((await second.get()).makes.find(m=>m.id===a.id)!.models[0]!.yearSpecifications?.["2024"]?.vehiclePower,"70 кВт");
    assert.deepEqual((await p.car.findUniqueOrThrow({where:{id:vehicle.id}})).contractPrintProfile,vehicle.contractPrintProfile,"catalog edits never rewrite existing per-car or registration data");
    await p.car.delete({where:{id:fixtureCarId}});fixtureCarId="";
    await first.change({type:"make.rename",makeId:a.id,name:"Renamed Fixture"});
    await second.change({type:"make.delete",makeId:a.id});
    assert.ok(!(await first.get()).makes.some(m=>m.id===a.id));
    assert.deepEqual(await p.car.findMany({orderBy:{id:"asc"},select:{id:true,make:true,model:true}}),before);
  } finally {
    if(fixtureCarId)await p.car.deleteMany({where:{id:fixtureCarId}});
    await p.vehicleCatalog.deleteMany({where:{id:"default"}});
    await Promise.all([first.onModuleDestroy(),second.onModuleDestroy(),p.$disconnect()]);
  }
});
