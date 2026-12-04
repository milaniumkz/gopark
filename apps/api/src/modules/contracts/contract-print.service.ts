import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy, ServiceUnavailableException } from "@nestjs/common";
import { CONTRACT_PRINT_FIELDS, REPRESENTATIVE_PROFILE_FIELDS, type ContractPrintPreparation, type ContractPrintValues, type ContractPrintEditableFields, type ContractPrintTemplateSet } from "@gopark/contracts";
import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { makeUserRepository } from "../../common/application/repository.factory.js";
import type { RequestUser } from "../rbac/request-user.js";
import { ContractTemplatesService } from "./contract-templates.service.js";
import { renderContractPdf } from "./contract-pdf.js";

type Snapshot={version:1;values:ContractPrintValues;templates:ContractPrintTemplateSet;savedAt:string};
const readOnly=new Set(["contractNumber","contractDate","representativeName","vehicleMakeModel","vehiclePlate","reimbursement"]);
export function validatePrintValues(values:ContractPrintValues){
  for(const [key,label]of Object.entries(CONTRACT_PRINT_FIELDS)){
    const value=values[key as keyof ContractPrintValues];
    if(typeof value!=="string" || !value.trim())throw new BadRequestException(`Заполните поле «${label}»`);
    if(value.length>1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw new BadRequestException(`Некорректное значение поля «${label}»`);
  }
  for(const key of ["signedDate","contractDate","authorityDate"] as const){
    const v=values[key];if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new BadRequestException(`Укажите корректную дату: ${CONTRACT_PRINT_FIELDS[key]}`);
  }
}
@Injectable()
export class ContractPrintService implements OnModuleDestroy {
  private readonly prisma=new PrismaService();
  private readonly users=makeUserRepository();
  constructor(private readonly templates:ContractTemplatesService){}
  onModuleDestroy(){return this.prisma.onModuleDestroy();}
  private get client(){const p=this.prisma.client;if(!p)throw new ServiceUnavailableException("Печать документов доступна при подключённой базе данных");return p;}
  private async source(id:string){
    const row=await this.client.contract.findUnique({where:{id},include:{driver:true,car:true,obligations:{where:{type:"installment"},take:1,orderBy:{dueDate:"asc"},select:{metadata:true}}}});
    if(!row)throw new NotFoundException("Договор не найден");
    let creatorId=row.createdByUserId;
    if(!creatorId){
      const audit=await this.client.auditLog.findFirst({where:{action:"contract.created",entityId:id},orderBy:{createdAt:"asc"},select:{actorUserId:true,afterData:true}});
      const actor=audit?.afterData?.actor;
      if(audit?.actorUserId)creatorId=audit.actorUserId;
      else if(actor?.id && actor?.role){const u=await this.users.findByRequestPrincipal(actor.id,actor.role);creatorId=u?.id;}
    }
    const creator=creatorId?await this.client.user.findUnique({where:{id:creatorId},select:{id:true,firstName:true,lastName:true,middleName:true,contractPrintProfile:true}}):null;
    const creatorName=row.createdByName||(creator?[creator.lastName,creator.firstName,creator.middleName].filter(Boolean).join(" "):"");
    return{row,creator,creatorId,creatorName};
  }
  async prepare(id:string,user:RequestUser|null):Promise<ContractPrintPreparation>{
    const {row,creator,creatorName}=await this.source(id);
    const actor=user?await this.users.findByRequestPrincipal(user.id,user.role):null;
    const snapshot=row.printDetails as Snapshot|null;
    if(snapshot)return{values:snapshot.values,canSaveProfile:actor?.id===creator?.id,saved:true,templateRevision:snapshot.templates.revision};
    const profile=creator?.contractPrintProfile??{};
    const driverProfile=row.driver.contractPrintProfile??{};
    const num=(v:any)=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(Number(v??0));
    const md=row.obligations[0]?.metadata??{};
    const charges=[Number(md.insuranceAmount)>0?`страхование ${num(md.insuranceAmount)} сом в день`:`страхование ${num(row.monthlyInsuranceAmount)} сом в месяц`,Number(md.gpsAmount)>0?`GPS ${num(md.gpsAmount)} сом в день`:`GPS ${num(row.monthlyGpsAmount)} сом в месяц`].join("; ");
    const values:ContractPrintValues={
      contractNumber:row.contractNumber,contractDate:row.startDate.toISOString().slice(0,10),signedDate:row.startDate.toISOString().slice(0,10),supplementNumber:row.contractNumber,
      representativeName:creatorName,representativeDocument:profile.representativeDocument??"",representativeIssuer:profile.representativeIssuer??"",authorityNumber:profile.authorityNumber??"",authorityDate:profile.authorityDate??"",
      sellerName:"ОсОО «Гоу Парк»",sellerInn:"02604202410294",sellerRegistration:"302887-3301 ООО",sellerOkpo:"32783086",sellerAddress:"г. Бишкек, ул. Тимирязева, 128",
      driverName:driverProfile.driverName??[row.driver.lastName,row.driver.firstName,row.driver.middleName].filter(Boolean).join(" "),driverInn:driverProfile.driverInn??"",driverPassport:driverProfile.driverPassport??row.driver.passportNumber??"",driverIssuer:driverProfile.driverIssuer??"",driverPhone:row.driver.phone,relativeContact:driverProfile.relativeContact??row.driver.nearestRelativePhone??"",
      vehicleMakeModel:`${row.car.make} ${row.car.model}`,vehiclePlate:row.car.plateNumber,reimbursement:charges,
    };
    // Do not silently apply GoPark legal details to another company.
    const company=row.driver.companyName??row.car.companyName;
    if(company&&!/гоу\s*парк|go\s*park/i.test(company)){values.sellerName=company;values.sellerInn="";values.sellerRegistration="";values.sellerOkpo="";values.sellerAddress="";}
    return{values,canSaveProfile:!!creator&&actor?.id===creator.id,saved:false,templateRevision:(await this.templates.get()).revision};
  }
  async saveAndRender(id:string,input:ContractPrintEditableFields,user:RequestUser|null):Promise<Buffer>{
    const prepared=await this.prepare(id,user);
    const values={...prepared.values};
    for(const key of Object.keys(CONTRACT_PRINT_FIELDS) as (keyof ContractPrintValues)[])if(!readOnly.has(key)){
      const v=(input as unknown as Record<string,unknown>)?.[key];
      if(typeof v!=="string")throw new BadRequestException(`Заполните поле «${CONTRACT_PRINT_FIELDS[key]}»`);
      values[key]=v.trim();
    }
    validatePrintValues(values);
    const {row,creatorId}=await this.source(id);
    const previous=row.printDetails as Snapshot|null;
    const templates=previous?.templates??await this.templates.get();
    // Render first: a failed PDF must not save a partially prepared document/profile.
    const pdf=await renderContractPdf(templates,values);
    const snapshot:Snapshot={version:1,values,templates,savedAt:new Date().toISOString()};
    await this.client.$transaction(async(tx:any)=>{
      // A concurrent first print must not replace an already fixed set of legal terms.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contract-print:${id}`}))`;
      const current=await tx.contract.findUnique({where:{id},select:{printDetails:true}});
      if((current.printDetails?.savedAt??null)!==(previous?.savedAt??null))throw new BadRequestException("Документы изменены другим сотрудником. Откройте форму заново.");
      await tx.contract.update({where:{id},data:{printDetails:snapshot,createdByUserId:creatorId??undefined,createdByName:values.representativeName}});
      if(!previous||["driverName","driverInn","driverPassport","driverIssuer","relativeContact"].some(k=>previous.values[k as keyof ContractPrintValues]!==values[k as keyof ContractPrintValues])) await tx.driver.update({where:{id:row.driverId},data:{contractPrintProfile:Object.fromEntries(["driverName","driverInn","driverPassport","driverIssuer","relativeContact"].map(k=>[k,values[k as keyof ContractPrintValues]]))}});
      if(prepared.canSaveProfile&&creatorId&&(!previous||REPRESENTATIVE_PROFILE_FIELDS.some(key=>previous.values[key]!==values[key]))){
        const profile=Object.fromEntries(REPRESENTATIVE_PROFILE_FIELDS.map(key=>[key,values[key]]));
        await tx.user.update({where:{id:creatorId},data:{contractPrintProfile:profile}});
      }
    });
    return pdf;
  }
  async download(id:string){
    const row=await this.client.contract.findUnique({where:{id},select:{printDetails:true}});
    const saved=row?.printDetails as Snapshot|null;
    if(!saved)throw new BadRequestException("Сначала заполните реквизиты документов для печати");
    validatePrintValues(saved.values);return renderContractPdf(saved.templates,saved.values);
  }
}
