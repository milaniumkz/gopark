import {VEHICLE_TECHNICAL_FIELDS,type VehiclePrintProfile} from "./vehicle-print-profile.js";
export type VehicleCatalogSpecifications=Partial<Pick<VehiclePrintProfile,typeof VEHICLE_TECHNICAL_FIELDS[number]>>;
export interface VehicleCatalogModel { id: string; name: string; specifications?:VehicleCatalogSpecifications; yearSpecifications?:Record<string,VehicleCatalogSpecifications> }
export interface VehicleCatalogMake { id: string; name: string; models: VehicleCatalogModel[] }
export interface VehicleCatalog { makes: VehicleCatalogMake[] }
export type VehicleCatalogChange =
  | { type: "make.add"; name: string }
  | { type: "make.rename"; makeId: string; name: string }
  | { type: "make.delete"; makeId: string }
  | { type: "model.add"; makeId: string; name: string }
  | { type: "model.rename"; makeId: string; modelId: string; name: string }
  | { type: "model.delete"; makeId: string; modelId: string }
  | { type: "model.specifications.set"; makeId: string; modelId: string; year:number|null; name?:string; specifications:VehicleCatalogSpecifications }
  | { type: "model.specifications.delete"; makeId: string; modelId: string; year:number|null };

const VEHICLE_MAKE_OPTIONS = [
  "BMW",
  "BYD",
  "Chery",
  "Chevrolet",
  "Daewoo",
  "Geely",
  "Haval",
  "Honda",
  "Hyundai",
  "JAC",
  "Kia",
  "Lada",
  "Lexus",
  "Mercedes-Benz",
  "Nissan",
  "Ravon",
  "Renault",
  "Skoda",
  "Toyota",
  "Volkswagen",
];

const MODELS_BY_MAKE: Record<string, string[]> = {
  BMW: ["3 Series", "5 Series", "7 Series", "X3", "X5", "X6"],
  BYD: ["Dolphin", "E2", "F3", "Han", "Qin", "Song Plus"],
  Chery: ["Arrizo 5", "Arrizo 8", "Tiggo 4", "Tiggo 7", "Tiggo 8"],
  Chevrolet: ["Cobalt", "Lacetti", "Malibu", "Nexia", "Spark"],
  Daewoo: ["Gentra", "Lacetti", "Matiz", "Nexia"],
  Geely: ["Atlas", "Coolray", "Emgrand", "Monjaro", "Tugella"],
  Haval: ["F7", "H6", "Jolion", "M6"],
  Honda: ["Accord", "Civic", "CR-V", "Fit", "Insight"],
  Hyundai: ["Accent", "Avante", "Elantra", "i30", "Santa Fe", "Solaris", "Sonata", "Tucson"],
  JAC: ["J7", "JS4", "S3", "S5"],
  Kia: ["Cerato", "K5", "Optima", "Rio", "Sorento", "Sportage"],
  Lada: ["Granta", "Largus", "Niva", "Vesta", "XRAY"],
  Lexus: ["ES", "GS", "GX", "LX", "RX"],
  "Mercedes-Benz": ["C-Class", "E-Class", "S-Class", "Vito", "W124", "W210", "W211", "W212"],
  Nissan: ["Almera", "Juke", "Leaf", "Murano", "Note", "Qashqai", "Teana", "X-Trail"],
  Ravon: ["Gentra", "Nexia R3", "R2", "R4"],
  Renault: ["Duster", "Kaptur", "Logan", "Megane", "Sandero"],
  Skoda: ["Fabia", "Kodiaq", "Octavia", "Rapid", "Superb"],
  Toyota: ["Aqua", "Camry", "Corolla", "Highlander", "Land Cruiser", "Prius", "RAV4", "Sienna", "Yaris"],
  Volkswagen: ["Golf", "Jetta", "Passat", "Polo", "Tiguan", "Touareg"],
};

export const DEFAULT_VEHICLE_CATALOG: VehicleCatalog = {
  makes: VEHICLE_MAKE_OPTIONS.map((name, i) => ({ id: `make-${i}`, name,
    models: (MODELS_BY_MAKE[name] ?? []).map((model, j) => ({ id: `model-${i}-${j}`, name: model })),
  })),
};

export function vehicleCatalogTechnicalDefaults(catalog:VehicleCatalog|undefined,make:string,model:string,year:string):VehicleCatalogSpecifications{
 const norm=(s:string)=>s.trim().normalize("NFKC").toLocaleLowerCase("ru");
 year=year.trim();
 if(!/^\d{4}$/.test(year))return{};
 const entry=catalog?.makes.find(m=>norm(m.name)===norm(make))?.models.find(m=>norm(m.name)===norm(model));
 const profile={...entry?.specifications,...entry?.yearSpecifications?.[year]};
 return Object.fromEntries(VEHICLE_TECHNICAL_FIELDS.filter(key=>typeof profile[key]==="string"&&profile[key]!.trim()).map(key=>[key,profile[key]!]));
}
