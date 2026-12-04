import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";
import { ContractPrintService } from "./contract-print.service.js";
import { ContractTemplatesService } from "./contract-templates.service.js";
import { fixturePrintValues } from "./contract-print.fixture.js";

test("print profile reuse, immutable creator/snapshot and template versioning in isolated database",{skip:process.env.CONTRACT_PRINT_INTEGRATION!=="true"},async()=>{
  const url=new URL(process.env.DATABASE_URL!);assert.ok(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname.includes("test"));
  const p=new PrismaClient();const templates=new ContractTemplatesService();const printing=new ContractPrintService(templates);
  const ids={creator:randomUUID(),viewer:randomUUID(),driver:randomUUID(),car:randomUUID(),first:randomUUID(),second:randomUUID()};const suffix=randomUUID();
  try{
    assert.equal(await p.contractDocumentTemplates.findUnique({where:{id:"default"}}),null);
    await p.user.createMany({data:[{id:ids.creator,firstName:"Создатель",lastName:"Тестов",middleName:"Сотрудникович",phone:`creator-${suffix}`,role:"owner",passwordHash:"test-only-not-login",status:"active"},{id:ids.viewer,firstName:"Другой",lastName:"Просмотр",phone:`viewer-${suffix}`,role:"owner",passwordHash:"test-only-not-login",status:"active"}]});
    await p.driver.create({data:{id:ids.driver,firstName:"Водитель",lastName:"Тестов",phone:`driver-${suffix}`}});
    await p.car.create({data:{id:ids.car,vin:`VIN-${suffix}`,plateNumber:`TEST-${suffix}`,make:"Fixture",model:"Example"}});
    for(const id of[ids.first,ids.second])await p.contract.create({data:{id,driverId:ids.driver,carId:ids.car,contractNumber:`PRINT-${id}`,principalAmount:1000,financedAmount:1000,installmentAmount:100,installmentDay:1,termMonths:1,startDate:new Date("2026-12-04"),createdByUserId:ids.creator,createdByName:"Тестов Создатель Сотрудникович"}});
    const actor={id:ids.creator,role:"owner" as const};const viewer={id:ids.viewer,role:"owner" as const};
    const prepared=await printing.prepare(ids.first,viewer);assert.equal(prepared.values.representativeName,"Тестов Создатель Сотрудникович");assert.equal(prepared.canSaveProfile,false);
    await assert.rejects(()=>printing.saveAndRender(ids.first,{...prepared.values,driverInn:""},actor),/Заполните/);
    assert.equal((await p.contract.findUniqueOrThrow({where:{id:ids.first}})).printDetails,null);
    const values={...prepared.values,...fixturePrintValues(),contractNumber:prepared.values.contractNumber};
    const forged={...values,representativeName:"Подставленный посторонний"};
    const pdf=await printing.saveAndRender(ids.first,forged,actor);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
    const first=(await p.contract.findUniqueOrThrow({where:{id:ids.first}})).printDetails as any;
    assert.equal(first.values.representativeName,"Тестов Создатель Сотрудникович");assert.equal(first.values.contractNumber,prepared.values.contractNumber);
    const second=await printing.prepare(ids.second,actor);assert.equal(second.values.representativeDocument,values.representativeDocument);assert.equal(second.values.driverInn,values.driverInn);assert.equal(second.values.driverIssuer,values.driverIssuer);
    assert.equal((await p.user.findUniqueOrThrow({where:{id:ids.viewer}})).contractPrintProfile,null);
    const draft=await templates.get();const old=draft.revision;draft.documents[0].pages[0].content!.push({type:"paragraph",content:[{type:"text",text:"Новая редакция только для будущих документов"}]});const updated=await templates.save(draft);assert.notEqual(updated.revision,old);await assert.rejects(()=>templates.save(draft),/другим сотрудником/);
    assert.equal((await printing.prepare(ids.first,actor)).templateRevision,old);
    assert.equal((await printing.prepare(ids.second,actor)).templateRevision,updated.revision);
    await p.user.update({where:{id:ids.creator},data:{lastName:"Переименован"}});assert.equal((await printing.prepare(ids.first,viewer)).values.representativeName,"Тестов Создатель Сотрудникович");
    assert.equal((await printing.download(ids.first)).subarray(0,5).toString(),"%PDF-");
  }finally{
    await p.contract.deleteMany({where:{id:{in:[ids.first,ids.second]}}});await p.driver.deleteMany({where:{id:ids.driver}});await p.car.deleteMany({where:{id:ids.car}});await p.user.deleteMany({where:{id:{in:[ids.creator,ids.viewer]}}});await p.contractDocumentTemplates.deleteMany({where:{id:"default"}});
    await Promise.all([printing.onModuleDestroy(),templates.onModuleDestroy(),p.$disconnect()]);
  }
});
