import {useEffect} from "react";
import { DEFAULT_VEHICLE_CATALOG, vehicleCatalogTechnicalDefaults, type VehicleCatalog } from "@gopark/contracts";
import { useApiQuery } from "./useApiQuery";
export function useVehicleCatalog() {
  const api = useApiQuery<VehicleCatalog>("vehicle-catalog");
  useEffect(()=>{const refresh=()=>{if(document.visibilityState!=="hidden")void api.refetch({silent:true}).catch(()=>undefined);};window.addEventListener("focus",refresh);document.addEventListener("visibilitychange",refresh);return()=>{window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};},[api.refetch]);
  const catalog=api.data??DEFAULT_VEHICLE_CATALOG;
  const makes=catalog.makes;
  return {
    loading:api.loading,error:api.error,
    makeOptions: makes.map(make => make.name).sort((a, b) => a.localeCompare(b, "ru")),
    getModelOptions: (name: string) => (makes.find(make => make.name.toLocaleLowerCase("ru") === name.trim().toLocaleLowerCase("ru"))?.models ?? []).map(model => model.name).sort((a, b) => a.localeCompare(b, "ru")),
    getTechnicalDefaults:(make:string,model:string,year:string)=>vehicleCatalogTechnicalDefaults(catalog,make,model,year),
  };
}
