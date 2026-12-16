import {Body,Controller,Param,ParseUUIDPipe,Post} from "@nestjs/common";
import {Roles} from "../rbac/roles.decorator.js";
import {CurrentUser} from "../rbac/current-user.decorator.js";
import type {RequestUser} from "../rbac/request-user.js";
import {OperationalStatusService} from "./operational-status.service.js";
@Controller("operational-status")
export class OperationalStatusController{
 constructor(private readonly service:OperationalStatusService){}
 @Post("cars/:id/return-to-work") @Roles("owner","admin")
 restoreCar(@Param("id",ParseUUIDPipe)id:string,@Body()body:{reason?:string}|undefined,@CurrentUser()actor:RequestUser){return this.service.restore("car",id,body?.reason??"",actor);}
 @Post("drivers/:id/return-to-work") @Roles("owner","admin")
 restoreDriver(@Param("id",ParseUUIDPipe)id:string,@Body()body:{reason?:string}|undefined,@CurrentUser()actor:RequestUser){return this.service.restore("driver",id,body?.reason??"",actor);}
}
