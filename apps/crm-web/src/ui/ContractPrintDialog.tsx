import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { CONTRACT_PRINT_FIELDS, isOptionalContractPrintField, REPRESENTATIVE_PROFILE_FIELDS, type OwnPrintProfile, type ContractPrintPreparation, type ContractPrintField, type ContractPrintValues } from "@gopark/contracts";
import { fetchJson, fetchPdf, postJson } from "../lib/api";
import { validateFormFields, updateFormValidation, formValidationSummary, highlightFormError } from "../lib/form-validation";
import { useAuth } from "./AuthContext";
import { formatLicenseExperience } from "../lib/driver-license";
import { getLocalDateOnly } from "../lib/utils";
import "./directories.css";
import { contractPrintDraftKey, saveContractPrintDraft, clearContractPrintDraft, contractPrintDraftChanges, immutablePrintFields } from "../lib/contract-print-draft";
const optional=isOptionalContractPrintField;
export function savePdfBlob(blob:Blob,name:string){const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60_000);}
const immutable=immutablePrintFields;
const groups:[string,(keyof ContractPrintValues)[]][]=[
  ["Договор",["contractNumber","contractDate","signedDate","supplementNumber","vehicleMakeModel","vehiclePlate","reimbursement","vehicleVin","principalAmount","principalAmountWords","dailyPayment","dailyPaymentWords","contractTerm"]],
  ["Представитель GoPark — создатель договора",["representativeName","representativeDocument","representativeIssuer","authorityNumber","authorityDate"]],
  ["Водитель",["driverLicenseNumber","driverLicenseIssuedDate","driverName","driverInn","driverPassport","driverIssuer","driverPhone","relativeContact","driverBirthDate","driverPassportIssuedDate","driverRegisteredAddress","driverActualAddress"]],
  ["Данные автомобиля",["vehicleVin","vehicleYear","vehicleCategory","vehicleCountry","vehicleChassisBody","vehicleColor","vehiclePower","vehicleEngineType","vehicleUnladenMass","vehicleRegistrationDocument","vehicleRegistrationDate"]],
  ["Реквизиты компании",["sellerName","sellerInn","sellerRegistration","sellerOkpo","sellerAddress"]],
];
export function ContractPrintDialog({contractId,onClose,onBackToContract,canPrepare=true,documentId}:{documentId?:string;contractId:string;onClose:()=>void;onBackToContract?:(values?:ContractPrintValues)=>void;canPrepare?:boolean}){
  const {session}=useAuth();
  const documentUrl=`contracts/${contractId}/documents.pdf${documentId?`?document=${encodeURIComponent(documentId)}`:""}`;
  async function renderDocument(saved:boolean,input:ContractPrintValues){
    if(saved)return fetchPdf(documentUrl);
    const packet=await fetchPdf(`contracts/${contractId}/print`,input);
    return documentId?fetchPdf(documentUrl):packet;
  }
  const navigate=useNavigate();
  const draftKey=contractPrintDraftKey(session.requestUserRole,session.requestUserId,contractId);
  function changeValues(next:ContractPrintValues){setValues(next);if(prepared)saveContractPrintDraft(draftKey,prepared.values,next);}
  function backToContract(){if(onBackToContract){onBackToContract(values??undefined);return;}onClose();navigate(`/contracts/${contractId}?edit=1`);}
  const[prepared,setPrepared]=useState<ContractPrintPreparation|null>(null),[values,setValues]=useState<ContractPrintValues|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(true),[url,setUrl]=useState(""),[blob,setBlob]=useState<Blob|null>(null),[editing,setEditing]=useState(false),[previewReady,setPreviewReady]=useState(false);
  const formRef=useRef<HTMLDivElement>(null),dialogRef=useRef<HTMLDivElement>(null),frameRef=useRef<HTMLIFrameElement>(null),saving=useRef(false);
  const needed=(data:ContractPrintPreparation,key:string)=>(data.requiredFields??Object.keys(CONTRACT_PRINT_FIELDS).filter(k=>!optional(k))).includes(key as ContractPrintField);
  const ready=(data:ContractPrintPreparation)=>Object.keys(CONTRACT_PRINT_FIELDS).every(key=>!needed(data,key)||!!data.values[key as ContractPrintField]?.trim());
  useEffect(()=>{
    let cancelled=false;
    setBusy(true);setError("");setPrepared(null);setValues(null);setBlob(null);setUrl("");setEditing(false);setPreviewReady(false);
    void(async()=>{try{
      const data=await fetchJson<ContractPrintPreparation>(`contracts/${contractId}/print-data`);if(cancelled)return;
      const changes=canPrepare?contractPrintDraftChanges(draftKey,data.values):{};
      const canRestore=Object.keys(changes).length>0;
      setPrepared(data);setValues({...data.values,...changes});
      if(canRestore){setEditing(true);return;}
      if(data.saved || ready(data)&&canPrepare){
        const result=await renderDocument(data.saved,data.values);
        if(!cancelled){setBlob(result);setEditing(false);}
      }else setEditing(true);
    }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Не удалось загрузить документы");}finally{if(!cancelled)setBusy(false);}})();
    return()=>{cancelled=true;};
  },[contractId,canPrepare,draftKey,documentId]);
  useEffect(()=>{if(!blob)return;setPreviewReady(false);const objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);return()=>URL.revokeObjectURL(objectUrl);},[blob]);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;const oldOverflow=document.body.style.overflow;document.body.style.overflow="hidden";dialogRef.current?.focus();
    const handler=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();onClose();}if(e.key==="Tab"){const els=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),a[href],iframe')??[]).filter(el=>el.offsetParent!==null);const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
    document.addEventListener("keydown",handler);return()=>{document.body.style.overflow=oldOverflow;document.removeEventListener("keydown",handler);previous?.focus();};
  },[onClose]);
  async function submit(){
    if(!values||saving.current||!canPrepare)return;
    if(!validateFormFields(formRef.current)){setError(formValidationSummary(formRef.current));return;}
    const missing=prepared?Object.keys(CONTRACT_PRINT_FIELDS).filter(key=>needed(prepared,key)&&!values[key as ContractPrintField]?.trim()):[];
    if(missing.length){setError(`Заполните поля: ${missing.map(key=>CONTRACT_PRINT_FIELDS[key as ContractPrintField]).join("; ")}. Данные договора и создателя исправляются в исходной форме.`);return;}
    saving.current=true;setBusy(true);setError("");try{const result=await renderDocument(false,values);setBlob(result);setEditing(false);clearContractPrintDraft(draftKey);}catch(e){const message=e instanceof Error?e.message:"Не удалось подготовить PDF";setError(message);for(const label of Object.values(CONTRACT_PRINT_FIELDS))if(message.includes(label))highlightFormError(formRef.current,label);}finally{saving.current=false;setBusy(false);}
  }
  async function savePersonal(){if(!values||busy||!prepared?.canSaveProfile)return;setBusy(true);setError("");try{await postJson<OwnPrintProfile,Record<string,string>>("contract-print-profiles/me",Object.fromEntries(REPRESENTATIVE_PROFILE_FIELDS.map(k=>[k,values[k]])));setNotice("Реквизиты представителя сохранены в вашем аккаунте.");}catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить реквизиты");}finally{setBusy(false);}}
  function print(){try{const win=frameRef.current?.contentWindow;if(!win)throw Error();win.focus();win.print();}catch{setError("Откройте PDF отдельной вкладкой и нажмите значок принтера в просмотрщике.");}}
  return <div className="print-dialog-overlay"><div ref={dialogRef} className="print-dialog" role="dialog" aria-modal="true" aria-labelledby="contract-print-title" tabIndex={-1}><header><div><h2 id="contract-print-title">{editing?"Реквизиты для печати":"Предпросмотр документов"}</h2><p>Договор № {values?.contractNumber??"…"} · {prepared?.documentCount ?? 5} документов</p></div><button type="button" onClick={onClose}>Закрыть</button></header><div className="print-dialog-body">
    {notice?<p className="print-note" role="status">{notice}</p>:null}
    {error?<p className="directory-error" role="alert">{error}</p>:null}
    {busy?<p role="status">Подготовка документов…</p>:null}
    {editing&&values?<div ref={formRef} onInputCapture={e=>updateFormValidation(e.target)} onChangeCapture={e=>updateFormValidation(e.target)}>
      <p className="print-note">{prepared?.canSaveProfile?"IDN, МКК и доверенность сохранятся в вашем аккаунте и подставятся в следующих договорах.":"Представитель определяется по создателю договора. Реквизиты другого сотрудника не записываются в ваш аккаунт."}</p>
      {prepared?.canSaveProfile?<button type="button" disabled={busy} onClick={()=>void savePersonal()}>Сохранить мои реквизиты</button>:null}
      {!values.representativeName?<p className="directory-error">В истории договора не найден его создатель. Подставлять текущего сотрудника вместо него нельзя; обратитесь к владельцу CRM.</p>:null}
      {groups.map(([title,keys])=><fieldset key={title}><legend>{title}</legend><div className="print-fields-grid">{keys.map(key=><label key={key}><span>{CONTRACT_PRINT_FIELDS[key]}{!immutable.has(key)&&!!prepared&&needed(prepared,key)?" *":""}</span><input data-print-field={key} required={!immutable.has(key)&&!!prepared&&needed(prepared,key)} readOnly={immutable.has(key)||!canPrepare} maxLength={1000} type={key.endsWith("Date")?"date":"text"} max={key==="driverLicenseIssuedDate"?getLocalDateOnly():undefined} value={values[key]??""} onChange={e=>changeValues({...values,[key]:e.target.value})}/>{key==="driverLicenseIssuedDate"?<small>Стаж по дате выдачи: {formatLicenseExperience(values[key]??"")}</small>:null}</label>)}</div></fieldset>)}
    </div>:null}
    {!editing&&prepared?.documentTitles?<details className="print-packet-contents"><summary>Состав пакета: {prepared.documentCount} документов</summary><ol>{prepared.documentTitles.map(title=><li key={title}>{title}</li>)}</ol></details>:null}
    {!editing&&url?<iframe ref={frameRef} src={`${url}#toolbar=1&navpanes=1`} title="Предпросмотр PDF договора" className="contract-pdf-preview" onLoad={()=>setPreviewReady(true)}/>:null}
  </div><footer><span>{editing?"Проверьте данные перед подготовкой документов.":"Печать откроется в стандартном окне браузера."}</span><div className="directory-actions">
    {canPrepare ? editing ? <button type="button" disabled={busy} onClick={backToContract}>Назад к договору</button> : <button type="button" disabled={busy} onClick={()=>{setEditing(true);setError("");}}>Назад к редактированию</button> : <Link className="button" to={`/contracts/${contractId}`} onClick={onClose}>Открыть договор</Link>}
    {!editing&&blob?<button onClick={()=>savePdfBlob(blob,`gopark-${documentId??"contract"}-${values?.contractNumber??contractId}.pdf`)}>Скачать PDF</button>:null}
    {!editing&&url?<button disabled={busy||!previewReady} onClick={print}>Отправить на печать</button>:null}
    {editing&&canPrepare?<button disabled={busy||!values?.representativeName} onClick={()=>void submit()}>Сохранить и предпросмотр</button>:null}
  </div></footer></div></div>;
}
