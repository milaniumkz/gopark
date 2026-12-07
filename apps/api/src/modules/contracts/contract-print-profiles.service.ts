import { BadRequestException, ForbiddenException, Injectable, OnModuleDestroy, NotFoundException } from "@nestjs/common";
import { COMPANY_PRINT_FIELDS, REPRESENTATIVE_PROFILE_FIELDS, type CompanyPrintProfile, type OwnPrintProfile, type RepresentativePrintProfile } from "@gopark/contracts";
import { makeSettingsRepository, makeUserRepository } from "../../common/application/repository.factory.js";
import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";
import type { RequestUser } from "../rbac/request-user.js";
function companyKey(name:string):string{
 const value=name.normalize("NFKC").toLocaleLowerCase("ru").replace(/^(осоо|ооо|ooo|osoo)\s*/i,"").replace(/[\s«»"']/g,"");return value==="гоупарк"?"gopark":value;
}
export function defaultCompanyPrintProfile(companyName:string):CompanyPrintProfile{
 const goPark=companyKey(companyName)==="gopark";
 return{sellerName:goPark?"ОсОО «Гоу Парк»":companyName,sellerInn:goPark?"02604202410294":"",sellerRegistration:goPark?"302887-3301 ООО":"",sellerOkpo:goPark?"32783086":"",sellerAddress:goPark?"г. Бишкек, ул. Тимирязева, 128":""};
}
export function readPrintProfile(input:unknown,keys:readonly string[]):Record<string,string>{
 if(!input||typeof input!=="object"||Array.isArray(input))throw new BadRequestException("Некорректные реквизиты");
 const result:Record<string,string>={};
 for(const key of keys){const v=(input as Record<string,unknown>)[key];if(v===undefined)continue;if(typeof v!=="string"||v.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw new BadRequestException("Реквизиты должны быть текстом до 1000 символов");if(key.endsWith("Date")&&v&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))throw new BadRequestException("Укажите корректную дату");result[key]=v.trim();}
 return result;
}
@Injectable()
export class ContractPrintProfilesService implements OnModuleDestroy{
 private readonly prisma=new PrismaService();private readonly users=makeUserRepository();private readonly settings=makeSettingsRepository();private memory=new Map<string,Record<string,string>>();
 onModuleDestroy(){return this.prisma.onModuleDestroy();}
 private async account(user:RequestUser|null){if(!user)throw new ForbiddenException();const account=await this.users.findByRequestPrincipal(user.id,user.role);if(!account)throw new NotFoundException("Аккаунт не найден");return account;}
 async own(user:RequestUser|null):Promise<OwnPrintProfile>{
  const account=await this.account(user);const row=await this.prisma.client?.user.findUnique({where:{id:account.id},select:{contractPrintProfile:true}});
  const saved=row?.contractPrintProfile??this.memory.get(account.id)??{};
  return{representativeName:[account.lastName,account.firstName,account.middleName].filter(Boolean).join(" ")||account.displayName,profile:Object.fromEntries(REPRESENTATIVE_PROFILE_FIELDS.map(k=>[k,saved[k]??""])) as RepresentativePrintProfile};
 }
 async saveOwn(input:unknown,user:RequestUser|null){const account=await this.account(user);const current=await this.own(user);const profile={...current.profile,...readPrintProfile(input,REPRESENTATIVE_PROFILE_FIELDS)};if(this.prisma.client)await this.prisma.client.user.update({where:{id:account.id},data:{contractPrintProfile:profile}});else this.memory.set(account.id,profile);return{...current,profile};}
 async company(companyName:string,fallback?:Partial<CompanyPrintProfile>):Promise<CompanyPrintProfile>{const row=await this.prisma.client?.companyPrintProfile.findUnique({where:{companyName}});return{...defaultCompanyPrintProfile(companyName),...(fallback&&companyKey(fallback.sellerName??"")===companyKey(companyName)?Object.fromEntries(COMPANY_PRINT_FIELDS.filter(k=>typeof fallback[k]==="string").map(k=>[k,fallback[k]])):{}),...(row?.data??this.memory.get(`company:${companyName}`)??{})};}
 async companies(user:RequestUser|null){const settings=await this.settings.getOverview();const names=settings.companies.filter(name=>!user?.companyName||name===user.companyName);return Promise.all(names.map(async companyName=>({companyName,profile:await this.company(companyName)})));}
 async saveCompany(name:string,input:unknown,user:RequestUser|null){const available=await this.companies(user);if(!available.some(c=>c.companyName===name))throw new ForbiddenException("Компания недоступна");const data={...await this.company(name),...readPrintProfile(input,COMPANY_PRINT_FIELDS)};if(this.prisma.client)await this.prisma.client.companyPrintProfile.upsert({where:{companyName:name},create:{companyName:name,data},update:{data}});else this.memory.set(`company:${name}`,data);return data;}
}
