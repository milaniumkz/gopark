import { CONTRACT_PRINT_FIELDS, type ContractPrintValues } from "@gopark/contracts";
export const immutablePrintFields=new Set<string>(["currentUserName","contractCity","contractNumber","contractDate","representativeName","vehicleMakeModel","vehiclePlate","reimbursement","vehicleVin","principalAmount","principalAmountWords","dailyPayment","dailyPaymentWords","contractTerm"]);
type Draft={base:ContractPrintValues;values:ContractPrintValues;expires:number};
const drafts=new Map<string,Draft>();
export function contractPrintDraftKey(role:string,userId:string,contractId:string){return `${role}:${userId}:${contractId}`;}
export function saveContractPrintDraft(key:string,base:ContractPrintValues,values:ContractPrintValues){
 drafts.delete(key);drafts.set(key,{base:{...base},values:{...values},expires:Date.now()+60*60*1000});
 if(drafts.size>20)drafts.delete(drafts.keys().next().value!);
}
export function clearContractPrintDraft(key:string){drafts.delete(key);}
/** Merge only local changes whose source has not since been edited elsewhere. */
export function contractPrintDraftChanges(key:string,source:Partial<ContractPrintValues>):Partial<ContractPrintValues>{
 const draft=drafts.get(key);if(!draft)return{};
 if(draft.expires<=Date.now()){drafts.delete(key);return{};}
 const changes:Partial<ContractPrintValues>={};
 for(const field of Object.keys(CONTRACT_PRINT_FIELDS) as (keyof ContractPrintValues)[]){
  if(immutablePrintFields.has(field)||!(field in source))continue;
  const before=draft.base[field]??"",value=draft.values[field]??"",current=source[field]??"";
  if(value!==before&&(current===before||current===value))changes[field]=value;
 }
 return changes;
}
