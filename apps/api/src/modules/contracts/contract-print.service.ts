import {normalizeContractCity,UNSAVED_CONTRACT_NUMBER,type ContractPrintDraftInput,type ContractDraftPrintRequest} from "@gopark/contracts";
import {readPrintProfile} from "./contract-print-profiles.service.js";
import {inferContractCity} from "@gopark/contracts";
import {regularContractTemplates} from "@gopark/contracts";
import {VehicleCatalogService} from "../vehicle-catalog/vehicle-catalog.service.js";
import {vehicleCatalogTechnicalDefaults,VEHICLE_TECHNICAL_FIELDS} from "@gopark/contracts";
import { assertDriverLicenseProfile } from "../../common/contracts/driver-print-profile.js";
import { ContractPrintProfilesService } from "./contract-print-profiles.service.js";
import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy, Optional, ServiceUnavailableException } from "@nestjs/common";
import { completeContractPrintTemplates, requiredContractPrintFields, isOptionalContractPrintField, DRIVER_PRINT_PROFILE_FIELDS, DEFAULT_CONTRACT_PRINT_TEMPLATES, moneyInRussian, printedContractTerm, CONTRACT_PRINT_FIELDS, REPRESENTATIVE_PROFILE_FIELDS, type ContractPrintPreparation, type ContractPrintValues, type ContractPrintEditableFields, type ContractPrintTemplateSet } from "@gopark/contracts";
import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import { makeUserRepository } from "../../common/application/repository.factory.js";
import type { RequestUser } from "../rbac/request-user.js";
import { ContractTemplatesService } from "./contract-templates.service.js";
import { renderContractPdf } from "./contract-pdf.js";

