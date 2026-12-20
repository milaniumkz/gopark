import type {ContractPrintValues,ContractPrintTemplateSet} from './contract-print.js';
export const TERMINATION_INPUT_FIELDS=['terminationNumber','terminationDate','terminationReason','terminationPaymentDebt','terminationRepairDebt','terminationFineDebt','terminationPaymentDueDate','terminationReturnDate'] as const;
export const TERMINATION_COMPUTED_FIELDS=['terminationPaymentDebtWords','terminationRepairDebtWords','terminationFineDebtWords','terminationTotalDebt','terminationTotalDebtWords'] as const;
export const TERMINATION_DEFAULT_REASON='Нарушение Покупателем условий договора, выразившееся в несвоевременном исполнении платёжных обязательств, наличии задолженности перед Продавцом, а также неисполнении обязательств по возмещению расходов, связанных с дорожно-транспортным происшествием и оплатой штрафов за нарушения правил дорожного движения.';
export function regularContractTemplates(set:ContractPrintTemplateSet):ContractPrintTemplateSet{return{...set,documents:set.documents.filter(d=>d.id!=='termination')};}
export function terminationAmount(value:string):number|null{
 const text=value.replace(/[\s\u00a0\u202f]/g,'').replace(',','.');
 if(!/^\d{1,12}(\.\d{1,2})?$/.test(text))return null;
 const cents=Math.round(Number(text)*100);return Number.isSafeInteger(cents)&&cents<100_000_000_000_000?cents:null;
}
export function withTerminationAmounts(values:ContractPrintValues,words:(n:number)=>string):ContractPrintValues{
 const result={...values};let total=0,valid=true;
 for(const key of ['terminationPaymentDebt','terminationRepairDebt','terminationFineDebt'] as const){const cents=terminationAmount(values[key]??'');result[`${key}Words`]=cents===null?'':words(cents/100);if(cents===null)valid=false;else total+=cents;}
 valid=valid&&total<100_000_000_000_000;
 result.terminationTotalDebt=valid?(total/100).toFixed(2):'';result.terminationTotalDebtWords=valid?words(total/100):'';return result;
}
