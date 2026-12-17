import {useEffect,useRef,useState,type Dispatch,type SetStateAction} from "react";
import {Link} from "react-router-dom";
import {CONTRACT_PRINT_FIELDS,VEHICLE_PRINT_PROFILE_FIELDS,VEHICLE_TECHNICAL_FIELDS,vehicleTechnicalDefaults,type VehiclePrintProfile,type VehicleListItem} from "@gopark/contracts";
import {useApiQuery} from "../hooks/useApiQuery";
import {useVehicleCatalog} from "../hooks/useVehicleCatalog";
export function VehicleTechnicalFields({make,model,year,vin,value,onChange,autoFill=true,preserveInitial=false,required=false}:{make:string;model:string;year:string;vin?:string;value:VehiclePrintProfile;onChange:Dispatch<SetStateAction<VehiclePrintProfile>>;autoFill?:boolean;preserveInitial?:boolean;required?:boolean}){
 const cars=useApiQuery<VehicleListItem[]>("cars");const catalog=useVehicleCatalog();
 const applied=useRef<{selection:string|null;signature:string}>({selection:null,signature:""});const lastVin=useRef<{seen:boolean;value:string}>({seen:false,value:""});const[notice,setNotice]=useState("");
 const catalogDefaults=catalog.getTechnicalDefaults(make,model,year);const signature=JSON.stringify(catalogDefaults);
 useEffect(()=>{
  const patch:VehiclePrintProfile={};
  if(vin!==undefined){
   const nextVin=vin.trim(),previous=lastVin.current;lastVin.current={seen:true,value:nextVin};
   if(nextVin&&(!preserveInitial||previous.seen&&previous.value!==nextVin||!value.vehicleChassisBody?.trim()))patch.vehicleChassisBody=nextVin;
   else if(!nextVin&&previous.seen&&previous.value!==nextVin&&value.vehicleChassisBody===previous.value)patch.vehicleChassisBody="";
  }
  if(autoFill&&!cars.loading&&!catalog.loading){
   const valid=make.trim()&&model.trim()&&/^\d{4}$/.test(year);
   const selection=JSON.stringify([make.trim().toLowerCase(),model.trim().toLowerCase(),year]);const before=applied.current;
   const defaults={...vehicleTechnicalDefaults(cars.data??[],make,model,year),...catalogDefaults};const defaultsSignature=JSON.stringify(defaults);
   if((valid||before.selection!==null)&&(before.selection!==selection||before.signature!==defaultsSignature)){
    applied.current={selection,signature:defaultsSignature};
    const first=before.selection===null;
    if(!(preserveInitial&&!first&&before.selection===selection))for(const key of VEHICLE_TECHNICAL_FIELDS){
     if(first&&preserveInitial&&value[key]?.trim())continue;
     patch[key]=defaults[key]??"";
    }
    setNotice(Object.keys(catalogDefaults).length?"Характеристики подставляются из справочника по марке, модели и году. VIN и СТС относятся только к этому автомобилю.":Object.keys(defaults).length?"Использованы характеристики сохранённого автомобиля той же модели и года. Общие значения можно закрепить в справочнике.":valid?"Для этой модели и года характеристики ещё не заданы. Заполните их в справочнике один раз.":"");
   }
  }
  if(Object.entries(patch).some(([key,next])=>value[key as keyof VehiclePrintProfile]!==next))onChange(current=>({...current,...patch}));
 },[make,model,year,vin,cars.data,cars.loading,catalog.loading,signature,autoFill,preserveInitial,value,onChange]);
 return <>{notice?<p className="panel-note form-grid__full">{notice} <Link to="/directories/vehicles" target="_blank" rel="noreferrer">Открыть справочник</Link></p>:null}{VEHICLE_PRINT_PROFILE_FIELDS.map(key=>{
  const technical=VEHICLE_TECHNICAL_FIELDS.includes(key as any);const readOnly=technical?autoFill&&!!catalogDefaults[key as keyof typeof catalogDefaults]&&(!preserveInitial||value[key]===catalogDefaults[key as keyof typeof catalogDefaults]):key==="vehicleChassisBody"&&!!vin?.trim()&&(!preserveInitial||value[key]===vin.trim());
  return <label className="field-group" key={key}><span>{CONTRACT_PRINT_FIELDS[key]}{required&&technical?" *":""}</span><input required={required&&technical} readOnly={readOnly} title={readOnly?key==="vehicleChassisBody"?"Заполняется из VIN":"Изменяется в справочнике модели и года":undefined} type={key.endsWith("Date")?"date":"text"} maxLength={1000} value={value[key]??""} onChange={e=>{const next=e.target.value;onChange(current=>({...current,[key]:next}));}} placeholder={CONTRACT_PRINT_FIELDS[key]}/></label>;
 })}</>;
}
