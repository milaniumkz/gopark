import { Body, Controller, Get, Post } from "@nestjs/common";
import type { VehicleCatalogChange } from "@gopark/contracts";
import { Roles } from "../rbac/roles.decorator.js";
import { VehicleCatalogService } from "./vehicle-catalog.service.js";

@Controller("vehicle-catalog")
export class VehicleCatalogController {
  constructor(private readonly service: VehicleCatalogService) {}
  @Get()
  @Roles("owner", "admin", "finance", "manager", "operator", "auditor")
  get() { return this.service.get(); }
  @Post("change")
  @Roles("owner", "admin", "finance")
  change(@Body() input: VehicleCatalogChange) { return this.service.change(input); }
}
