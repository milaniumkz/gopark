import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {NestFactory} from "@nestjs/core";
import {PrismaClient} from "@prisma/client";
import {AppModule} from "../../app.module.js";
import {BasicValidationPipe} from "../../common/pipes/basic-validation.pipe.js";
import {issueTokenPair} from "../auth/auth-token.util.js";
import {VEHICLE_TECHNICAL_FIELDS} from "@gopark/contracts";
import {fixturePrintValues} from "./contract-print.fixture.js";

test("HTTP contract creation and printing accept optional blank addresses and still reject missing required data",{skip:process.env.CONTRACT_PRINT_INTEGRATION!=="true"},async()=>{
 const url=new URL(process.env.DATABASE_URL!);assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname.includes("test"));
 const db=new PrismaClient();const app=await NestFactory.create(AppModule,{logger:false});app.setGlobalPrefix("api");app.useGlobalPipes(new BasicValidationPipe());
 const catalogBefore=await db.vehicleCatalog.findUnique({where:{id:"default"}});
 const suffix=randomUUID();let ownerId="",driverId="",carId="",contractId="",driverUserId:string|null=null;
 try{
  await app.listen(0,"127.0.0.1");const base=await app.getUrl();
  const owner=await db.user.create({data:{firstName:"Тест",lastName:"Печать",phone:`owner-${suffix}`,passwordHash:"test-only-not-login",role:"owner",status:"active"}});ownerId=owner.id;
  const token=issueTokenPair(owner.id,"owner",0).accessToken;
  const request=(path:string,body?:unknown,method="POST",authenticated=true)=>fetch(`${base}/api/${path}`,{method,headers:{"content-type":"application/json",...(authenticated?{authorization:`Bearer ${token}`}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
  const catalog=await (await request("vehicle-catalog",undefined,"GET")).json();const make=catalog.makes.find((m:any)=>m.name==="BYD");const model=make.models.find((m:any)=>m.name==="E2");
  const specifications={vehicleCategory:"M1",vehiclePower:"70 кВт",vehicleUnladenMass:"1350 кг",vehicleCountry:"Китай",vehicleEngineType:"Электро"};
  const commonConfigured=await request("vehicle-catalog/change",{type:"model.specifications.set",makeId:make.id,modelId:model.id,year:null,specifications:{...specifications,vehiclePower:"60 кВт"}});assert.equal(commonConfigured.status,201);
  const configured=await request("vehicle-catalog/change",{type:"model.specifications.set",makeId:make.id,modelId:model.id,year:2024,specifications});assert.equal(configured.status,201,await configured.clone().text());
  const values={...fixturePrintValues(),driverRegisteredAddress:"",driverActualAddress:""};
  const driverResponse=await request("drivers",{firstName:"Водитель",lastName:"Тест",phone:`050${Date.now().toString().slice(-7)}`,passportNumber:values.driverPassport,nearestRelativePhone:"0500000001",printProfile:Object.fromEntries(Object.entries(values).filter(([key])=>key.startsWith("driver")))});
  assert.equal(driverResponse.status,201,await driverResponse.clone().text());const driver=await driverResponse.json();driverId=driver.id;driverUserId=(await db.driver.findUniqueOrThrow({where:{id:driverId}})).userId;
  const carResponse=await request("cars",{vin:`HTTP-${suffix}`,plateNumber:`HTTP-${suffix}`,make:"BYD",model:"E2",productionYear:2024,color:"Белый",printProfile:Object.fromEntries(Object.entries(values).filter(([key])=>key.startsWith("vehicle")&&!VEHICLE_TECHNICAL_FIELDS.includes(key as any)&&key!=="vehicleChassisBody"))});
  assert.equal(carResponse.status,201,await carResponse.clone().text());carId=(await carResponse.json()).id;
  const storedCar=await db.car.findUniqueOrThrow({where:{id:carId}});const storedProfile=storedCar.contractPrintProfile as any;
  for(const [key,value] of Object.entries(specifications))assert.equal(storedProfile[key],value,"server fills catalog specifications before the print form");
  assert.equal(storedProfile.vehicleChassisBody,storedCar.vin,"VIN automatically fills chassis/body");
  const changedYear=await request(`cars/${carId}`,{productionYear:2023},"PATCH");assert.equal(changedYear.status,200);assert.equal(((await db.car.findUniqueOrThrow({where:{id:carId}})).contractPrintProfile as any).vehiclePower,"60 кВт");
  assert.equal((await request(`cars/${carId}`,{productionYear:2024},"PATCH")).status,200);
  const replacementVin=`VIN-UPDATED-${suffix}`;assert.equal((await request(`cars/${carId}`,{vin:replacementVin},"PATCH")).status,200);
  const updatedProfile=(await db.car.findUniqueOrThrow({where:{id:carId}})).contractPrintProfile as any;assert.equal(updatedProfile.vehicleChassisBody,replacementVin);assert.equal(updatedProfile.vehicleRegistrationDocument,storedProfile.vehicleRegistrationDocument);
  await db.car.update({where:{id:carId},data:{contractPrintProfile:{...updatedProfile,vehiclePower:"LEGACY-POWER",vehicleCategory:"LEGACY-CATEGORY"}}});
  const contractResponse=await request("contracts",{driverId,carId,principalAmount:2300,financedAmount:2300,installmentAmount:2300,termMonths:1,startDate:"2026-12-15",endDate:"2026-12-15"});
  assert.equal(contractResponse.status,201,await contractResponse.clone().text());contractId=(await contractResponse.json()).id;
  const idle=await request(`operational-status/drivers/${driverId}/status`,{status:"idle",reason:"Нет рейса"});assert.equal(idle.status,201,await idle.clone().text());
  assert.equal((await db.driver.findUniqueOrThrow({where:{id:driverId}})).status,"idle");
  assert.equal((await db.car.findUniqueOrThrow({where:{id:carId}})).status,"idle");
  const resumed=await request(`operational-status/cars/${carId}/status`,{status:"active",reason:"Выход на линию"});assert.equal(resumed.status,201);
  assert.equal((await db.driver.findUniqueOrThrow({where:{id:driverId}})).status,"active");
  const invalidStatus=await request(`operational-status/drivers/${driverId}/status`,{status:"invalid",reason:"Проверка"});assert.equal(invalidStatus.status,400);
  const prepared=await (await request(`contracts/${contractId}/print-data`,undefined,"GET")).json();
  assert.equal(prepared.values.vehicleCategory,specifications.vehicleCategory);assert.equal(prepared.values.vehiclePower,specifications.vehiclePower);assert.equal(prepared.values.vehicleChassisBody,replacementVin);
  const printResponse=await request(`contracts/${contractId}/print`,values);
  assert.equal(printResponse.status,201,await printResponse.clone().text());assert.match(printResponse.headers.get("content-type")??"",/application\/pdf/);assert.equal(Buffer.from(await printResponse.arrayBuffer()).subarray(0,5).toString(),"%PDF-");
  const printSnapshot=(await db.contract.findUniqueOrThrow({where:{id:contractId}})).printDetails as any;
  assert.equal((await request("vehicle-catalog/change",{type:"model.specifications.set",makeId:make.id,modelId:model.id,year:2024,specifications:{...specifications,vehiclePower:"120 кВт"}})).status,201);
  const historical=await (await request(`contracts/${contractId}/print-data`,undefined,"GET")).json();
  assert.equal(historical.values.vehiclePower,printSnapshot.values.vehiclePower,"editing shared specifications must not rewrite a printed contract");
  const invalid=await request(`contracts/${contractId}/print`,{...values,driverInn:""});assert.equal(invalid.status,400);assert.match(await invalid.text(),/ПИН/);
  const dateError=await request(`contracts/${contractId}/print`,{...values,signedDate:"2026-02-30"});assert.equal(dateError.status,400);assert.match(await dateError.text(),/дат/);
  const packet=Buffer.from(await (await request(`contracts/${contractId}/documents.pdf`,undefined,"GET")).arrayBuffer());
  const individual=await request(`contracts/${contractId}/documents.pdf?document=purchase`,undefined,"GET");
  assert.equal(individual.status,200);
  const singlePdf=Buffer.from(await individual.arrayBuffer());assert.equal(singlePdf.subarray(0,5).toString(),"%PDF-");
  const pageCount=(pdf:Buffer)=>(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)??[]).length;
  assert.ok(pageCount(singlePdf)>0&&pageCount(singlePdf)<pageCount(packet),"individual PDF excludes the rest of the packet");
  for(const document of ["handover","supplement","obligations","service"]){const file=await request(`contracts/${contractId}/documents.pdf?document=${document}`,undefined,"GET");assert.equal(file.status,200);assert.ok(pageCount(Buffer.from(await file.arrayBuffer()))>0);}
  assert.equal((await request(`contracts/${contractId}/documents.pdf?document=invalid`,undefined,"GET")).status,400);
  const unauthorized=await request(`contracts/${contractId}/print`,values,"POST",false);assert.ok([401,403].includes(unauthorized.status));
  const edited=await request(`contracts/${contractId}`,{principalAmount:4600,financedAmount:4600,installmentAmount:2300,endDate:"2026-12-16"},"PATCH");assert.equal(edited.status,200,await edited.clone().text());
  const reprint=await request(`contracts/${contractId}/print`,values);assert.equal(reprint.status,201,await reprint.clone().text());
  const saved=(await db.contract.findUniqueOrThrow({where:{id:contractId}})).printDetails as any;assert.equal(saved.values.principalAmount.replace(/\D/g,""),"4600");
  const download=await request(`contracts/${contractId}/documents.pdf`,undefined,"GET");assert.equal(download.status,200);assert.equal(Buffer.from(await download.arrayBuffer()).subarray(0,5).toString(),"%PDF-");
 }finally{
  if(contractId){await db.payment.deleteMany({where:{contractId}});await db.ledgerEntry.deleteMany({where:{contractId}});await db.obligation.deleteMany({where:{contractId}});await db.contract.deleteMany({where:{id:contractId}});}
  if(driverId){await db.carAssignment.deleteMany({where:{driverId}});await db.driverCreditBalance.deleteMany({where:{driverId}});await db.notification.deleteMany({where:{driverId}});await db.driver.deleteMany({where:{id:driverId}});}
  if(carId)await db.car.deleteMany({where:{id:carId}});
  await db.auditLog.deleteMany({where:{actorUserId:ownerId}});
  await db.user.deleteMany({where:{id:{in:[ownerId,driverUserId??"00000000-0000-0000-0000-000000000000"]}}});
  if(catalogBefore)await db.vehicleCatalog.upsert({where:{id:"default"},create:{id:"default",data:catalogBefore.data as any},update:{data:catalogBefore.data as any}});else await db.vehicleCatalog.deleteMany({where:{id:"default"}});
  await app.close();await db.$disconnect();
 }
});
