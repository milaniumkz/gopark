import { DEFAULT_VEHICLE_CATALOG, type VehicleCatalog } from "@gopark/contracts";
import { useApiQuery } from "./useApiQuery";
export function useVehicleCatalog() {
  const api = useApiQuery<VehicleCatalog>("vehicle-catalog");
  const makes = api.data?.makes ?? DEFAULT_VEHICLE_CATALOG.makes;
  return {
    makeOptions: makes.map(make => make.name).sort((a, b) => a.localeCompare(b, "ru")),
    getModelOptions: (name: string) => (makes.find(make => make.name.toLocaleLowerCase("ru") === name.trim().toLocaleLowerCase("ru"))?.models ?? []).map(model => model.name).sort((a, b) => a.localeCompare(b, "ru")),
  };
}
