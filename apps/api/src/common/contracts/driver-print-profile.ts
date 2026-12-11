import { BadRequestException } from "@nestjs/common";
import { DRIVER_PRINT_PROFILE_FIELDS, type DriverPrintProfile } from "@gopark/contracts";
export function normalizeDriverPrintProfile(input:unknown):DriverPrintProfile|undefined{
 if(input===undefined)return undefined;if(!input||typeof input!=="object"||Array.isArray(input))throw new BadRequestException("Некорректные данные документов водителя");
 const out:DriverPrintProfile={};for(const key of DRIVER_PRINT_PROFILE_FIELDS){const v=(input as Record<string,unknown>)[key];if(v===undefined)continue;if(typeof v!=="string"||v.length>1000)throw new BadRequestException("Некорректные реквизиты водителя");if(v&&key.endsWith("Date")&&(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString().slice(0,10)!==v))throw new BadRequestException("Некорректная дата в документах водителя");out[key]=v.trim();}return out;
}

export function assertDriverLicenseProfile(profile: DriverPrintProfile | undefined): void {
 if (!profile?.driverLicenseNumber?.trim()) throw new BadRequestException("Укажите номер водительского удостоверения");
 const date=profile.driverLicenseIssuedDate??"";
 if (!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date) throw new BadRequestException("Укажите дату выдачи водительского удостоверения");
 const today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bishkek",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
 if (date>today) throw new BadRequestException("Дата выдачи водительского удостоверения не может быть в будущем");
}
