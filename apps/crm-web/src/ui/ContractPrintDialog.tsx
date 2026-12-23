import type {ContractPrintDraftInput} from "@gopark/contracts";
import { Link, useNavigate } from "react-router-dom";
import { useEffect, useRef, useState } from "react";
import { TERMINATION_INPUT_FIELDS, TERMINATION_COMPUTED_FIELDS, withTerminationAmounts, moneyInRussian, CONTRACT_PRINT_FIELDS, isOptionalContractPrintField, REPRESENTATIVE_PROFILE_FIELDS, type OwnPrintProfile, type ContractPrintPreparation, type ContractPrintField, type ContractPrintValues } from "@gopark/contracts";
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
  ["Договор",["contractCity","contractNumber","contractDate","signedDate","supplementNumber","vehicleMakeModel","vehiclePlate","reimbursement","vehicleVin","principalAmount","principalAmountWords","dailyPayment","dailyPaymentWords","contractTerm"]],
  ["Представитель GoPark — создатель договора",["representativeName","representativeDocument","representativeIssuer","authorityNumber","authorityDate"]],
  ["Водитель",["driverLicenseNumber","driverLicenseIssuedDate","driverName","driverInn","driverPassport","driverIssuer","driverPhone","relativeContact","driverBirthDate","driverPassportIssuedDate","driverRegisteredAddress","driverActualAddress"]],
  ["Данные автомобиля",["vehicleVin","vehicleYear","vehicleCategory","vehicleCountry","vehicleChassisBody","vehicleColor","vehiclePower","vehicleEngineType","vehicleUnladenMass","vehicleRegistrationDocument","vehicleRegistrationDate"]],
  ["Реквизиты компании",["sellerName","sellerInn","sellerRegistration","sellerOkpo","sellerAddress"]],
];
export function ContractPrintDialog({contractId="unsaved",draftInput,onSaveDraft,onClose,onBackToContract,canPrepare=true,documentId,onConfirmTermination}:{draftInput?:ContractPrintDraftInput;onSaveDraft?:(values:ContractPrintValues)=>Promise<void>;onConfirmTermination?:()=>Promise<boolean>;documentId?:string;contractId?:string;onClose:()=>void;onBackToContract?:(values?:ContractPrintValues)=>void;canPrepare?:boolean}){
  const {session}=useAuth();
  const draft=!!draftInput;
  const termination=documentId==="termination";
  const currentRepresentative=termination&&!!onConfirmTermination&&canPrepare;
  const endpoint=`contracts/${contractId}${termination?"/termination-agreement":""}`;
  const documentUrl=`${endpoint}/documents.pdf${documentId&&!termination?`?document=${encodeURIComponent(documentId)}`:""}`;
  async function renderDocument(saved:boolean,input:ContractPrintValues){
    if(saved)return fetchPdf(documentUrl);
    const packet=await fetchPdf(`${endpoint}/print`,termination?{values:input,version:prepared?.documentVersion??null}:input);
    if(termination){const data=await fetchJson<ContractPrintPreparation>(`${endpoint}/print-data`);setPrepared(data);setValues(data.values);return packet;}
    return documentId?fetchPdf(documentUrl):packet;
  }
  const navigate=useNavigate();
  const draftKey=contractPrintDraftKey(session.requestUserRole,session.requestUserId,contractId)+(draft?`:${draftInput!.driver.phone}:${draftInput!.car.vin}`:"")+(termination?":termination":"");
  function changeValues(next:ContractPrintValues){if(termination)next=withTerminationAmounts(next,moneyInRussian);setValues(next);if(prepared)saveContractPrintDraft(draftKey,prepared.values,next);}
  function backToContract(){if(termination){onClose();return;}if(onBackToContract){onBackToContract(values??undefined);return;}onClose();navigate(`/contracts/${contractId}?edit=1`);}
  const[prepared,setPrepared]=useState<ContractPrintPreparation|null>(null),[values,setValues]=useState<ContractPrintValues|null>(null),[error,setError]=useState(""),[notice,setNotice]=useState(""),[busy,setBusy]=useState(true),[url,setUrl]=useState(""),[blob,setBlob]=useState<Blob|null>(null),[editing,setEditing]=useState(false),[previewReady,setPreviewReady]=useState(false);
  const formRef=useRef<HTMLDivElement>(null),dialogRef=useRef<HTMLDivElement>(null),frameRef=useRef<HTMLIFrameElement>(null),saving=useRef(false);
  const needed=(data:ContractPrintPreparation,key:string)=>(data.requiredFields??Object.keys(CONTRACT_PRINT_FIELDS).filter(k=>!optional(k))).includes(key as ContractPrintField);
  const ready=(data:ContractPrintPreparation)=>Object.keys(CONTRACT_PRINT_FIELDS).every(key=>!needed(data,key)||!!data.values[key as ContractPrintField]?.trim());
  useEffect(()=>{
    let cancelled=false;
    setBusy(true);setError("");setPrepared(null);setValues(null);setBlob(null);setUrl("");setEditing(false);setPreviewReady(false);
    void(async()=>{try{
      const data=draftInput?await postJson<ContractPrintPreparation,ContractPrintDraftInput>("contracts/print-draft-data",draftInput):await fetchJson<ContractPrintPreparation>(`${endpoint}/print-data${currentRepresentative?"?representative=current":""}`);if(cancelled)return;
      const changes=canPrepare?contractPrintDraftChanges(draftKey,data.values):{};
      const canRestore=Object.keys(changes).length>0;
      setPrepared(data);setValues(termination?withTerminationAmounts({...data.values,...changes},moneyInRussian):{...data.values,...changes});
      if(draft||canRestore){setEditing(true);return;}
      if(data.saved || !termination&&ready(data)&&canPrepare){
        const result=await renderDocument(data.saved,data.values);
        if(!cancelled){setBlob(result);setEditing(false);}
      }else setEditing(true);
    }catch(e){if(!cancelled)setError(e instanceof Error?e.message:"Не удалось загрузить документы");}finally{if(!cancelled)setBusy(false);}})();
    return()=>{cancelled=true;};
  },[contractId,canPrepare,draftKey,documentId,currentRepresentative,draftInput]);
  useEffect(()=>{if(!blob)return;setPreviewReady(false);const objectUrl=URL.createObjectURL(blob);setUrl(objectUrl);return()=>URL.revokeObjectURL(objectUrl);},[blob]);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;const oldOverflow=document.body.style.overflow;document.body.style.overflow="hidden";dialogRef.current?.focus();
    const handler=(e:KeyboardEvent)=>{if(e.key==="Escape"){e.preventDefault();if(!saving.current)onClose();}if(e.key==="Tab"){const els=Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),a[href],iframe')??[]).filter(el=>el.offsetParent!==null);const first=els[0],last=els.at(-1);if(e.shiftKey&&document.activeElement===first){e.preventDefault();last?.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus();}}};
    document.addEventListener("keydown",handler);return()=>{document.body.style.overflow=oldOverflow;document.removeEventListener("keydown",handler);previous?.focus();};
  },[onClose]);
  async function submit(){
    if(!values||saving.current||!canPrepare)return;
    if(!validateFormFields(formRef.current)){setError(formValidationSummary(formRef.current));return;}
    const missing=prepared?Object.keys(CONTRACT_PRINT_FIELDS).filter(key=>needed(prepared,key)&&!values[key as ContractPrintField]?.trim()):[];
    if(missing.length){setError(`Заполните поля: ${missing.map(key=>CONTRACT_PRINT_FIELDS[key as ContractPrintField]).join("; ")}. Данные договора и создателя исправляются в исходной форме.`);return;}
    saving.current=true;setBusy(true);setPreviewReady(false);setError("");try{const result=draft?await fetchPdf("contracts/preview-draft",{draft:draftInput,values,templateRevision:prepared?.templateRevision}):await renderDocument(false,values);setBlob(result);setEditing(false);if(!draft)clearContractPrintDraft(draftKey);}catch(e){const message=e instanceof Error?e.message:"Не удалось подготовить PDF";setError(message);for(const label of Object.values(CONTRACT_PRINT_FIELDS))if(message.includes(label))highlightFormError(formRef.current,label);}finally{saving.current=false;setBusy(false);}
  }
  async function saveDraft(){
    if(!draftInput||!onSaveDraft||!values||editing||!blob||!previewReady||saving.current||!canPrepare)return;
    saving.current=true;setBusy(true);setError("");
    try{
      await postJson("contracts/validate-draft",{draft:draftInput,values,templateRevision:prepared?.templateRevision});
      await onSaveDraft(values);clearContractPrintDraft(draftKey);
    }catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить договор");}
    finally{saving.current=false;setBusy(false);}
  }
  async function beginEditing(){
    if(draftInput){
      if(busy)return;setBusy(true);setError("");setEditing(true);setBlob(null);setPreviewReady(false);
      try{const data=await postJson<ContractPrintPreparation,ContractPrintDraftInput>("contracts/print-draft-data",draftInput);setPrepared(data);setValues({...data.values,...contractPrintDraftChanges(draftKey,data.values)});}catch(e){setError(e instanceof Error?e.message:"Не удалось загрузить реквизиты");}finally{setBusy(false);}return;
    }
    if(!termination){setEditing(true);setPreviewReady(false);setError("");return;}
    if(busy)return;setBusy(true);setError("");
    try{const data=await fetchJson<ContractPrintPreparation>(`${endpoint}/print-data?representative=current`);setPrepared(data);setValues(data.values);setEditing(true);}catch(e){setError(e instanceof Error?e.message:"Не удалось загрузить реквизиты сотрудника");}finally{setBusy(false);}
  }
  async function confirmTermination(){
    if(!termination||!onConfirmTermination||editing||!blob||!prepared?.saved||!previewReady||saving.current||!canPrepare)return;
    if(!window.confirm(`Подтвердить расторжение договора № ${values?.contractNumber??""}? Машина станет свободной, задолженность сохранится.`))return;
    saving.current=true;setBusy(true);setError("");
    try{if(await onConfirmTermination())onClose();}catch(e){setError(e instanceof Error?e.message:"Не удалось расторгнуть договор. Соглашение сохранено.");}
    finally{saving.current=false;setBusy(false);}
  }
  async function savePersonal(){if(!values||busy||!prepared?.canSaveProfile)return;setBusy(true);setError("");try{await postJson<OwnPrintProfile,Record<string,string>>("contract-print-profiles/me",Object.fromEntries(REPRESENTATIVE_PROFILE_FIELDS.map(k=>[k,values[k]])));setNotice("Реквизиты представителя сохранены в вашем аккаунте.");}catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить реквизиты");}finally{setBusy(false);}}
  function print(){try{const win=frameRef.current?.contentWindow;if(!win)throw Error();win.focus();win.print();}catch{setError("Откройте PDF отдельной вкладкой и нажмите значок принтера в просмотрщике.");}}
  return <div className="print-dialog-overlay"><div ref={dialogRef} className="print-dialog" role="dialog" aria-modal="true" aria-labelledby="contract-print-title" tabIndex={-1}><header><div><h2 id="contract-print-title">{draft&&editing?"Новый договор — реквизиты":termination?"Соглашение о расторжении договора":editing?"Реквизиты для печати":"Предпросмотр документов"}</h2><p>{draft?"Договор ещё не сохранён. Номер будет присвоен после сохранения.":<>Договор № {values?.contractNumber??"…"}</>} · {termination?"1 документ":`${prepared?.documentCount??5} документов`}</p></div><button type="button" disabled={busy} onClick={()=>{if(draft)clearContractPrintDraft(draftKey);onClose();}}>Закрыть</button></header><div className="print-dialog-body">
    {notice?<p className="print-note" role="status">{notice}</p>:null}
    {error?<p className="directory-error" role="alert">{error}</p>:null}
    {busy?<p role="status">Подготовка документов…</p>:null}
    {editing&&values?<div ref={formRef} onInputCapture={e=>updateFormValidation(e.target)} onChangeCapture={e=>updateFormValidation(e.target)}>
      <p className="print-note">{prepared?.canSaveProfile?termination?"ФИО и реквизиты подставляются из аккаунта сотрудника, оформляющего расторжение. Заполненные IDN, МКК и доверенность сохранятся в этом аккаунте.":"IDN, МКК и доверенность сохранятся в вашем аккаунте и подставятся в следующих договорах.":"Представитель определяется по создателю договора. Реквизиты другого сотрудника не записываются в ваш аккаунт."}</p>
      {prepared?.canSaveProfile&&canPrepare&&!draft?<button type="button" disabled={busy} onClick={()=>void savePersonal()}>Сохранить мои реквизиты</button>:null}
      {!values.representativeName?<p className="directory-error">{termination?"Не удалось определить сотрудника, оформляющего расторжение. Проверьте вход в аккаунт.":"В истории договора не найден его создатель. Подставлять текущего сотрудника вместо него нельзя; обратитесь к владельцу CRM."}</p>:null}
      {termination?<><p className="print-note">{onConfirmTermination?"Сначала подготовьте и проверьте соглашение. Для изменения статуса нажмите «Подтвердить расторжение» после предпросмотра.":"Сохранение соглашения не меняет статус договора."} Укажите фактические долги за ремонт и штрафы или 0, если их нет. Общая задолженность считается автоматически.</p><fieldset><legend>Условия расторжения</legend><div className="print-fields-grid">{[...TERMINATION_INPUT_FIELDS,...TERMINATION_COMPUTED_FIELDS].map(key=><label key={key}><span>{CONTRACT_PRINT_FIELDS[key]}{TERMINATION_INPUT_FIELDS.includes(key as typeof TERMINATION_INPUT_FIELDS[number])?" *":""}</span>{key==="terminationReason"?<textarea data-print-field={key} required readOnly={!canPrepare} maxLength={1000} value={values[key]} onChange={e=>changeValues({...values,[key]:e.target.value})}/>:<input data-print-field={key} required={!TERMINATION_COMPUTED_FIELDS.includes(key as typeof TERMINATION_COMPUTED_FIELDS[number])} readOnly={!canPrepare||TERMINATION_COMPUTED_FIELDS.includes(key as typeof TERMINATION_COMPUTED_FIELDS[number])} type={key.endsWith("Date")?"date":"text"} inputMode={/Debt$/.test(key)?"decimal":undefined} min={key==="terminationPaymentDueDate"||key==="terminationReturnDate"?values.terminationDate:undefined} maxLength={1000} value={values[key]} onChange={e=>changeValues({...values,[key]:e.target.value})}/>}</label>)}</div></fieldset></>:null}
      {groups.map(([title,keys])=><fieldset key={title} disabled={busy}><legend>{termination&&title.startsWith("Представитель")?"Представитель GoPark — сотрудник, оформляющий расторжение":title}</legend><div className="print-fields-grid">{keys.map(key=><label key={key}><span>{termination&&key==="representativeName"?"ФИО сотрудника, оформляющего расторжение":CONTRACT_PRINT_FIELDS[key]}{!immutable.has(key)&&!!prepared&&needed(prepared,key)?" *":""}</span><input data-print-field={key} required={!immutable.has(key)&&!!prepared&&needed(prepared,key)} readOnly={immutable.has(key)||!canPrepare} maxLength={1000} type={key.endsWith("Date")?"date":"text"} max={key==="driverLicenseIssuedDate"?getLocalDateOnly():undefined} value={values[key]??""} onChange={e=>changeValues({...values,[key]:e.target.value})}/>{key==="driverLicenseIssuedDate"?<small>Стаж по дате выдачи: {formatLicenseExperience(values[key]??"")}</small>:null}</label>)}</div></fieldset>)}
    </div>:null}
    {!editing&&prepared?.documentTitles?<details className="print-packet-contents"><summary>Состав пакета: {prepared.documentCount} документов</summary><ol>{prepared.documentTitles.map(title=><li key={title}>{title}</li>)}</ol></details>:null}
    {!editing&&url?<iframe ref={frameRef} src={`${url}#toolbar=1&navpanes=1`} title="Предпросмотр PDF договора" className="contract-pdf-preview" onLoad={()=>setPreviewReady(true)}/>:null}
  </div><footer><span>{editing?"Проверьте данные перед подготовкой документов.":draft?"Предварительный экземпляр. Для окончательного оформления нажмите «Сохранить договор».":"Печать откроется в стандартном окне браузера."}</span><div className="directory-actions">
    {canPrepare ? editing ? <button type="button" disabled={busy} onClick={backToContract}>Назад к договору</button> : <button type="button" disabled={busy} onClick={()=>void beginEditing()}>Назад к редактированию</button> : <Link className="button" to={`/contracts/${contractId}`} onClick={onClose}>Открыть договор</Link>}
    {!editing&&blob?<button onClick={()=>savePdfBlob(blob,draft?"gopark-contract-preview.pdf":`gopark-${documentId??"contract"}-${values?.contractNumber??contractId}.pdf`)}>{draft?"Скачать предварительный PDF":"Скачать PDF"}</button>:null}
    {!editing&&url?<button disabled={busy||!previewReady} onClick={print}>{draft?"Распечатать предварительный экземпляр":"Отправить на печать"}</button>:null}
    {draft&&canPrepare&&!editing&&blob?<button disabled={busy||!previewReady} onClick={()=>void saveDraft()}>Сохранить договор</button>:null}
    {termination&&onConfirmTermination&&canPrepare&&!editing&&blob&&prepared?.saved?<button disabled={busy||!previewReady} onClick={()=>void confirmTermination()}>Подтвердить расторжение</button>:null}
    {editing&&canPrepare?<button disabled={busy||!values?.representativeName} onClick={()=>void submit()}>{draft?"Предпросмотр документов":"Сохранить и предпросмотр"}</button>:null}
  </div></footer></div></div>;
}
