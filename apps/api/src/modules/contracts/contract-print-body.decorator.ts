import {createParamDecorator,type ExecutionContext} from "@nestjs/common";
/** Print values have template-dependent requirements and optional empty addresses.
 * ContractPrintService validates every required value after resolving the template.
 * The generic top-level nonempty-body pipe cannot validate this payload. */
export const ContractPrintBody=createParamDecorator((_data:unknown,context:ExecutionContext)=>context.switchToHttp().getRequest().body);
