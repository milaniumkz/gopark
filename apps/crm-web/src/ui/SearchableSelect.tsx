import { useEffect, useId, useRef, useState } from "react";
import { updateFormValidation } from "../lib/form-validation";
type Option={value:string;label:string;searchText?:string};
export function SearchableSelect({label,value,onChange,options,placeholder="Начните вводить для поиска",required=false,disabled=false}:{label:string;value:string;onChange:(value:string)=>void;options:Option[];placeholder?:string;required?:boolean;disabled?:boolean}){
 const inputRef=useRef<HTMLInputElement>(null);
 useEffect(()=>{updateFormValidation(inputRef.current);},[value]);
 const id=useId();const selected=options.find(o=>o.value===value);const[query,setQuery]=useState(selected?.label??""),[open,setOpen]=useState(false),[editing,setEditing]=useState(false),[active,setActive]=useState(0);
 useEffect(()=>{if(value){setQuery(selected?.label??"Выбранная запись");setEditing(false);}else if(!editing)setQuery("");},[value,selected?.label]);
 const normalize=(s:string)=>s.toLocaleLowerCase("ru").normalize("NFKC").replace(/ё/g,"е");const parts=normalize(query).split(/\s+/).filter(Boolean);
 const filtered=options.filter(o=>!editing||parts.every(p=>normalize(`${o.label} ${o.searchText??""}`).includes(p))).slice(0,60);
 function choose(o:Option){onChange(o.value);setQuery(o.label);setEditing(false);setOpen(false);}
 return <label className="field-group searchable-select"><span>{label}{required?" *":""}</span><input ref={inputRef} role="combobox" aria-autocomplete="list" aria-expanded={open} aria-controls={id} aria-activedescendant={open&&filtered[active]?`${id}-${active}`:undefined} autoComplete="off" required={required} disabled={disabled} data-selection-required={required?"true":undefined} data-selection-value={value} value={query} placeholder={placeholder} onFocus={e=>{setOpen(true);e.currentTarget.select();}} onBlur={()=>setOpen(false)} onChange={e=>{setQuery(e.target.value);setEditing(true);setActive(0);setOpen(true);onChange("");}} onKeyDown={e=>{if(e.key==="Escape"){setOpen(false);return;}if(e.key==="ArrowDown"){e.preventDefault();setOpen(true);setActive(n=>Math.min(n+1,filtered.length-1));}if(e.key==="ArrowUp"){e.preventDefault();setActive(n=>Math.max(n-1,0));}if(e.key==="Enter"&&open){e.preventDefault();if(filtered[active])choose(filtered[active]);}}}/>
 {open?<ul id={id} role="listbox" aria-label={label}>{filtered.length?filtered.map((o,i)=><li key={o.value} id={`${id}-${i}`} role="option" aria-selected={i===active}><button type="button" tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={()=>choose(o)}>{o.label}</button></li>):<li className="searchable-select-empty">Ничего не найдено</li>}</ul>:null}</label>;
}
