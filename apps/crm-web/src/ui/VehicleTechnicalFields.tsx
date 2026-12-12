import {useEffect,useRef,useState} from "react";
import {CONTRACT_PRINT_FIELDS,VEHICLE_PRINT_PROFILE_FIELDS,VEHICLE_TECHNICAL_FIELDS,vehicleTechnicalDefaults,type VehiclePrintProfile,type VehicleListItem} from "@gopark/contracts";
import {useApiQuery} from "../hooks/useApiQuery";
export function VehicleTechnicalFields({make,model,year,value,onChange,autoFill=true,preserveInitial=false,required=false}:{make:string;model:string;year:string;value:VehiclePrintProfile;onChange:(value:VehiclePrintProfile)=>void;autoFill?:boolean;preserveInitial?:boolean;required?:boolean}){
 const cars=useApiQuery<VehicleListItem[]>("cars");const applied=useRef("");const[notice,setNotice]=useState("");
 useEffect(()=>{
  if(!autoFill||cars.loading)return;
  const key=JSON.stringify([make.trim().toLowerCase(),model.trim().toLowerCase(),year]);if(key===applied.current)return;
  const previous=applied.current;applied.current=key;
  if(!previous&&preserveInitial)return;
  const defaults=vehicleTechnicalDefaults(cars.data??[],make,model,year);
  if(Object.keys(defaults).length){onChange({...value,...Object.fromEntries(VEHICLE_TECHNICAL_FIELDS.map(k=>[k,defaults[k]??""]))});setNotice("Характеристики подставлены из сохранённого автомобиля этой марки, модели и года. Проверьте комплектацию по документам.");}
  else {if(previous)onChange({...value,...Object.fromEntries(VEHICLE_TECHNICAL_FIELDS.map(k=>[k,""]))});setNotice(make.trim()&&model.trim()&&/^\d{4}$/.test(year)?"Для этой модели и года сохранённых характеристик пока нет. Заполните их один раз по документам автомобиля.":"");}
 },[make,model,year,cars.data,cars.loading,autoFill,preserveInitial,value,onChange]);
 return <>{notice?<p className="panel-note form-grid__full">{notice}</p>:null}{VEHICLE_PRINT_PROFILE_FIELDS.map(key=><label className="field-group" key={key}><span>{CONTRACT_PRINT_FIELDS[key]}{required&&VEHICLE_TECHNICAL_FIELDS.includes(key as any)?" *":""}</span><input required={required&&VEHICLE_TECHNICAL_FIELDS.includes(key as any)} type={key.endsWith("Date")?"date":"text"} maxLength={1000} value={value[key]??""} onChange={e=>onChange({...value,[key]:e.target.value})} placeholder={CONTRACT_PRINT_FIELDS[key]}/></label>)}</>;
}
