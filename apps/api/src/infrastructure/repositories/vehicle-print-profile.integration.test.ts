import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {CarPrismaRepository} from "./car.prisma.repository.js";
import type {PrismaService} from "../prisma/prisma.service.js";
test("vehicle technical data persists through creation, lists, detail and partial edits",{skip:process.env.CONTRACT_PRINT_INTEGRATION!=="true"},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname.includes("test"));
 const db=new PrismaClient();const repo=new CarPrismaRepository({client:db} as unknown as PrismaService);const suffix=randomUUID();let id="";
 try{
  const car=await repo.create({vin:`TECH-${suffix}`,plateNumber:`TECH-${suffix}`,make:"BYD",model:"E2",productionYear:2024,printProfile:{vehicleCategory:"B",vehiclePower:"70 кВт",vehicleEngineType:"Электрический",vehicleCountry:"Китай",vehicleUnladenMass:"1450",vehicleChassisBody:"BODY-TEST",vehicleRegistrationDocument:"STS-TEST",vehicleRegistrationDate:"2024-01-01"}});id=car.id;
  assert.equal(car.printProfile?.vehiclePower,"70 кВт");
  assert.equal((await repo.list()).find(c=>c.id===id)?.printProfile?.vehicleCountry,"Китай");
  assert.equal((await repo.getById(id))?.printProfile?.vehicleRegistrationDocument,"STS-TEST");
  await repo.update(id,{printProfile:{vehiclePower:"75 кВт"}});
  const updated=await repo.getById(id);assert.equal(updated?.printProfile?.vehiclePower,"75 кВт");assert.equal(updated?.printProfile?.vehicleCategory,"B");assert.equal(updated?.productionYear,2024);
 }finally{if(id)await db.car.delete({where:{id}});await db.$disconnect();}
});
