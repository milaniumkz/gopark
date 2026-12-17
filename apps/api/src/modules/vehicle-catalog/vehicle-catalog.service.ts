import {normalizeVehiclePrintProfile} from "../../common/contracts/vehicle-print-profile.js";
import { BadRequestException, Injectable, NotFoundException, OnModuleDestroy } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { DEFAULT_VEHICLE_CATALOG, VEHICLE_TECHNICAL_FIELDS, type VehicleCatalog, type VehicleCatalogChange } from "@gopark/contracts";
import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";

const normalized = (name: string) => name.trim().replace(/\s+/g, " ").normalize("NFKC").toLocaleLowerCase("ru");
function label(name: unknown): string {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) throw new BadRequestException("Укажите название от 1 до 100 символов");
  return name.trim().replace(/\s+/g, " ");
}
export function changeVehicleCatalog(current: VehicleCatalog, change: VehicleCatalogChange): VehicleCatalog {
  if (!change || typeof change !== "object") throw new BadRequestException("Укажите действие справочника");
  const data: VehicleCatalog = structuredClone(current);
  if (change.type === "make.add") {
    const name = label(change.name);
    if (data.makes.some(make => normalized(make.name) === normalized(name))) throw new BadRequestException("Такая марка уже существует");
    data.makes.push({ id: randomUUID(), name, models: [] });
    return data;
  }
  if (!("makeId" in change)) throw new BadRequestException("Неизвестное действие справочника");
  const make = data.makes.find(item => item.id === change.makeId);
  if (!make) throw new NotFoundException("Марка не найдена");
  switch (change.type) {
    case "make.rename": {
      const name = label(change.name);
      if (data.makes.some(item => item.id !== make.id && normalized(item.name) === normalized(name))) throw new BadRequestException("Такая марка уже существует");
      make.name = name; break;
    }
    case "make.delete": data.makes = data.makes.filter(item => item.id !== make.id); break;
    case "model.add": {
      const name = label(change.name);
      if (make.models.some(model => normalized(model.name) === normalized(name))) throw new BadRequestException("Такая модель уже есть у этой марки");
      make.models.push({ id: randomUUID(), name }); break;
    }
    case "model.rename": {
      const model = make.models.find(item => item.id === change.modelId);
      if (!model) throw new NotFoundException("Модель не найдена");
      const name = label(change.name);
      if (make.models.some(item => item.id !== model.id && normalized(item.name) === normalized(name))) throw new BadRequestException("Такая модель уже есть у этой марки");
      model.name = name; break;
    }
    case "model.specifications.set":
    case "model.specifications.delete": {
      const model=make.models.find(item=>item.id===change.modelId);
      if(!model)throw new NotFoundException("Модель не найдена");
      if(change.year!==null&&(!Number.isInteger(change.year)||change.year<1886||change.year>2100))throw new BadRequestException("Укажите корректный год выпуска");
      if(change.type==="model.specifications.delete"){
        if(change.year===null)delete model.specifications;
        else {model.yearSpecifications={...model.yearSpecifications};delete model.yearSpecifications[String(change.year)];}
      }else{
        if(change.name!==undefined){const name=label(change.name);if(make.models.some(item=>item.id!==model.id&&normalized(item.name)===normalized(name)))throw new BadRequestException("Такая модель уже есть у этой марки");model.name=name;}
        const input=change.specifications;
        if(!input||typeof input!=="object"||Array.isArray(input)||Object.keys(input).some(key=>!(VEHICLE_TECHNICAL_FIELDS as readonly string[]).includes(key)))throw new BadRequestException("В справочнике допустимы только общие технические характеристики, без VIN и СТС");
        if(VEHICLE_TECHNICAL_FIELDS.some(key=>typeof input[key]!=="string"||!input[key]!.trim()||input[key]!.trim().length>1000))throw new BadRequestException("Заполните все пять характеристик модели (до 1000 символов каждая)");
        const profile=normalizeVehiclePrintProfile(input)!;
        if(change.year===null)model.specifications=profile;
        else model.yearSpecifications={...model.yearSpecifications,[String(change.year)]:profile};
      }
      break;
    }
    case "model.delete": {
      if (!make.models.some(item => item.id === change.modelId)) throw new NotFoundException("Модель не найдена");
      make.models = make.models.filter(item => item.id !== change.modelId); break;
    }
    default: throw new BadRequestException("Неизвестное действие справочника");
  }
  return data;
}

/** Existing vehicle descriptions remain intact when dictionary entries are renamed or removed. */
@Injectable()
export class VehicleCatalogService implements OnModuleDestroy {
  private readonly prisma = new PrismaService();
  private memory = DEFAULT_VEHICLE_CATALOG;
  onModuleDestroy() { return this.prisma.onModuleDestroy(); }

  private async initial(client: any): Promise<VehicleCatalog> {
    const data = structuredClone(DEFAULT_VEHICLE_CATALOG);
    const cars = await client.car.findMany({ select: { make: true, model: true }, distinct: ["make", "model"] });
    const id = (value: string) => createHash("sha256").update(value).digest("hex").slice(0, 24);
    for (const car of cars) {
      if (!car.make?.trim()) continue;
      let make = data.makes.find(item => normalized(item.name) === normalized(car.make));
      if (!make) { make = { id: `legacy-make-${id(normalized(car.make))}`, name: car.make.trim(), models: [] }; data.makes.push(make); }
      if (car.model?.trim() && !make.models.some(item => normalized(item.name) === normalized(car.model))) make.models.push({ id: `legacy-model-${id(`${make.id}:${normalized(car.model)}`)}`, name: car.model.trim() });
    }
    return data;
  }

  async get(): Promise<VehicleCatalog> {
    const client = this.prisma.client;
    if (!client) return structuredClone(this.memory);
    const row = await client.vehicleCatalog.findUnique({ where: { id: "default" } });
    return row ? row.data as VehicleCatalog : this.initial(client);
  }

  async change(change: VehicleCatalogChange): Promise<VehicleCatalog> {
    const client = this.prisma.client;
    if (!client) { this.memory = changeVehicleCatalog(this.memory, change); return structuredClone(this.memory); }
    return client.$transaction(async (tx: any) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(2036548159)`;
      const row = await tx.vehicleCatalog.findUnique({ where: { id: "default" } });
      const data = changeVehicleCatalog(row ? row.data as VehicleCatalog : await this.initial(tx), change);
      await tx.vehicleCatalog.upsert({ where: { id: "default" }, create: { id: "default", data }, update: { data } });
      return data;
    });
  }
}
