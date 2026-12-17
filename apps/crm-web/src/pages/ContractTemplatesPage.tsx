import { useEffect, useRef, useState } from "react";
import type { ContractPrintTemplateSet, PrintNode } from "@gopark/contracts";
import { useApiQuery } from "../hooks/useApiQuery";
import { postJson, fetchPdf } from "../lib/api";
import { useAuth } from "../ui/AuthContext";
import { DirectoriesShell } from "../ui/DirectoriesShell";
import { ContractTemplateEditor } from "../ui/ContractTemplateEditor";
import { savePdfBlob } from "../ui/ContractPrintDialog";
export function ContractTemplatesPage(){
  const api=useApiQuery<ContractPrintTemplateSet>("contract-templates");const{session}=useAuth();
  const canEdit=["owner","admin","finance"].includes(session.requestUserRole);
  const[draft,setDraft]=useState<ContractPrintTemplateSet|null>(null),[docIndex,setDocIndex]=useState(0),[pageIndex,setPageIndex]=useState(0),[dirty,setDirty]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");const saving=useRef(false);
  useEffect(()=>{if(api.data&&!draft)setDraft(structuredClone(api.data));},[api.data,draft]);
  useEffect(()=>{if(!dirty)return;const handler=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue="";};window.addEventListener("beforeunload",handler);return()=>window.removeEventListener("beforeunload",handler);},[dirty]);
  async function save(){if(!draft||saving.current)return;saving.current=true;setBusy(true);setError("");setMessage("");try{const result=await postJson<ContractPrintTemplateSet,ContractPrintTemplateSet>("contract-templates",draft);setDraft(result);setDirty(false);setMessage("Шаблоны сохранены. Новые документы будут использовать эту редакцию.");await api.refetch();}catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить шаблоны");}finally{saving.current=false;setBusy(false);}}
  async function preview(){if(!draft||saving.current)return;saving.current=true;setBusy(true);setError("");try{savePdfBlob(await fetchPdf("contract-templates/preview",draft),"gopark-template-preview.pdf");}catch(e){setError(e instanceof Error?e.message:"Не удалось подготовить PDF");}finally{saving.current=false;setBusy(false);}}
  function update(content:PrintNode){setDraft(prev=>{if(!prev)return prev;const next=structuredClone(prev);next.documents[docIndex].pages[pageIndex]={...content,attrs:{...prev.documents[docIndex].pages[pageIndex].attrs,...content.attrs}};return next;});setDirty(true);setMessage("");}
  const doc=draft?.documents[docIndex];
  return <DirectoriesShell title="Договор" description="Шаблоны документов и приложений для печати"><div className="template-notice">Текст можно редактировать. Синие метки можно добавлять из списка, перемещать и удалять. CRM подставит сведения договора и его создателя. Ранее подготовленные документы сохраняют свою редакцию.</div>
    <p className="panel-note">Разделы одного документа размещаются на листах автоматически, без пустого места между разделами. «Образец PDF» показывает итоговую разбивку на листы.</p>
    {error||api.error?<div className="directory-error" role="alert">{error||api.error} <button onClick={()=>void api.refetch()}>Повторить загрузку</button></div>:null}
    {message?<p role="status" className="template-notice">{message}</p>:null}
    {!draft?<article className="panel">Загрузка шаблонов…</article>:<><div className="directory-actions"><button disabled={busy||!dirty||!canEdit} onClick={()=>void save()}>{busy?"Подготовка…":"Сохранить шаблоны"}</button><button disabled={busy} onClick={()=>void preview()}>Образец PDF</button><span className="template-status">{dirty?"Есть несохранённые изменения":"Изменения сохранены"}</span></div><div className="template-layout"><aside className="panel template-sidebar" aria-label="Документы">{draft.documents.map((d,i)=><button key={d.id} aria-pressed={i===docIndex} onClick={()=>{setDocIndex(i);setPageIndex(0);}}>{d.title}<br/><small>{d.pages.length} разд.</small></button>)}</aside><article className="panel template-editor-panel"><h2>{doc?.title}</h2><div className="document-pages">{doc?.pages.map((_,i)=><button key={i} aria-pressed={i===pageIndex} onClick={()=>setPageIndex(i)}>Раздел {i+1}</button>)}</div>{doc&&pageIndex>0?<label className="field-group"><span><input type="checkbox" disabled={!canEdit} checked={!!doc.pages[pageIndex].attrs?.pageBreakBefore} onChange={e=>update({...doc.pages[pageIndex],attrs:{...doc.pages[pageIndex].attrs,pageBreakBefore:e.target.checked}})}/> Начинать этот раздел с нового листа</span></label>:null}{doc?<ContractTemplateEditor key={`${doc.id}-${pageIndex}-${draft.revision}`} content={doc.pages[pageIndex]} onChange={update} readOnly={!canEdit}/>:null}</article></div></>}
  </DirectoriesShell>;
}
