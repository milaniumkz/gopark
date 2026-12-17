import {VehicleCatalogModule} from "../vehicle-catalog/vehicle-catalog.module.js";
import { Module } from "@nestjs/common";
import { CarsController } from "./cars.controller.js";
import { CarsService } from "./cars.service.js";
import { AuditModule } from "../audit/audit.module.js";

@Module({
  imports: [VehicleCatalogModule, AuditModule],
  controllers: [CarsController],
  providers: [CarsService],
})
export class CarsModule {}
