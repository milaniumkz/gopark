import { useEffect, useState } from "react";
import { CONTRACT_PRINT_FIELDS, COMPANY_PRINT_FIELDS, REPRESENTATIVE_PROFILE_FIELDS, type CompanyPrintProfile, type OwnPrintProfile } from "@gopark/contracts";
import { useApiQuery } from "../hooks/useApiQuery";
import { postJson } from "../lib/api";
import { useAuth } from "../ui/AuthContext";
import { DirectoriesShell } from "../ui/DirectoriesShell";
export function ContractPrintProfilesPage(){
 const{session}=useAuth();const own=useApiQuery<OwnPrintProfile>("contract-print-profiles/me"),companies=useApiQuery<{companyName:string;profile:CompanyPrintProfile}[]>("contract-print-profiles/companies");
 const[personal,setPersonal]=useState<OwnPrintProfile|null>(null),[company,setCompany]=useState(""),[companyData,setCompanyData]=useState<CompanyPrintProfile|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 useEffect(()=>{if(own.data&&!personal)setPersonal(own.data);},[own.data,personal]);
 useEffect(()=>{if(companies.data?.length&&!company){setCompany(companies.data[0].companyName);setCompanyData(companies.data[0].profile);}},[companies.data,company]);
 const canSaveOwn=["owner","admin","finance","manager"].includes(session.requestUserRole),canSaveCompany=["owner","admin","finance"].includes(session.requestUserRole);
 async function save(kind:"me"|"company"){
  if(busy)return;setBusy(true);setError("");setMessage("");
  try{if(kind==="me"&&personal){const result=await postJson<OwnPrintProfile,typeof personal.profile>("contract-print-profiles/me",personal.profile);setPersonal(result);setMessage("Ваши реквизиты сохранены в аккаунте. Они подставятся в следующие договоры.");}
   if(kind==="company"&&companyData){const result=await postJson<CompanyPrintProfile,CompanyPrintProfile>(`contract-print-profiles/companies/${encodeURIComponent(company)}`,companyData);setCompanyData(result);await companies.refetch();setMessage("Реквизиты компании сохранены.");}
  }catch(e){setError(e instanceof Error?e.message:"Не удалось сохранить реквизиты");}finally{setBusy(false);}
 }
 return <DirectoriesShell title="Реквизиты договоров" description="Один раз сохраните данные представителя и компании для автоматической подстановки">
  {error||own.error||companies.error?<p role="alert" className="directory-error">{error||own.error||companies.error}</p>:null}{message?<p role="status" className="template-notice">{message}</p>:null}
  <div className="directory-cards"><article className="panel"><h2>Мои реквизиты представителя</h2><p>Представитель — создатель договора. ФИО определяется по аккаунту.</p>{personal?<form onSubmit={e=>{e.preventDefault();void save("me");}}><div className="print-fields-grid"><label className="field-group"><span>ФИО</span><input value={personal.representativeName} readOnly/></label>{REPRESENTATIVE_PROFILE_FIELDS.map(key=><label className="field-group" key={key}><span>{CONTRACT_PRINT_FIELDS[key]}</span><input type={key.endsWith("Date")?"date":"text"} maxLength={1000} disabled={!canSaveOwn} value={personal.profile[key]} onChange={e=>setPersonal({...personal,profile:{...personal.profile,[key]:e.target.value}})}/></label>)}</div><button className="button" disabled={busy||!canSaveOwn}>Сохранить мои реквизиты</button></form>:<p>Загрузка…</p>}</article>
  <article className="panel"><h2>Реквизиты компании</h2><p>Выберите компанию из CRM. Её данные подставятся в документы автоматически.</p><label className="field-group"><span>Компания</span><select value={company} onChange={e=>{setCompany(e.target.value);setCompanyData(companies.data?.find(c=>c.companyName===e.target.value)?.profile??null);setMessage("");}}>{companies.data?.map(c=><option key={c.companyName}>{c.companyName}</option>)}</select></label>{companyData?<form onSubmit={e=>{e.preventDefault();void save("company");}}><div className="print-fields-grid">{COMPANY_PRINT_FIELDS.map(key=><label className="field-group" key={key}><span>{CONTRACT_PRINT_FIELDS[key]}</span><input maxLength={1000} disabled={!canSaveCompany} value={companyData[key]} onChange={e=>setCompanyData({...companyData,[key]:e.target.value})}/></label>)}</div><button className="button" disabled={busy||!canSaveCompany}>Сохранить реквизиты компании</button></form>:<p>Нет доступных компаний.</p>}</article></div>
 </DirectoriesShell>;
}
