import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {returnToWork} from "./operational-status.service.js";
test("admin return synchronizes car, driver, live requests and incidents without changing payments or other companies",{skip:process.env.CONTRACT_PRINT_INTEGRATION!=="true"},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname.includes("test"));
 const db=new PrismaClient();const suffix=randomUUID();let actorId="",driverId="",carId="",contractId="";const incidentIds:string[]=[];
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bishkek",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());const day=(offset:number)=>{const d=new Date(`${today}T00:00:00Z`);d.setUTCDate(d.getUTCDate()+offset);return d.toISOString().slice(0,10);};
 try{
  actorId=(await db.user.create({data:{firstName:"Тест",lastName:"Администратор",phone:`admin-${suffix}`,role:"admin",status:"active",passwordHash:"test-only",companyName:"TEST-PARK"}})).id;
  driverId=(await db.driver.create({data:{firstName:"Тест",lastName:"Водитель",phone:`driver-${suffix}`,companyName:"TEST-PARK",status:"force_majeure"}})).id;
  carId=(await db.car.create({data:{vin:`ADMIN-${suffix}`,plateNumber:`ADMIN-${suffix}`,make:"Fixture",model:"Test",companyName:"TEST-PARK",status:"maintenance"}})).id;
  await db.carAssignment.create({data:{driverId,carId,startedAt:new Date(`${day(-5)}T00:00:00Z`)}});
  contractId=(await db.contract.create({data:{driverId,carId,contractNumber:`ADMIN-${suffix}`,principalAmount:6900,financedAmount:6900,installmentAmount:2300,termMonths:1,installmentDay:1,startDate:new Date(`${day(-1)}T00:00:00Z`),status:"active"}})).id;
  const request=await db.driverStatusRequest.create({data:{driverId,type:"force_majeure",status:"approved",period:`${day(-1)} .. ${day(3)}`}});
  const future=await db.driverStatusRequest.create({data:{driverId,type:"vacation",status:"approved",period:`${day(5)} .. ${day(7)}`}});
  const obligations=[];
  for(const offset of[-1,1,2])obligations.push(await db.obligation.create({data:{driverId,contractId,type:"installment",dueDate:new Date(`${day(offset)}T00:00:00Z`),amount:2300,paidAmount:offset===2?300:0,deferredUntil:new Date(`${day(3)}T00:00:00Z`),deferredByStatusRequestId:request.id}}));
  for(const type of["repair","accident","impound","fine"])incidentIds.push((await db.incident.create({data:{title:"Test",incidentType:type,status:"open",priority:"medium",carId,driverId,serviceStage:type==="repair"?"in_repair":type,statusHistory:[]}})).id);
  const actor={id:actorId,role:"admin" as const,companyName:"TEST-PARK"};
  await assert.rejects(()=>returnToWork(db,"car",carId,"Тест",{...actor,role:"manager"}),/администратор/);
  await assert.rejects(()=>returnToWork(db,"car",carId,"Тест",{...actor,companyName:"OTHER-PARK"}),/компании/);
  assert.equal((await db.car.findUniqueOrThrow({where:{id:carId}})).status,"maintenance");
  const result=await returnToWork(db,"car",carId,"Машина фактически готова",actor);assert.equal(result.archivedIncidents,3);
  assert.equal((await db.car.findUniqueOrThrow({where:{id:carId}})).status,"assigned");assert.equal((await db.driver.findUniqueOrThrow({where:{id:driverId}})).status,"active");
  assert.equal((await db.driverStatusRequest.findUniqueOrThrow({where:{id:request.id}})).period,`${day(-1)} .. ${day(-1)}`);
  assert.equal((await db.driverStatusRequest.findUniqueOrThrow({where:{id:future.id}})).status,"approved");
  const saved=await db.obligation.findMany({where:{contractId},orderBy:{dueDate:"asc"}});assert.equal(saved[0].deferredUntil?.toISOString().slice(0,10),day(-1));assert.equal(saved[1].deferredUntil,null);assert.equal(saved[2].deferredUntil,null);assert.equal(Number(saved[2].paidAmount),300);
  assert.equal((await db.incident.findUniqueOrThrow({where:{id:incidentIds[0]}})).serviceStage,"in_repair");assert.equal((await db.incident.findUniqueOrThrow({where:{id:incidentIds[3]}})).status,"open");
  await Promise.all([returnToWork(db,"car",carId,"Повторная проверка машины",actor),returnToWork(db,"driver",driverId,"Повторная проверка водителя",actor)]);
  assert.equal(await db.auditLog.count({where:{actorUserId:actorId,action:"operational_status.returned_to_work"}}),3);
  await assert.rejects(()=>returnToWork(db,"driver",driverId,"Проверка",actor,0,{status:"force_majeure",from:day(1),to:day(3)}),/сегодня/);
  await assert.rejects(()=>returnToWork(db,"car",carId,"Продажа",actor,0,{status:"sold"}),/назначение/);
  await assert.rejects(()=>returnToWork(db,"driver",driverId,"Пересечение",actor,0,{status:"vacation",from:day(0),to:day(6)}),/пересекается/);
  assert.equal((await db.driver.findUniqueOrThrow({where:{id:driverId}})).status,"active","invalid transition rolls back all changes");
  await returnToWork(db,"driver",driverId,"Больничный подтверждён",actor,0,{status:"force_majeure",from:day(0),to:day(2)});
  assert.equal((await db.driver.findUniqueOrThrow({where:{id:driverId}})).status,"active","dated absence is derived from the approved period and must expire automatically");
  const newRequest=await db.driverStatusRequest.findFirstOrThrow({where:{driverId,status:"approved",period:`${day(0)} .. ${day(2)}`}});
  assert.equal((await db.obligation.findUniqueOrThrow({where:{id:obligations[2]!.id}})).deferredByStatusRequestId,newRequest.id);
  assert.equal(Number((await db.obligation.findUniqueOrThrow({where:{id:obligations[2]!.id}})).paidAmount),300);
  await assert.rejects(()=>returnToWork(db,"driver",driverId,"Ошибочный пересекающийся период",actor,0,{status:"vacation",from:day(0),to:day(6)}),/пересекается/);
  assert.equal((await db.driverStatusRequest.findUniqueOrThrow({where:{id:newRequest.id}})).status,"approved","failed replacement must not close the existing absence");
  assert.equal((await db.obligation.findUniqueOrThrow({where:{id:obligations[2]!.id}})).deferredByStatusRequestId,newRequest.id,"failed replacement must restore original deferrals");
  await returnToWork(db,"car",carId,"Простой",actor,0,{status:"idle"});
  assert.equal((await db.driver.findUniqueOrThrow({where:{id:driverId}})).status,"idle");
  assert.equal((await db.car.findUniqueOrThrow({where:{id:carId}})).status,"idle");
  await returnToWork(db,"driver",driverId,"Снова на линии",actor);
  assert.equal((await db.car.findUniqueOrThrow({where:{id:carId}})).status,"assigned");
 }finally{
  if(driverId){await db.obligation.deleteMany({where:{driverId}});await db.driverStatusRequest.deleteMany({where:{driverId}});await db.incident.deleteMany({where:{id:{in:incidentIds}}});await db.carAssignment.deleteMany({where:{driverId}});await db.contract.deleteMany({where:{id:contractId}});await db.driver.deleteMany({where:{id:driverId}});}
  if(carId)await db.car.deleteMany({where:{id:carId}});if(actorId){await db.auditLog.deleteMany({where:{actorUserId:actorId}});await db.user.deleteMany({where:{id:actorId}});}await db.$disconnect();
 }
});
