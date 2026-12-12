import {BadRequestException} from "@nestjs/common";
import {VEHICLE_PRINT_PROFILE_FIELDS,type VehiclePrintProfile} from "@gopark/contracts";
export function normalizeVehiclePrintProfile(input:unknown):VehiclePrintProfile|undefined{
 if(input===undefined)return undefined;
 if(!input||typeof input!=="object"||Array.isArray(input))throw new BadRequestException("Некорректные данные автомобиля для печати");
 const out:VehiclePrintProfile={};
 for(const key of VEHICLE_PRINT_PROFILE_FIELDS){const v=(input as Record<string,unknown>)[key];if(v===undefined)continue;
  if(typeof v!=="string"||v.length>1000||/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v))throw new BadRequestException(`Некорректное поле автомобиля: ${key}`);
  if(v&&key.endsWith("Date")&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))throw new BadRequestException("Укажите корректную дату выдачи СТС");
  out[key]=v.trim();
 }
 return out;
}
