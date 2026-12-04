import { useEffect, useRef, useState } from "react";
import { CONTRACT_PRINT_FIELDS, type ContractPrintPreparation, type ContractPrintValues } from "@gopark/contracts";
import { fetchJson, fetchPdf } from "../lib/api";
import { validateFormFields, updateFormValidation } from "../lib/form-validation";
import "./directories.css";
export function savePdfBlob(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60_000);}
const immutable=new Set(["contractNumber","contractDate","representativeName","vehicleMakeModel","vehiclePlate","reimbursement"]);
const groups:[string,(keyof ContractPrintValues)[]][]=[
  ["Договор",["contractNumber","contractDate","signedDate","supplementNumber","vehicleMakeModel","vehiclePlate","reimbursement"]],
  ["Представитель GoPark — создатель договора",["representativeName","representativeDocument","representativeIssuer","authorityNumber","authorityDate"]],
  ["Водитель",["driverName","driverInn","driverPassport","driverIssuer","driverPhone","relativeContact"]],
  ["Реквизиты компании",["sellerName","sellerInn","sellerRegistration","sellerOkpo","sellerAddress"]],
];
export function ContractPrintDialog({contractId,onClose,canPrepare=true}:{contractId:string;onClose:()=>void;canPrepare?:boolean}){
  const[prepared,setPrepared]=useState<ContractPrintPreparation|null>(null),[values,setValues]=useState<ContractPrintValues|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(true),[url,setUrl]=useState(""),[blob,setBlob]=useState<Blob|null>(null),[editing,setEditing]=useState(false),[previewReady,setPreviewReady]=useState(false);
  const formRef=useRef<HTMLDivElement>(null),dialogRef=useRef<HTMLDivElement>(null),frameRef=useRef<HTMLIFrameElement>(null),saving=useRef(false);
  const ready=(v:ContractPrintValues)=>Object.values(v).every(x=>typeof x==="string"&&!!x.trim());
  useEffect(()=>{
    let cancelled=false;
    setBusy(true);setError("");
    void(async()=>{try{
      const data=await fetchJson<ContractPrintPreparation>(`contracts/${contractId}/print-data`);if(cancelled)return;
      setPrepared(data);setValues(data.values);
      if(data.saved || ready(data.values)&&canPrepare){
        const result=await fetchPdf(data.saved?`contracts/${contractId}/documents.pdf`:`contracts/${contractId}/print`,data.saved?undefined:data.values);
        if(!cancelled){setBlob(result);setEditing(false);}
      }else setEditing(true);
    }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Не удалось загрузить документы");}finally{if(!cancelled)setBusy(false);}})();
    return()=>{cancelled=true;};
  },[contractId,canPrepare]);
  useEffect(()=>{if(!blob)return;setPreviewReady(false);const objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);return()=>URL.revokeObjectURL(objectUrl);},[blob]);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;const oldOverflow=document.body.style.overflow;document.body.style.overflow="hidden";dialogRef.current?.focus();
    const handler=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();onClose();}if(e.key==="Tab"){const els=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href],iframe')??[]).filter(el=>el.offsetParent!==null);const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
    document.addEventListener("keydown",handler);return()=>{document.body.style.overflow=oldOverflow;document.removeEventListener("keydown",handler);previous?.focus();};
  },[onClose]);
  async function submit(){
    if(!values||saving.current||!canPrepare)return;
    if(!validateFormFields(formRef.current)){setError("Заполните выделенные поля. Эти данные попадут в документы.");return;}
    saving.current=true;setBusy(true);setError("");try{const result=await fetchPdf(`contracts/${contractId}/print`,values);setBlob(result);setEditing(false);}catch(e){setError(e instanceof Error?e.message:"Не удалось подготовить PDF");}finally{saving.current=false;setBusy(false);}
  }
  function print(){try{const win=frameRef.current?.contentWindow;if(!win)throw Error();win.focus();win.print();}catch{setError("Откройте PDF отдельной вкладкой и нажмите значок принтера в просмотрщике.");}}
  return <div className="print-dialog-overlay"><div ref={dialogRef} className="print-dialog" role="dialog" aria-modal="true" aria-labelledby="contract-print-title" tabIndex={-1}><header><div><h2 id="contract-print-title">{editing?"Реквизиты для печати":"Предпросмотр документов"}</h2><p>Договор № {values?.contractNumber??"…"} · 3 документа</p></div><button type="button" onClick={onClose}>Закрыть</button></header><div className="print-dialog-body">
    {error?<p className="directory-error" role="alert">{error}</p>:null}
    {busy?<p role="status">Подготовка документов…</p>:null}
    {editing&&values?<div ref={formRef} onInputCapture={e=>updateFormValidation(e.target)} onChangeCapture={e=>updateFormValidation(e.target)}>
      <p className="print-note">{prepared?.canSaveProfile?"IDN, МКК и доверенность сохранятся в вашем аккаунте и подставятся в следующих договорах.":"Представитель определяется по создателю договора. Реквизиты другого сотрудника не записываются в ваш аккаунт."}</p>
      {!values.representativeName?<p className="directory-error">В истории договора не найден его создатель. Подставлять текущего сотрудника вместо него нельзя; обратитесь к владельцу CRM.</p>:null}
      {groups.map(([title,keys])=><fieldset key={title}><legend>{title}</legend><div className="print-fields-grid">{keys.map(key=><label key={key}><span>{CONTRACT_PRINT_FIELDS[key]}{!immutable.has(key)?" *":""}</span><input required={!immutable.has(key)} readOnly={immutable.has(key)||!canPrepare} maxLength={1000} type={key.endsWith("Date")?"date":"text"} value={values[key]} onChange={e=>setValues({...values,[key]:e.target.value})}/></label>)}</div></fieldset>)}
    </div>:null}
    {!editing&&url?<iframe ref={frameRef} src={`${url}#toolbar=0&navpanes=0`} title="Предпросмотр PDF договора" className="contract-pdf-preview" onLoad={()=>setPreviewReady(true)}/>:null}
  </div><footer><span>{editing?"Проверьте данные перед подготовкой документов.":"Печать откроется в стандартном окне браузера."}</span><div className="directory-actions">
    {!editing&&canPrepare?<button disabled={busy} onClick={()=>setEditing(true)}>Реквизиты</button>:null}
    {!editing&&blob?<button onClick={()=>savePdfBlob(blob,`gopark-contract-${values?.contractNumber??contractId}.pdf`)}>Скачать PDF</button>:null}
    {!editing&&url?<button disabled={busy||!previewReady} onClick={print}>Отправить на печать</button>:null}
    {editing&&canPrepare?<button disabled={busy||!values?.representativeName} onClick={()=>void submit()}>Сохранить и предпросмотр</button>:null}
  </div></footer></div></div>;
}
