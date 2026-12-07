import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { Roles } from "../rbac/roles.decorator.js";
import { CurrentUser } from "../rbac/current-user.decorator.js";
import type { RequestUser } from "../rbac/request-user.js";
import { ContractPrintProfilesService } from "./contract-print-profiles.service.js";
@Controller("contract-print-profiles")
export class ContractPrintProfilesController{
 constructor(private readonly profiles:ContractPrintProfilesService){}
 @Get("me") @Roles("owner","admin","finance","manager","auditor","operator")
 own(@CurrentUser()user:RequestUser|null){return this.profiles.own(user);}
 @Post("me") @Roles("owner","admin","finance","manager")
 saveOwn(@Body()input:unknown,@CurrentUser()user:RequestUser|null){return this.profiles.saveOwn(input,user);}
 @Get("companies") @Roles("owner","admin","finance","manager","auditor","operator")
 companies(@CurrentUser()user:RequestUser|null){return this.profiles.companies(user);}
 @Post("companies/:companyName") @Roles("owner","admin","finance")
 saveCompany(@Param("companyName")name:string,@Body()input:unknown,@CurrentUser()user:RequestUser|null){return this.profiles.saveCompany(name,input,user);}
}
