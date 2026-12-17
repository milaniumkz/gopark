import {useEffect,useRef,useState} from "react";
import {CONTRACT_PRINT_FIELDS,VEHICLE_TECHNICAL_FIELDS,type VehicleCatalogModel,type VehicleCatalogChange,type VehicleCatalogSpecifications} from "@gopark/contracts";
import {validateFormFields,updateFormValidation,formValidationSummary} from "../lib/form-validation";
export function VehicleModelSpecifications({makeId,makeName,model,busy,onChange,onClose}:{makeId:string;makeName:string;model:VehicleCatalogModel;busy:boolean;onChange:(input:VehicleCatalogChange)=>Promise<void>;onClose:()=>void}){
 const [name,setName]=useState(model.name);
 const [scope,setScope]=useState("all"),[year,setYear]=useState(String(new Date().getFullYear())),[value,setValue]=useState<VehicleCatalogSpecifications>({}),[error,setError]=useState("");const form=useRef<HTMLFormElement>(null);
 const hasValues=VEHICLE_TECHNICAL_FIELDS.some(key=>!!value[key]?.trim());
 useEffect(()=>setName(model.name),[model.id,model.name]);
 useEffect(()=>{setScope("all");setYear(String(new Date().getFullYear()));},[model.id]);
 const saved=scope==="all"?model.specifications:model.yearSpecifications?.[year];
 useEffect(()=>{setValue(scope==="all"?model.specifications??{}:{...model.specifications,...model.yearSpecifications?.[year]});setError("");},[model.id,scope,year,model.specifications,model.yearSpecifications]);
 return <form ref={form} className="quick-form catalog-specifications" noValidate onChange={e=>updateFormValidation(e.target)} onSubmit={e=>{e.preventDefault();if(!validateFormFields(form.current)){setError(formValidationSummary(form.current));return;}setError("");void onChange(hasValues?{type:"model.specifications.set",makeId,modelId:model.id,name,year:scope==="all"?null:Number(year),specifications:value}:{type:"model.rename",makeId,modelId:model.id,name});}}>
  <h3>Модель и характеристики · {makeName}</h3><label className="field-group"><span>Название модели *</span><input required maxLength={100} value={name} onChange={e=>setName(e.target.value)}/></label><p>Общие значения используются для всех годов. Если комплектация отличается, сохраните отдельные характеристики нужного года.</p>
  <div className="form-grid"><label className="field-group"><span>Область действия</span><select aria-label="Область действия" value={scope} onChange={e=>setScope(e.target.value)}><option value="all">Все годы выпуска</option><option value="year">Конкретный год</option></select></label>{scope==="year"?<label className="field-group"><span>Год выпуска *</span><input required type="number" min={1886} max={2100} value={year} onChange={e=>setYear(e.target.value)}/></label>:null}
  {VEHICLE_TECHNICAL_FIELDS.map(key=><label className="field-group" key={key}><span>{CONTRACT_PRINT_FIELDS[key]}{hasValues?" *":""}</span><input required={hasValues} maxLength={1000} value={value[key]??""} onChange={e=>setValue(old=>({...old,[key]:e.target.value}))}/></label>)}</div>
  {error?<p role="alert" className="directory-error">{error}</p>:null}<div className="toolbar"><button disabled={busy} type="submit">Сохранить модель и характеристики</button><button disabled={busy} type="button" onClick={onClose}>Отмена</button>{saved?<button disabled={busy} type="button" onClick={()=>{if(window.confirm("Удалить эти характеристики? Сохранённые автомобили и договоры не изменятся."))void onChange({type:"model.specifications.delete",makeId,modelId:model.id,year:scope==="all"?null:Number(year)});}}>Удалить характеристики</button>:null}</div>
  {Object.keys(model.yearSpecifications??{}).length?<div className="toolbar"><span>Настроены годы:</span>{Object.keys(model.yearSpecifications??{}).sort().map(y=><button key={y} type="button" onClick={()=>{setScope("year");setYear(y);}}>{y}</button>)}</div>:null}
 </form>;
}
