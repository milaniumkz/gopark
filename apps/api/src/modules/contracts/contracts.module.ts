import{ContractTerminationService}from"./contract-termination.service.js";
import {VehicleCatalogModule} from "../vehicle-catalog/vehicle-catalog.module.js";
import { ContractPrintProfilesService } from "./contract-print-profiles.service.js";
import { ContractPrintProfilesController } from "./contract-print-profiles.controller.js";
import { ContractTemplatesController } from "./contract-templates.controller.js";
import { ContractTemplatesService } from "./contract-templates.service.js";
import { ContractPrintService } from "./contract-print.service.js";
import { Module } from "@nestjs/common";
import { ContractsController } from "./contracts.controller.js";
import { ContractsService } from "./contracts.service.js";
import { FinanceWorkflowModule } from "../finance-workflow/finance-workflow.module.js";
import { AuditModule } from "../audit/audit.module.js";

@Module({
  imports: [VehicleCatalogModule, FinanceWorkflowModule, AuditModule],
  controllers: [ContractsController, ContractTemplatesController, ContractPrintProfilesController],
  providers: [ContractTerminationService,ContractsService, ContractTemplatesService, ContractPrintService, ContractPrintProfilesService],
})
export class ContractsModule {}
