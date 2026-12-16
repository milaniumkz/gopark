import {BadRequestException,ForbiddenException,Injectable,NotFoundException,ServiceUnavailableException, type OnModuleDestroy} from "@nestjs/common";
import {randomUUID} from "node:crypto";
import {PrismaService} from "../../infrastructure/prisma/prisma.service.js";
import type {RequestUser} from "../rbac/request-user.js";
import {matchesCompanyScope} from "../rbac/company-scope.js";
import {parseDriverStatusRequestPeriod} from "../mobile-read/driver-status-request-period.js";
const blocking=["repair","accident","impound","idle","force_majeure","day_off","vacation"];
export async function returnToWork(client:any,kind:"car"|"driver",id:string,note:string,actor:RequestUser,attempt=0){
 if(!["owner","admin"].includes(actor.role)||actor.customRoleKey)throw new ForbiddenException("Только владелец и администратор могут снять рабочий статус");
 if(typeof note!=="string"||!note.trim()||note.length>1000)throw new BadRequestException("Укажите причину смены статуса (до 1000 символов)");
 const reason=note.trim();const now=new Date();const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bishkek",year:"numeric",month:"2-digit",day:"2-digit"}).format(now);
 const yesterday=new Date(`${today}T00:00:00Z`);yesterday.setUTCDate(yesterday.getUTCDate()-1);const end=yesterday.toISOString().slice(0,10);
 return client.$transaction(async(tx:any)=>{
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(2036548157)`;
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`operational-status:${kind}:${id}`}))`;
  const assignment=await tx.carAssignment.findFirst({where:{[kind==="car"?"carId":"driverId"]:id,endedAt:null},orderBy:{startedAt:"desc"}});
  const carId=kind==="car"?id:assignment?.carId;const driverId=kind==="driver"?id:assignment?.driverId;
  const car=carId?await tx.car.findUnique({where:{id:carId}}):null;const driver=driverId?await tx.driver.findUnique({where:{id:driverId}}):null;
  if(kind==="car"?!car:!driver)throw new NotFoundException("Запись не найдена");
  if(car&&!matchesCompanyScope(actor,car.companyName)||driver&&!matchesCompanyScope(actor,driver.companyName))throw new ForbiddenException("Запись относится к другой компании");
  const incidents=await tx.incident.findMany({where:{incidentType:{in:blocking},status:{notIn:["closed","resolved","archived"]},OR:[...(carId?[{carId}]:[]),...(driverId?[{driverId,carId:null}]:[])]}});
  for(const incident of incidents)await tx.incident.update({where:{id:incident.id},data:{status:"archived",statusHistory:[...(Array.isArray(incident.statusHistory)?incident.statusHistory:[]),{status:"archived",serviceStage:incident.serviceStage??null,changedAt:now.toISOString(),note:`Возврат в работу администратором: ${reason}`,actorUserId:actor.id}],description:[incident.description,`Возврат в работу ${today}: ${reason}`].filter(Boolean).join("\n")}});
  const requests=driverId?await tx.driverStatusRequest.findMany({where:{driverId,status:"approved",type:{in:["force_majeure","day_off","vacation","accident","idle"]}}}):[];
  const endedRequests=[];
  for(const request of requests){const range=parseDriverStatusRequestPeriod(request.period);if(range&&(range.startDate>today||range.endDate<today))continue;
   const period=range&&range.startDate<today?`${range.startDate} .. ${end}`:request.period;
   await tx.driverStatusRequest.update({where:{id:request.id},data:{status:range&&range.startDate<today?"approved":"closed",period,note:[request.note,`Завершено администратором ${now.toISOString()}: ${reason}. Исходный период: ${request.period}`].filter(Boolean).join("\n")}});
   await tx.obligation.updateMany({where:{deferredByStatusRequestId:request.id,dueDate:{lt:new Date(`${today}T00:00:00Z`)}},data:{deferredUntil:new Date(`${end}T00:00:00Z`)}});
   await tx.obligation.updateMany({where:{deferredByStatusRequestId:request.id,dueDate:{gte:new Date(`${today}T00:00:00Z`)}},data:{deferredUntil:null,deferredByStatusRequestId:null}});endedRequests.push(request.id);
  }
  if(driver)await tx.driver.update({where:{id:driver.id},data:{status:"active",terminatedAt:null}});
  if(car)await tx.car.update({where:{id:car.id},data:{status:assignment?"assigned":"free"}});
  await tx.auditLog.create({data:{action:"operational_status.returned_to_work",entityType:kind,entityId:id,actorUserId:actor.id,correlationId:randomUUID(),beforeData:JSON.parse(JSON.stringify({carStatus:car?.status??null,driverStatus:driver?.status??null,terminatedAt:driver?.terminatedAt??null,incidentIds:incidents.map((i:any)=>i.id),statusRequests:requests})),afterData:{carId:carId??null,driverId:driverId??null,carStatus:car?(assignment?"assigned":"free"):null,driverStatus:driver?"active":null,reason,endedRequests}}});
  return {carId:carId??null,driverId:driverId??null,status:"active",archivedIncidents:incidents.length,endedRequests:endedRequests.length};
 },{isolationLevel:"Serializable"}).catch((error:any)=>{if(error?.code==="P2034"&&attempt<2)return returnToWork(client,kind,id,reason,actor,attempt+1);throw error;});
}
@Injectable()
export class OperationalStatusService implements OnModuleDestroy{
 private readonly prisma=new PrismaService();
 onModuleDestroy(){return this.prisma.onModuleDestroy();}
 restore(kind:"car"|"driver",id:string,reason:string,actor:RequestUser){if(!this.prisma.client)throw new ServiceUnavailableException("Для смены статуса требуется база данных");return returnToWork(this.prisma.client,kind,id,reason,actor);}
}
