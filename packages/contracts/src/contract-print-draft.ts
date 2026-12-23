import type {ContractPrintValues} from "./contract-print.js";
/** Unsaved form data. Preparing print requisites never reserves a contract number. */
export interface ContractPrintDraftInput {
  driver: {firstName?:string;lastName?:string;middleName?:string;phone:string;passportNumber?:string;licenseNumber?:string;nearestRelativePhone?:string;companyName?:string;printProfile?:Record<string,string|undefined>};
  car: {vin:string;plateNumber:string;make:string;model:string;productionYear?:number;color?:string;companyName?:string;printProfile?:Record<string,string|undefined>};
  contract: {conclusionCity:string;principalAmount:number;installmentAmount:number;startDate:string;endDate:string;monthlyInsuranceAmount?:number;monthlyGpsAmount?:number;insuranceBillingMode?:string;gpsBillingMode?:string;driverPrintProfile?:Record<string,string|undefined>};
}
export const UNSAVED_CONTRACT_NUMBER = "Будет присвоен при сохранении";

/** Preview and validation are read-only; the final intake saves the contract separately. */
export interface ContractDraftPrintRequest {
  draft:ContractPrintDraftInput;
  values:ContractPrintValues;
  templateRevision?:string;
}