type Snapshot={version:1;values:ContractPrintValues;templates:ContractPrintTemplateSet;savedAt:string;sourceValues?:ContractPrintValues};
const readOnly=new Set(["currentUserName","contractCity","contractNumber","contractDate","representativeName","vehicleMakeModel","vehiclePlate","reimbursement","vehicleVin","principalAmount","principalAmountWords","dailyPayment","dailyPaymentWords","contractTerm"]);
export function validatePrintValues(values:ContractPrintValues,templates:ContractPrintTemplateSet=regularContractTemplates(DEFAULT_CONTRACT_PRINT_TEMPLATES)){
  const required=new Set<string>();
  const collect=(n:any)=>{if(n.type==="printField")required.add(n.attrs.key);for(const c of n.content??[])collect(c);};
  templates.documents.forEach(d=>d.pages.forEach(collect));
  for(const [key,label]of Object.entries(CONTRACT_PRINT_FIELDS)){
    if(!required.has(key))continue;
    if(isOptionalContractPrintField(key) && !values[key as keyof ContractPrintValues]?.trim())continue;
    const value=values[key as keyof ContractPrintValues];
    if(typeof value!=="string" || !value.trim())throw new BadRequestException(`Заполните поле «${label}»`);
    if(value.length>1000 || /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw new BadRequestException(`Некорректное значение поля «${label}»`);
  }
  for(const key of Object.keys(values).filter(k=>k.endsWith("Date")&&required.has(k)) as (keyof ContractPrintValues)[]){
    const v=values[key];if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new BadRequestException(`Укажите корректную дату: ${CONTRACT_PRINT_FIELDS[key]}`);
  }
}
@Injectable()
export class ContractPrintService implements OnModuleDestroy {
  private readonly prisma=new PrismaService();
  private readonly users=makeUserRepository();
  constructor(private readonly templates:ContractTemplatesService,private readonly profiles:ContractPrintProfilesService=new ContractPrintProfilesService(),@Optional() private readonly catalog?:VehicleCatalogService){}
  async onModuleDestroy(){await this.prisma.onModuleDestroy();await this.profiles.onModuleDestroy();}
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
  async prepare(id:string,user:RequestUser|null,applySavedValues=true):Promise<ContractPrintPreparation>{
    const {row,creator,creatorName}=await this.source(id);
    const actor=user?await this.users.findByRequestPrincipal(user.id,user.role):null;
    return this.prepareSource(row,creator,creatorName,actor,user,applySavedValues);
  }
  async prepareDraft(input:ContractPrintDraftInput,user:RequestUser|null):Promise<ContractPrintPreparation>{
    const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
    if(!object(input)||!object(input.driver)||!object(input.car)||!object(input.contract))throw new BadRequestException("Некорректные данные формы договора");
    const text=(value:unknown,required=false)=>{
      if(value===undefined&&!required)return undefined;
      if(typeof value!=="string"||value.length>1000||/[\u0000-\u001f]/.test(value)||(required&&!value.trim()))throw new BadRequestException("Проверьте текстовые поля договора");
      return value.trim();
    };
    const date=(value:unknown)=>{const v=text(value,true)!;if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v)throw new BadRequestException("Укажите корректные даты договора");return new Date(v);};
    const amount=(value:unknown,required=false)=>{if(value===undefined&&!required)return 0;if(typeof value!=="number"||!Number.isFinite(value)||value<0||(required&&value<=0)||value>=1e12)throw new BadRequestException("Проверьте суммы договора");return value;};
    const driver={companyName:undefined as string|undefined,...Object.fromEntries(["firstName","lastName","middleName","passportNumber","licenseNumber","nearestRelativePhone","companyName"].map(k=>[k,text((input.driver as any)[k])])),phone:text(input.driver.phone,true),contractPrintProfile:{...readPrintProfile(input.driver.printProfile??{},DRIVER_PRINT_PROFILE_FIELDS),...readPrintProfile(input.contract.driverPrintProfile??{},DRIVER_PRINT_PROFILE_FIELDS)}};
    const car={...Object.fromEntries(["vin","plateNumber","make","model"].map(k=>[k,text((input.car as any)[k],true)])),companyName:text(input.car.companyName),color:text(input.car.color),productionYear:input.car.productionYear,contractPrintProfile:readPrintProfile(input.car.printProfile??{},Object.keys(CONTRACT_PRINT_FIELDS).filter(k=>k.startsWith("vehicle")))};
    if(car.productionYear!==undefined&&(!Number.isInteger(car.productionYear)||car.productionYear<1886||car.productionYear>2200))throw new BadRequestException("Проверьте год выпуска автомобиля");
    const companies=await this.profiles.companies(user);
    const company=driver.companyName??car.companyName??user?.companyName??companies[0]?.companyName;
    if(!company||!companies.some(c=>c.companyName===company)||driver.companyName&&car.companyName&&driver.companyName!==car.companyName)throw new BadRequestException("Компания недоступна");
    driver.companyName=company;car.companyName=company;
    const actor=user?await this.users.findByRequestPrincipal(user.id,user.role):null;
    if(!actor)throw new BadRequestException("Не удалось определить создателя договора");
    const own=await this.profiles.own(user);
    const creator={id:actor.id,contractPrintProfile:own.profile};
    const c=input.contract,startDate=date(c.startDate),endDate=date(c.endDate);
    if(endDate<startDate)throw new BadRequestException("Дата окончания раньше начала договора");
    const insurance=amount(c.monthlyInsuranceAmount),gps=amount(c.monthlyGpsAmount);
    let conclusionCity:string;try{conclusionCity=normalizeContractCity(c.conclusionCity);}catch(error){throw new BadRequestException(error instanceof Error?error.message:"Укажите город");}
    const row={driver,car,printDetails:null,contractNumber:UNSAVED_CONTRACT_NUMBER,conclusionCity,startDate,endDate,principalAmount:amount(c.principalAmount,true),installmentAmount:amount(c.installmentAmount,true),monthlyInsuranceAmount:insurance,monthlyGpsAmount:gps,obligations:[{metadata:{insuranceAmount:c.insuranceBillingMode==="daily"?insurance:0,gpsAmount:c.gpsBillingMode==="daily"?gps:0}}]};
    return this.prepareSource(row,creator,own.representativeName,actor,user,false);
  }
  private async validatedDraft(input:ContractDraftPrintRequest,user:RequestUser|null){
    if(!input?.draft||!input?.values||typeof input.values!=="object"||Array.isArray(input.values))throw new BadRequestException("Некорректные реквизиты договора");
    const prepared=await this.prepareDraft(input.draft,user);
    const values={...prepared.values,...readPrintProfile(input.values,Object.keys(CONTRACT_PRINT_FIELDS).filter(k=>!readOnly.has(k)&&!k.startsWith("termination")))} as ContractPrintValues;
    const templates=regularContractTemplates(completeContractPrintTemplates(await this.templates.get()));
    if(input.templateRevision!==undefined&&input.templateRevision!==templates.revision)throw new BadRequestException("Шаблоны документов изменились. Откройте реквизиты заново и проверьте новый предпросмотр.");
    assertDriverLicenseProfile(values);validatePrintValues(values,templates);
    return {values,templates};
  }
  async validateDraft(input:ContractDraftPrintRequest,user:RequestUser|null){
    await this.validatedDraft(input,user);return {valid:true};
  }
  async previewDraft(input:ContractDraftPrintRequest,user:RequestUser|null):Promise<Buffer>{
    const {values,templates}=await this.validatedDraft(input,user);
    // No database writes, document snapshots or number reservation before final save.
    return renderContractPdf(templates,{...values,contractNumber:"________",supplementNumber:values.supplementNumber===UNSAVED_CONTRACT_NUMBER?"________":values.supplementNumber},{preliminary:true});
  }
  private async prepareSource(row:any,creator:any,creatorName:string,actor:any,user:RequestUser|null,applySavedValues:boolean):Promise<ContractPrintPreparation>{
    const snapshot=row.printDetails as Snapshot|null;
    if(snapshot&&(user?.role==="auditor"||(user?.role==="manager"&&user.managerLevel!=="senior")))return{values:snapshot.values,canSaveProfile:false,saved:true,templateRevision:snapshot.templates.revision,documentCount:snapshot.templates.documents.length,documentTitles:snapshot.templates.documents.map(d=>d.title)};

    const profile={...(snapshot?.values??{}),...(creator?.contractPrintProfile??{})};
    const driverProfile={...(snapshot?.values??{}),...(row.driver.contractPrintProfile??{})};
    const vehicleProfile={...(snapshot?.values??{}),...(row.car.contractPrintProfile??{})};
    const technicalDefaults=vehicleCatalogTechnicalDefaults(await this.catalog?.get(),row.car.make,row.car.model,String(row.car.productionYear??vehicleProfile.vehicleYear??""));
    // New contracts use the dictionary; previously printed contracts keep their saved facts.
    for(const key of VEHICLE_TECHNICAL_FIELDS)if((!snapshot||!vehicleProfile[key]?.trim())&&technicalDefaults[key])vehicleProfile[key]=technicalDefaults[key];
    const num=(v:any)=>new Intl.NumberFormat("ru-RU",{maximumFractionDigits:2}).format(Number(v??0));
    const md=row.obligations[0]?.metadata??{};
    const charges=[Number(md.insuranceAmount)>0?`страхование ${num(md.insuranceAmount)} сом в день`:`страхование ${num(row.monthlyInsuranceAmount)} сом в месяц`,Number(md.gpsAmount)>0?`GPS ${num(md.gpsAmount)} сом в день`:`GPS ${num(row.monthlyGpsAmount)} сом в месяц`].join("; ");
    const values:ContractPrintValues={
      ...Object.fromEntries(Object.keys(CONTRACT_PRINT_FIELDS).map(key=>[key,""])) as ContractPrintValues,
      currentUserName:actor?[actor.lastName,actor.firstName,actor.middleName].filter(Boolean).join(" ")||actor.displayName:"",
      contractCity:row.conclusionCity??snapshot?.values.contractCity??inferContractCity(snapshot?.templates)??"Бишкек",
      contractNumber:row.contractNumber,contractDate:row.startDate.toISOString().slice(0,10),signedDate:snapshot?.values.signedDate??row.startDate.toISOString().slice(0,10),supplementNumber:snapshot?.values.supplementNumber??row.contractNumber,
      representativeName:creatorName,representativeDocument:profile.representativeDocument??"",representativeIssuer:profile.representativeIssuer??"",authorityNumber:profile.authorityNumber??"",authorityDate:profile.authorityDate??"",
      sellerName:"ОсОО «Гоу Парк»",sellerInn:"02604202410294",sellerRegistration:"302887-3301 ООО",sellerOkpo:"32783086",sellerAddress:"г. Бишкек, ул. Тимирязева, 128",
      driverName:driverProfile.driverName??[row.driver.lastName,row.driver.firstName,row.driver.middleName].filter(Boolean).join(" "),driverInn:driverProfile.driverInn??"",driverPassport:row.driver.passportNumber??driverProfile.driverPassport??"",driverIssuer:driverProfile.driverIssuer??"",driverPhone:row.driver.phone,relativeContact:driverProfile.relativeContact??row.driver.nearestRelativePhone??"",
      driverLicenseNumber:row.driver.licenseNumber??driverProfile.driverLicenseNumber??"",driverLicenseIssuedDate:driverProfile.driverLicenseIssuedDate??"",
      driverBirthDate:driverProfile.driverBirthDate??"",driverPassportIssuedDate:driverProfile.driverPassportIssuedDate??"",driverRegisteredAddress:driverProfile.driverRegisteredAddress??"",driverActualAddress:driverProfile.driverActualAddress??"",
      vehicleVin:row.car.vin,vehicleYear:row.car.productionYear?String(row.car.productionYear):vehicleProfile.vehicleYear??"",vehicleColor:row.car.color??vehicleProfile.vehicleColor??"",vehicleCategory:vehicleProfile.vehicleCategory??"",vehicleCountry:vehicleProfile.vehicleCountry??"",vehicleChassisBody:vehicleProfile.vehicleChassisBody?.trim()||row.car.vin,vehiclePower:vehicleProfile.vehiclePower??"",vehicleEngineType:vehicleProfile.vehicleEngineType??"",vehicleUnladenMass:vehicleProfile.vehicleUnladenMass??"",vehicleRegistrationDocument:vehicleProfile.vehicleRegistrationDocument??"",vehicleRegistrationDate:vehicleProfile.vehicleRegistrationDate??"",
      principalAmount:`${num(row.principalAmount)} сом`,principalAmountWords:moneyInRussian(Number(row.principalAmount)),dailyPayment:`${num(row.installmentAmount)} сом`,dailyPaymentWords:moneyInRussian(Number(row.installmentAmount)),contractTerm:printedContractTerm(row.startDate.toISOString().slice(0,10),row.endDate?.toISOString().slice(0,10)??null),
      vehicleMakeModel:`${row.car.make} ${row.car.model}`,vehiclePlate:row.car.plateNumber,reimbursement:charges,
    };
    const company=row.driver.companyName??row.car.companyName??"ГОУ Парк";
    const companyProfile=await this.profiles.company(company,snapshot?.values);
    Object.assign(values,companyProfile);
    // Preserve edits made specifically for this printed contract. If its source
    // record changes later, use that update instead of an obsolete override.
    if(applySavedValues && snapshot){
      for(const key of Object.keys(CONTRACT_PRINT_FIELDS) as (keyof ContractPrintValues)[]){
        if(!readOnly.has(key) && snapshot.values[key]!==undefined && (!snapshot.sourceValues || snapshot.sourceValues[key]===values[key]))values[key]=snapshot.values[key];
      }
    }
    const templates=regularContractTemplates(completeContractPrintTemplates(snapshot?.templates??await this.templates.get()));
    const saved=!!snapshot&&snapshot.templates.documents.length===templates.documents.length&&Object.keys(CONTRACT_PRINT_FIELDS).filter(k=>!k.startsWith("termination")&&k!=="currentUserName").every(k=>((k==="contractCity"&&snapshot.values.contractCity===undefined&&!row.conclusionCity) || (k.startsWith("driverLicense") && snapshot.values[k as keyof ContractPrintValues]===undefined) || snapshot.values[k as keyof ContractPrintValues]===values[k as keyof ContractPrintValues]));
    return{values,requiredFields:requiredContractPrintFields(templates),canSaveProfile:!!creator&&actor?.id===creator.id,saved,templateRevision:templates.revision,documentCount:templates.documents.length,documentTitles:templates.documents.map(d=>d.title)};
  }
  async saveAndRender(id:string,input:ContractPrintEditableFields,user:RequestUser|null):Promise<Buffer>{
    const prepared=await this.prepare(id,user,false);
    const values={...prepared.values};
    for(const key of Object.keys(CONTRACT_PRINT_FIELDS) as (keyof ContractPrintValues)[])if(!readOnly.has(key)&&!key.startsWith("termination")){
      const v=(input as unknown as Record<string,unknown>)?.[key];
      if(v===undefined && (key.startsWith("driverLicense") || isOptionalContractPrintField(key)))continue;
      if(typeof v!=="string")throw new BadRequestException(`Заполните поле «${CONTRACT_PRINT_FIELDS[key]}»`);
      values[key]=v.trim();
    }
    const {row,creatorId}=await this.source(id);
    const previous=row.printDetails as Snapshot|null;
    const templates=regularContractTemplates(completeContractPrintTemplates(previous?.templates??await this.templates.get()));
    assertDriverLicenseProfile(values);
    validatePrintValues(values,templates);
    // Render first: a failed PDF must not save a partially prepared document/profile.
    const pdf=await renderContractPdf(templates,values);
    const snapshot:Snapshot={version:1,values,templates,savedAt:new Date().toISOString(),sourceValues:prepared.values};
    await this.client.$transaction(async(tx:any)=>{
      // A concurrent first print must not replace an already fixed set of legal terms.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`contract-print:${id}`}))`;
      const current=await tx.contract.findUnique({where:{id},select:{printDetails:true}});
      if((current.printDetails?.savedAt??null)!==(previous?.savedAt??null))throw new BadRequestException("Документы изменены другим сотрудником. Откройте форму заново.");
      await tx.contract.update({where:{id},data:{printDetails:snapshot,createdByUserId:creatorId??undefined,createdByName:values.representativeName}});
      if(!previous||DRIVER_PRINT_PROFILE_FIELDS.some(k=>previous.values[k]!==values[k])) await tx.driver.update({where:{id:row.driverId},data:{licenseNumber:values.driverLicenseNumber,passportNumber:values.driverPassport,contractPrintProfile:Object.fromEntries(DRIVER_PRINT_PROFILE_FIELDS.map(k=>[k,values[k]]))}});
      const vehicleKeys=["vehicleYear","vehicleColor","vehicleCategory","vehicleCountry","vehicleChassisBody","vehiclePower","vehicleEngineType","vehicleUnladenMass","vehicleRegistrationDocument","vehicleRegistrationDate"] as const;
      await tx.car.update({where:{id:row.carId},data:{contractPrintProfile:Object.fromEntries(vehicleKeys.map(k=>[k,values[k]]))}});
      if(prepared.canSaveProfile&&creatorId&&(!previous||REPRESENTATIVE_PROFILE_FIELDS.some(key=>previous.values[key]!==values[key]))){
        const profile=Object.fromEntries(REPRESENTATIVE_PROFILE_FIELDS.map(key=>[key,values[key]]));
        await tx.user.update({where:{id:creatorId},data:{contractPrintProfile:profile}});
      }
    });
    return pdf;
  }
  async download(id:string,documentId?:string){
    const row=await this.client.contract.findUnique({where:{id},select:{printDetails:true}});
    const saved=row?.printDetails as Snapshot|null;
    if(!saved)throw new BadRequestException("Сначала заполните реквизиты документов для печати");
    validatePrintValues(saved.values,saved.templates);
    const documents=documentId?saved.templates.documents.filter(document=>document.id===documentId):saved.templates.documents;
    if(!documents.length)throw new BadRequestException("Документ не найден в сохранённом договоре");
    return renderContractPdf({...saved.templates,documents},saved.values);
  }
}
