/** One definition for fleet counters and their vehicle-list drilldowns. */
export type FleetStatusRow={status:string;assignedDriverId?:string|null};
export const IDLE_VEHICLE_STATUSES:ReadonlySet<string>=new Set(["free","office","idle","maintenance","repair","accident","impound","written_off"]);
export const LINE_VEHICLE_STATUSES:ReadonlySet<string>=new Set(["assigned","active_installment"]);
export function isOfficeReadyVehicle(vehicle:FleetStatusRow){return !vehicle.assignedDriverId&&(vehicle.status==="office"||vehicle.status==="free");}
export function matchesVehicleStatus(vehicle:FleetStatusRow,status:string):boolean{
 if(status==="all")return true;
 if(status==="office")return isOfficeReadyVehicle(vehicle);
 if(status==="idle")return IDLE_VEHICLE_STATUSES.has(vehicle.status);
 if(status==="assigned")return LINE_VEHICLE_STATUSES.has(vehicle.status);
 if(status==="maintenance")return vehicle.status==="maintenance"||vehicle.status==="repair";
 return vehicle.status===status;
}
export function countVehicleStatuses(vehicles:readonly FleetStatusRow[]){
 const count=(status:string)=>vehicles.filter(v=>matchesVehicleStatus(v,status)).length;
 return {all:vehicles.length,assigned:count("assigned"),office:count("office"),maintenance:count("maintenance"),accident:count("accident"),idle:count("idle"),impound:count("impound"),written_off:count("written_off"),customs:count("customs"),sold:count("sold")};
}
