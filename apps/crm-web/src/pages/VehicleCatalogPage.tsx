import {VehicleModelSpecifications} from "../ui/VehicleModelSpecifications";
import { DirectoriesShell } from "../ui/DirectoriesShell";
import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { VehicleCatalog, VehicleCatalogChange } from "@gopark/contracts";
import { useApiQuery } from "../hooks/useApiQuery";
import { postJson } from "../lib/api";
import { useAuth } from "../ui/AuthContext";

export function DirectoriesPage() {
  return <DirectoriesShell title="Справочники" description="Единые настройки автомобилей и печатных документов"><div className="directory-cards"><article className="directory-card"><h2>Автомобили</h2><p>Марки, модели, годы и технические характеристики</p><Link className="button" to="/directories/vehicles">Открыть автомобили</Link></article><article className="directory-card"><h2>Договор</h2><p>Тексты договоров и приложений для печати</p><Link className="button" to="/directories/contracts">Открыть договор</Link></article><article className="directory-card"><h2>Реквизиты</h2><p>Данные представителя и компании для договоров</p><Link className="button" to="/directories/contract-profiles">Открыть реквизиты</Link></article></div></DirectoriesShell>;
}
export function VehicleCatalogPage() {
  const api = useApiQuery<VehicleCatalog>("vehicle-catalog");
  const { session } = useAuth();
  const canEdit = ["owner", "admin", "finance"].includes(session.requestUserRole);
  const [selectedId, setSelectedId] = useState("");
  const [makeName, setMakeName] = useState("");
  const [modelName, setModelName] = useState("");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState<{ kind: "make" | "model"; id: string; name: string } | null>(null);
  const [message, setMessage] = useState("");
  const [success,setSuccess]=useState("");
  const [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const makes = [...(api.data?.makes ?? [])].sort((a,b) => a.name.localeCompare(b.name, "ru"));
  const selected = makes.find(make => make.id === selectedId) ?? makes[0];
  async function change(input: VehicleCatalogChange) {
    if (!canEdit || saving.current) return;
    saving.current = true; setBusy(true); setMessage("");setSuccess("");
    try {
      const result = await postJson<VehicleCatalog, VehicleCatalogChange>("vehicle-catalog/change", input);
      if (input.type === "make.add") {
        const added = result.makes.find(make => !api.data?.makes.some(old => old.id === make.id));
        if (added) setSelectedId(added.id);
        setMakeName("");
      }
      if (input.type === "model.add") setModelName("");
      if (input.type === "make.delete") { setSelectedId(""); setModelName(""); }
      if(!input.type.startsWith("model.specifications."))setEditing(null);
      await api.refetch();setSuccess("Изменения справочника сохранены.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Не удалось сохранить справочник"); }
    finally { saving.current = false; setBusy(false); }
  }
  return <DirectoriesShell title="Справочник автомобилей" description="Марки, модели и характеристики для автозаполнения договоров. Сохранённые автомобили и договоры сохраняют прежние данные.">
    {api.loading && !api.data ? <article className="panel">Загрузка справочника…</article> : null}
    {api.error ? <p role="alert">{api.error} <button type="button" onClick={() => void api.refetch()}>Повторить</button></p> : null}
    {message ? <p role="alert" className="catalog-error">{message}</p> : null}
    {success?<p role="status" className="template-notice">{success}</p>:null}
    {!canEdit ? <p>Доступен просмотр справочника.</p> : null}
    <div className="vehicle-catalog-grid" onChange={()=>setSuccess("")}>
      <article className="panel"><h2>Марки</h2>
        <label className="field-group"><span>Найти марку</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Название марки" /></label>
        {canEdit ? <form className="toolbar" onSubmit={event => { event.preventDefault(); void change({type:"make.add",name:makeName}); }}><label className="field-group"><span>Новая марка</span><input required maxLength={100} value={makeName} onChange={event => setMakeName(event.target.value)} /></label><button disabled={busy || !api.data}>Добавить марку</button></form> : null}
        <div className="vehicle-catalog-list">{makes.filter(make => make.name.toLocaleLowerCase("ru").includes(query.trim().toLocaleLowerCase("ru"))).map(make => <div key={make.id} className={`vehicle-catalog-row ${selected?.id === make.id ? "is-selected" : ""}`}>
          <button type="button" aria-pressed={selected?.id === make.id} className="table-link vehicle-catalog-name" onClick={() => { setSelectedId(make.id); setEditing(null); setModelName(""); }}>{make.name} <small>({make.models.length})</small></button>
          {canEdit ? <><button type="button" className="table-link" disabled={busy} onClick={() => {setSelectedId(make.id);setEditing({kind:"make",id:make.id,name:make.name});}}>Изменить</button><button type="button" className="table-link" disabled={busy} onClick={() => {if(window.confirm(`Удалить марку «${make.name}» и её модели (${make.models.length}) из справочника? Сохранённые автомобили и договоры останутся.`)) void change({type:"make.delete",makeId:make.id});}}>Удалить</button></> : null}
        </div>)}</div>
        {!makes.length && api.data ? <p>Марки пока не добавлены.</p> : null}
      </article>
      <article className="panel"><h2>{selected ? `Модели · ${selected.name}` : "Модели"}</h2>
        {editing?.kind==="make" && canEdit ? <form className="quick-form" onSubmit={event => {event.preventDefault();if(selected) void change(editing.kind === "make" ? {type:"make.rename",makeId:editing.id,name:editing.name} : {type:"model.rename",makeId:selected.id,modelId:editing.id,name:editing.name});}}><label className="field-group"><span>{editing.kind === "make" ? "Название марки" : "Название модели"}</span><input autoFocus required maxLength={100} value={editing.name} onChange={event => setEditing({...editing,name:event.target.value})}/></label><div className="toolbar"><button disabled={busy}>Сохранить</button><button type="button" disabled={busy} onClick={() => setEditing(null)}>Отмена</button></div></form> : null}
        {editing?.kind==="model"&&selected&&canEdit&&selected.models.some(model=>model.id===editing.id)?<VehicleModelSpecifications makeId={selected.id} makeName={selected.name} model={selected.models.find(model=>model.id===editing.id)!} busy={busy} onChange={change} onClose={()=>setEditing(null)}/>:null}
        {selected && canEdit ? <form className="toolbar" onSubmit={event => {event.preventDefault();void change({type:"model.add",makeId:selected.id,name:modelName});}}><label className="field-group"><span>Новая модель</span><input required maxLength={100} value={modelName} onChange={event => setModelName(event.target.value)}/></label><button disabled={busy}>Добавить модель</button></form> : null}
        {selected ? [...selected.models].sort((a,b)=>a.name.localeCompare(b.name,"ru")).map(model => <div className="vehicle-catalog-row" key={model.id}><strong className="vehicle-catalog-name">{model.name}</strong>{canEdit ? <><button type="button" className="table-link" disabled={busy} onClick={() => setEditing({kind:"model",id:model.id,name:model.name})}>Изменить</button><button type="button" className="table-link" disabled={busy} onClick={() => {if(window.confirm(`Удалить модель «${model.name}» из справочника?`)) void change({type:"model.delete",makeId:selected.id,modelId:model.id});}}>Удалить</button></> : null}</div>) : <p>Добавьте или выберите марку.</p>}
        {selected && !selected.models.length ? <p>У этой марки ещё нет моделей.</p> : null}
      </article>
    </div>
  </DirectoriesShell>;
}
