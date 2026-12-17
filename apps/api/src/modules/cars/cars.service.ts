import {normalizeVehiclePrintProfile} from "../../common/contracts/vehicle-print-profile.js";
import {VehicleCatalogService} from "../vehicle-catalog/vehicle-catalog.service.js";
import {vehicleCatalogTechnicalDefaults,VEHICLE_TECHNICAL_FIELDS} from "@gopark/contracts";
import { ConflictException, Injectable, Optional } from "@nestjs/common";
import type { VehicleDetail, VehicleListItem } from "@gopark/contracts";
import { makeCarRepository } from "../../common/application/repository.factory.js";
import type { CarRepository } from "../../common/repositories/index.js";
import type { CreateCarDto } from "./dto/create-car.dto.js";
import type { UpdateCarDto } from "./dto/update-car.dto.js";
import { AuditLogService } from "../audit/audit-log.service.js";
import type { RequestUser } from "../rbac/request-user.js";

function isUuid(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
}

@Injectable()
export class CarsService {
  private readonly repository: CarRepository = makeCarRepository();

  constructor(private readonly auditLogService: AuditLogService,@Optional() private readonly catalog?:VehicleCatalogService) {}

  async list(): Promise<VehicleListItem[]> {
    return this.repository.list();
  }

  async listByCompany(companyName: string): Promise<VehicleListItem[]> {
    return this.repository.listByCompany(companyName);
  }

  async getById(carId: string): Promise<VehicleDetail | null> {
    if (!isUuid(carId)) {
      return null;
    }

    return this.repository.getById(carId);
  }

  async create(input: CreateCarDto, currentUser?: RequestUser | null): Promise<VehicleListItem> {
    input={...input,printProfile:normalizeVehiclePrintProfile(input.printProfile)};
    const defaults=vehicleCatalogTechnicalDefaults(await this.catalog?.get(),input.make,input.model,String(input.productionYear??""));
    input={...input,printProfile:{...defaults,...Object.fromEntries(Object.entries(input.printProfile??{}).filter(([,value])=>typeof value==="string"&&value.trim())),vehicleChassisBody:input.printProfile?.vehicleChassisBody?.trim()||input.vin.trim()}};
    let car: VehicleListItem;
    try { car = await this.repository.create(input); }
    catch (error) { throwCarConflict(error); throw error; }
    await this.auditLogService.write("car.created", "car", car.id, {
      afterData: {
        actor: currentUser ? serializeAuditActor(currentUser) : null,
        car,
      },
    });
    return car;
  }

  async update(carId: string, input: UpdateCarDto, currentUser?: RequestUser | null): Promise<VehicleListItem | null> {
    if (!isUuid(carId)) {
      return null;
    }

    input={...input,printProfile:normalizeVehiclePrintProfile(input.printProfile)};
    const before = await this.repository.getById(carId);
    if(before){
      const norm=(v:string)=>v.trim().normalize("NFKC").toLowerCase();
      const identityChanged=input.make!==undefined&&norm(input.make)!==norm(before.make??"")||input.model!==undefined&&norm(input.model)!==norm(before.model??"")||input.productionYear!==undefined&&input.productionYear!==before.productionYear;
      const defaults=identityChanged?vehicleCatalogTechnicalDefaults(await this.catalog?.get(),input.make??before.make??"",input.model??before.model??"",String(input.productionYear??before.productionYear??"")):{};
      const vinChanged=input.vin!==undefined&&input.vin!==before.vin;
      if(identityChanged||vinChanged&&!input.printProfile?.vehicleChassisBody&&(!before.printProfile?.vehicleChassisBody||before.printProfile.vehicleChassisBody===before.vin))input={...input,printProfile:{...before.printProfile,...(identityChanged?Object.fromEntries(VEHICLE_TECHNICAL_FIELDS.map(key=>[key,defaults[key]??""])):{}),...input.printProfile,...(vinChanged&&!input.printProfile?.vehicleChassisBody?{vehicleChassisBody:input.vin}: {})}};
    }
    const updated = await this.repository.update(carId, input);
    if (updated) {
      await this.auditLogService.write("car.updated", "car", carId, {
        beforeData: { car: before },
        afterData: {
          actor: currentUser ? serializeAuditActor(currentUser) : null,
          changes: input as Record<string, unknown>,
          car: updated,
        },
      });
    }

    return updated;
  }
}

function serializeAuditActor(currentUser: RequestUser): Record<string, unknown> {
  return {
    id: currentUser.id,
    role: currentUser.role,
    companyName: currentUser.companyName ?? null,
    managerLevel: currentUser.managerLevel ?? null,
    customRoleKey: currentUser.customRoleKey ?? null,
  };
}

export function throwCarConflict(error: unknown): void {
  if (!error || typeof error !== "object" || !("code" in error) || error.code !== "P2002") return;
  const target = String((error as {meta?:{target?:unknown}}).meta?.target ?? "");
  throw new ConflictException(target.includes("vin") ? "Автомобиль с таким VIN уже существует. Проверьте его карточку." : "Автомобиль с таким госномером уже существует. Проверьте его карточку.");
}
