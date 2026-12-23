import {UNSAVED_CONTRACT_NUMBER,type ContractPrintValues,type ContractPrintPreparation} from "@gopark/contracts";
import {fetchJson,fetchPdf} from "./api";
import {contractPrintDraftKey,saveContractPrintDraft,clearContractPrintDraft} from "./contract-print-draft";
/** The contract is already explicitly saved. A PDF failure must never retry its creation. */
export async function saveContractDraftPrint(id:string,number:string,values:ContractPrintValues,role:string,userId:string){
  const input={...values,contractNumber:number,supplementNumber:values.supplementNumber===UNSAVED_CONTRACT_NUMBER?number:values.supplementNumber};
  const key=contractPrintDraftKey(role,userId,id);
  const prepared=await fetchJson<ContractPrintPreparation>(`contracts/${id}/print-data`).catch(()=>null);
  if(prepared)saveContractPrintDraft(key,prepared.values,input);
  try{await fetchPdf(`contracts/${id}/print`,input);clearContractPrintDraft(key);return null;}
  catch(error){return `Договор № ${number} сохранён. Не удалось подготовить PDF: ${error instanceof Error?error.message:"повторите подготовку в карточке договора"}`;}
}
