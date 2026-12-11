import { isOptionalContractPrintField, type DriverPrintProfile } from "@gopark/contracts";
import { formatLicenseExperience } from "../lib/driver-license";
import { getLocalDateOnly } from "../lib/utils";
export function DriverPrintFields({value,onChange,required=false,includePassport=false,includeRelative=false}:{value:DriverPrintProfile;onChange:(value:DriverPrintProfile)=>void;required?:boolean;includePassport?:boolean;includeRelative?:boolean}){
 const field=(key:keyof DriverPrintProfile,label:string,type="text")=>{
  const needed=key.startsWith("driverLicense") || (required && !isOptionalContractPrintField(key));
  return <label className="field-group" key={key}><span>{label}{needed?" *":""}</span><input required={needed} maxLength={1000} max={key==="driverLicenseIssuedDate"?getLocalDateOnly():undefined} type={type} value={value[key]??""} onChange={e=>onChange({...value,[key]:e.target.value})} placeholder={label}/>{key==="driverLicenseIssuedDate"?<small>Стаж по дате выдачи: {formatLicenseExperience(value[key]??"")}</small>:null}</label>;
 };
 return <>{field("driverLicenseNumber","Номер водительского удостоверения")}{field("driverLicenseIssuedDate","Дата выдачи водительского удостоверения","date")}{includeRelative?field("relativeContact","Контакт родственника"):null}{includePassport?field("driverPassport","Паспорт / ID: серия и номер"):null}{field("driverInn","ПИН / ИНН водителя")}{field("driverIssuer","Орган выдачи паспорта / ID (МКК)")}{field("driverBirthDate","Дата рождения","date")}{field("driverPassportIssuedDate","Дата выдачи паспорта / ID","date")}{field("driverRegisteredAddress","Адрес регистрации (необязательно)")}{field("driverActualAddress","Адрес проживания (необязательно)")}</>;
}
