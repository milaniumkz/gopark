import { validatePrintTemplates } from "./contract-templates.service.js";
import { renderContractPdf } from "./contract-pdf.js";
import { Body, Controller, Get, Post, StreamableFile } from "@nestjs/common";
import { CONTRACT_PRINT_FIELDS, type ContractPrintValues, type ContractPrintTemplateSet } from "@gopark/contracts";
import { Roles } from "../rbac/roles.decorator.js";
import { ContractTemplatesService } from "./contract-templates.service.js";
@Controller("contract-templates")
export class ContractTemplatesController {
  constructor(private readonly templates:ContractTemplatesService){}
  @Get()
  @Roles("owner","admin","finance","manager","operator","auditor")
  get(){return this.templates.get();}
  @Post("preview")
  @Roles("owner","admin","finance","manager","operator","auditor")
  async preview(@Body() input:ContractPrintTemplateSet){
    validatePrintTemplates(input);
    const values=Object.fromEntries(Object.entries(CONTRACT_PRINT_FIELDS).map(([key,label])=>[key,`[${label}]`])) as ContractPrintValues;
    values.contractNumber="ОБРАЗЕЦ";
    return new StreamableFile(await renderContractPdf(input,values),{type:"application/pdf",disposition:'attachment; filename="gopark-template-preview.pdf"'});
  }
  @Post()
  @Roles("owner","admin","finance")
  save(@Body() input:ContractPrintTemplateSet){return this.templates.save(input);}
}
