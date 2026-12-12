import type {ContractPrintValues} from "./contract-print.js";
export const VEHICLE_TECHNICAL_FIELDS=["vehicleCategory","vehiclePower","vehicleUnladenMass","vehicleCountry","vehicleEngineType"] as const;
export const VEHICLE_PRINT_PROFILE_FIELDS=[...VEHICLE_TECHNICAL_FIELDS,"vehicleChassisBody","vehicleRegistrationDocument","vehicleRegistrationDate"] as const;
export type VehiclePrintProfile=Partial<Pick<ContractPrintValues,typeof VEHICLE_PRINT_PROFILE_FIELDS[number]>>;
export function vehicleTechnicalDefaults(cars:{make?:string;model?:string;productionYear?:number|null;printProfile?:VehiclePrintProfile}[],make:string,model:string,year:string):VehiclePrintProfile{
 const norm=(s:string)=>s.trim().normalize("NFKC").toLocaleLowerCase("ru");
 if(!make.trim()||!model.trim()||!/^\d{4}$/.test(year))return{};
 const matches=cars.filter(c=>norm(c.make??"")===norm(make)&&norm(c.model??"")===norm(model)&&String(c.productionYear??"")===year);
 const profile=[...matches].reverse().find(c=>VEHICLE_TECHNICAL_FIELDS.some(k=>!!c.printProfile?.[k]?.trim()))?.printProfile;
 return Object.fromEntries(VEHICLE_TECHNICAL_FIELDS.filter(k=>profile?.[k]?.trim()).map(k=>[k,profile![k]]));
}
