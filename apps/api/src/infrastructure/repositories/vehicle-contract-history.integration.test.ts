import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {ContractPrismaRepository} from "./contract.prisma.repository.js";
import {DriverPrismaRepository} from "./driver.prisma.repository.js";
import type {PrismaService} from "../prisma/prisma.service.js";

test("reissued vehicle limits use the last contract and debts remain independent",{skip:process.env.CONTRACT_NUMBER_INTEGRATION!=="true"},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname.includes("test"));
 const db=new PrismaClient();const service={client:db} as unknown as PrismaService;const repo=new ContractPrismaRepository(service);const drivers=new DriverPrismaRepository(service);const suffix=randomUUID();const ids:string[]=[];let carId="";
 try{
  for(let n=0;n<2;n++)ids.push((await db.driver.create({data:{firstName:"Fixture",lastName:"History",phone:`history-${suffix}-${n}`}})).id);
  carId=(await db.car.create({data:{vin:`history-${suffix}`,plateNumber:`history-${suffix}`,make:"Fixture",model:"History"}})).id;
  const input={termMonths:1,driverId:ids[0],carId,principalAmount:2400000,financedAmount:2400000,installmentAmount:2400000,startDate:"2026-12-01",endDate:"2026-12-01"};
  const first=await repo.create(input);
  const second=await repo.create({...input,driverId:ids[1],principalAmount:1000000,financedAmount:1000000,installmentAmount:1000000});
  assert.equal((await repo.getById(first.id))?.status,"closed");
  assert.equal((await repo.getById(second.id))?.currentDebt,1000000);
  assert.equal((await drivers.getById(ids[1]))?.currentDebt,1000000);
  assert.equal(await repo.getPreviousIssuedAmountByCar(carId),1000000);
  await assert.rejects(repo.create({...input,principalAmount:1500000,financedAmount:1500000,installmentAmount:1500000}),/предыдущего договора/);
  await assert.rejects(repo.update(second.id,{principalAmount:2500000}),/предыдущего договора/);
  const third=await repo.create({...input,driverId:ids[1],principalAmount:800000,financedAmount:800000,installmentAmount:800000});
  assert.equal((await drivers.getById(ids[1]))?.currentDebt,800000);
  assert.equal((await repo.getById(second.id))?.status,"closed");
  assert.equal((await repo.getById(first.id))?.currentDebt,2400000);
  assert.equal((await repo.getById(third.id))?.currentDebt,800000);
  assert.equal(await db.contract.count({where:{carId,status:"active"}}),1);
 }finally{
  await db.obligation.deleteMany({where:{driverId:{in:ids}}});
  await db.carAssignment.deleteMany({where:{carId}});
  await db.contract.deleteMany({where:{carId}});
  if(carId)await db.car.delete({where:{id:carId}});
  await db.driver.deleteMany({where:{id:{in:ids}}});await db.$disconnect();
 }
});
