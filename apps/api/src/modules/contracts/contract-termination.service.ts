import{makeUserRepository}from"../../common/application/repository.factory.js";
import{readPrintProfile,ContractPrintProfilesService}from"./contract-print-profiles.service.js";
import{randomUUID}from"node:crypto";
import{BadRequestException,ConflictException,Injectable,NotFoundException,OnModuleDestroy,ServiceUnavailableException}from'@nestjs/common';
import{inferContractCity,REPRESENTATIVE_PROFILE_FIELDS,CONTRACT_PRINT_FIELDS,TERMINATION_COMPUTED_FIELDS,TERMINATION_DEFAULT_REASON,requiredContractPrintFields,withTerminationAmounts,terminationAmount,moneyInRussian,type ContractPrintValues,type ContractPrintTemplateSet,type ContractPrintPreparation}from'@gopark/contracts';
import{PrismaService}from'../../infrastructure/prisma/prisma.service.js';
import{ContractPrintService,validatePrintValues}from'./contract-print.service.js';
import{ContractTemplatesService}from'./contract-templates.service.js';
import{ContractsService}from'./contracts.service.js';
import{renderContractPdf}from'./contract-pdf.js';
import type{RequestUser}from'../rbac/request-user.js';
type Agreement={version:1|2;values:ContractPrintValues;templates:ContractPrintTemplateSet;savedAt:string;createdBy:string;sourceValues:ContractPrintValues};
const locked=new Set<string>(['currentUserName','contractCity','contractNumber','contractDate','representativeName','vehicleMakeModel','vehiclePlate','vehicleVin','principalAmount','principalAmountWords','dailyPayment','dailyPaymentWords','contractTerm','reimbursement',...TERMINATION_COMPUTED_FIELDS]);
export function normalizeTerminationValues(base:ContractPrintValues,input:Record<string,unknown>,templates:ContractPrintTemplateSet):ContractPrintValues{
 const result={...base};for(const key of Object.keys(CONTRACT_PRINT_FIELDS) as (keyof ContractPrintValues)[]){if(locked.has(key)||input[key]===undefined)continue;const value=input[key];if(typeof value!=='string'||value.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value))throw new BadRequestException(`Некорректное значение поля «${CONTRACT_PRINT_FIELDS[key]}»`);result[key]=value.trim();}
 for(const key of ['terminationPaymentDebt','terminationRepairDebt','terminationFineDebt'] as const){const cents=terminationAmount(result[key]);if(cents===null)throw new BadRequestException(`Укажите сумму не меньше нуля: ${CONTRACT_PRINT_FIELDS[key]}`);result[key]=(cents/100).toFixed(2);}
 const computed=withTerminationAmounts(result,moneyInRussian);if(!computed.terminationTotalDebt)throw new BadRequestException("Общая задолженность превышает допустимую сумму");validatePrintValues(computed,templates);
 for(const key of ['terminationPaymentDueDate','terminationReturnDate'] as const){if(computed[key]&&computed[key]<computed.terminationDate)throw new BadRequestException(`${CONTRACT_PRINT_FIELDS[key]} не может быть раньше даты соглашения`);}
 return computed;
}
@Injectable()
export class ContractTerminationService implements OnModuleDestroy{
 private readonly prisma=new PrismaService();
 private readonly users=makeUserRepository();
 constructor(private readonly printing:ContractPrintService,private readonly templates:ContractTemplatesService,private readonly contracts:ContractsService,private readonly profiles:ContractPrintProfilesService){}
 onModuleDestroy(){return this.prisma.onModuleDestroy();}
 private get client(){if(!this.prisma.client)throw new ServiceUnavailableException('Соглашение доступно при подключённой базе данных');return this.prisma.client;}
 private async row(id:string){const row=await this.client.contract.findUnique({where:{id},select:{terminationPrintDetails:true,printDetails:true,driverId:true,carId:true}});if(!row)throw new NotFoundException('Договор не найден');return row;}
 async prepare(id:string,user:RequestUser|null,currentRepresentative=false):Promise<ContractPrintPreparation>{
  const row=await this.row(id),saved=row.terminationPrintDetails as Agreement|null;
  const frozen=()=>({values:{...saved!.values,contractCity:saved!.values.contractCity??inferContractCity(saved!.templates)??"Бишкек"},saved:true,canSaveProfile:false,documentCount:1,documentTitles:['Соглашение о расторжении договора'],templateRevision:saved!.templates.revision,documentVersion:saved!.savedAt,requiredFields:requiredContractPrintFields(saved!.templates,false)});
  if(saved&&!currentRepresentative)return frozen();
  const account=user?await this.users.findByRequestPrincipal(user.id,user.role):null;
  if(!account)throw new BadRequestException('Не удалось определить сотрудника, оформляющего расторжение');
  const own=await this.profiles.own(user);
  if(saved&&saved.version===2&&saved.createdBy===account.id&&saved.values.representativeName===own.representativeName)return{...frozen(),canSaveProfile:true};
  const signer={...own.profile,representativeName:own.representativeName,currentUserName:own.representativeName};
  if(saved)return{...frozen(),values:{...frozen().values,...signer},saved:false,canSaveProfile:true};
  const [base,details,library]=await Promise.all([this.printing.prepare(id,user),this.contracts.getById(id),this.templates.get()]);
  // Keep original printed facts when the vehicle/driver has since been reassigned.
  const original=(row.printDetails as any)?.values as Partial<ContractPrintValues>|undefined;
  const values=withTerminationAmounts({...base.values,...original,...signer,terminationNumber:original?.contractNumber??base.values.contractNumber,terminationDate:new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bishkek',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date()),terminationReason:TERMINATION_DEFAULT_REASON,terminationPaymentDebt:String(details?.overdueDebt??0),terminationRepairDebt:'',terminationFineDebt:'',terminationPaymentDueDate:'',terminationReturnDate:''},moneyInRussian);
  const templates={...library,documents:library.documents.filter(d=>d.id==='termination')};
  return{values,saved:false,canSaveProfile:true,documentCount:1,documentTitles:templates.documents.map(d=>d.title),templateRevision:templates.revision,documentVersion:null,requiredFields:requiredContractPrintFields(templates,false)};
 }
 async saveAndRender(id:string,payload:{values?:Record<string,unknown>;version?:string|null},user:RequestUser|null){
  if(!payload||typeof payload!=='object'||!payload.values||typeof payload.values!=='object'||Array.isArray(payload.values))throw new BadRequestException('Заполните данные соглашения');
  const before=await this.row(id),previous=before.terminationPrintDetails as Agreement|null;
  if((payload.version??null)!==(previous?.savedAt??null))throw new ConflictException('Соглашение изменено другим сотрудником. Откройте форму заново.');
  const prepared=await this.prepare(id,user,true),library=previous?.templates??await this.templates.get(),templates={...library,documents:library.documents.filter(d=>d.id==='termination')};
  if(!templates.documents.length)throw new BadRequestException('Шаблон соглашения не найден');
  const values=normalizeTerminationValues(prepared.values,payload.values,templates);const pdf=await renderContractPdf(templates,values);const savedAt=new Date().toISOString();
  const account=user?await this.users.findByRequestPrincipal(user.id,user.role):null;if(!account)throw new BadRequestException('Аккаунт сотрудника не найден');
  const profile=readPrintProfile(values,REPRESENTATIVE_PROFILE_FIELDS);
  const snapshot:Agreement={version:2,values,templates,savedAt,createdBy:account.id,sourceValues:prepared.values};
  await this.client.$transaction(async(tx:any)=>{await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`termination-print:${id}`}))`;const current=await tx.contract.findUnique({where:{id},select:{terminationPrintDetails:true}});if(!current)throw new NotFoundException('Договор не найден');if((current.terminationPrintDetails?.savedAt??null)!==(previous?.savedAt??null))throw new ConflictException('Соглашение изменено другим сотрудником. Откройте форму заново.');await tx.contract.update({where:{id},data:{terminationPrintDetails:snapshot}});await tx.user.update({where:{id:account.id},data:{contractPrintProfile:profile}});await tx.auditLog.create({data:{correlationId:randomUUID(),action:'contract.termination_agreement.saved',entityType:'contract',entityId:id,beforeData:{savedAt:previous?.savedAt??null},afterData:{savedAt,templateRevision:templates.revision},actorUserId:account.id}});});
  return pdf;
 }
 async download(id:string){const row=await this.row(id),saved=row.terminationPrintDetails as Agreement|null;if(!saved)throw new BadRequestException('Сначала сохраните соглашение о расторжении');validatePrintValues(saved.values,saved.templates);return renderContractPdf(saved.templates,saved.values);}
}
