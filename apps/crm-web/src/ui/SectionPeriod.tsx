import {useLocation} from "react-router-dom";
import {dashboardNavigationPeriod} from "../lib/dashboard-links";
import {createContext,useCallback,useContext,useEffect,useMemo,useRef,useState,type MutableRefObject,type ReactNode} from "react";
import {DateRangePicker} from "./DateRangePicker";
import {useApiQuery} from "../hooks/useApiQuery";
import {filterPeriodRows,type SectionPeriod} from "../lib/section-period";
import {downloadSectionExcel} from "../lib/section-excel";
type Dataset={title:string;rows:unknown[];workbook?:()=>Promise<import("xlsx").WorkBook|undefined>};
type Value={initialized:boolean;scope:string;period:SectionPeriod;setPeriod:(update:(old:SectionPeriod)=>SectionPeriod)=>void;register:(key:symbol,dataset:Dataset|null)=>void;datasets:MutableRefObject<Map<symbol,Dataset>>};
const Context=createContext<Value|null>(null);
export function SectionPeriodProvider({scope,children}:{scope:string;children:ReactNode}){
 const location=useLocation();
 const [periods,setPeriods]=useState<Record<string,SectionPeriod>>({});const datasets=useRef(new Map<symbol,Dataset>());
 useEffect(()=>{const incoming=dashboardNavigationPeriod(location.search);if(incoming)setPeriods(old=>({...old,[scope]:incoming}));},[scope,location.key]);
 const setPeriod=useCallback((update:(old:SectionPeriod)=>SectionPeriod)=>setPeriods(old=>({...old,[scope]:update(old[scope]??{from:"",to:""})})),[scope]);
 const register=useCallback((key:symbol,dataset:Dataset|null)=>{if(dataset)datasets.current.set(key,dataset);else datasets.current.delete(key);},[]);
 const period=periods[scope]??{from:"",to:""};
 const value=useMemo(()=>({initialized:scope in periods,scope,period,setPeriod,register,datasets}),[scope,scope in periods,period.from,period.to,setPeriod,register]);
 return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function usePagePeriod(initialFrom="",initialTo=""){
 const context=useContext(Context);const local=useState<SectionPeriod>({from:initialFrom,to:initialTo});
 const scope=context?.scope;const initialized=useRef<string|null>(null);
 useEffect(()=>{if(context&&initialized.current!==scope){initialized.current=scope??null;if(!context.initialized&&(initialFrom||initialTo))context.setPeriod(old=>old.from||old.to?old:{from:initialFrom,to:initialTo});}},[scope]);
 const period=context?.period??local[0];const set=context?.setPeriod??local[1];
 const setFrom=useCallback((from:string)=>set(old=>({...old,from})),[set]);const setTo=useCallback((to:string)=>set(old=>({...old,to})),[set]);
 return [period.from,period.to,setFrom,setTo] as const;
}
export function usePeriodRows<T>(rows:T[],date:(row:T)=>unknown):T[]{
 const context=useContext(Context);const from=context?.period.from??"",to=context?.period.to??"";
 return useMemo(()=>filterPeriodRows(rows,{from,to},date),[rows,from,to,date]);
}
export function useSectionQuery<T extends unknown[]>(path:string,dateField="createdAt"){
 const api=useApiQuery<T>(path);const context=useContext(Context);const from=context?.period.from??"",to=context?.period.to??"";
 const data=useMemo(()=>api.data===null?null:filterPeriodRows(api.data,{from,to},(row:any)=>row[dateField]),[api.data,from,to,dateField]);
 return {...api,allData:api.data,data:data as T|null};
}
export function useSectionExport(title:string,rows:unknown[]){
 const context=useContext(Context);const key=useRef(Symbol(title));
 useEffect(()=>{context?.register(key.current,{title,rows});return()=>context?.register(key.current,null);},[context?.scope,context?.register,title,rows]);
}
export function useSectionWorkbook(title:string,workbook:()=>Promise<import("xlsx").WorkBook|undefined>){
 const context=useContext(Context);const key=useRef(Symbol(title));
 useEffect(()=>{context?.register(key.current,{title,rows:[],workbook});return()=>context?.register(key.current,null);},[context?.scope,context?.register,title,workbook]);
}
export function usePeriodSelectionReset(reset:()=>void){
 const context=useContext(Context);const latest=useRef(reset);latest.current=reset;
 useEffect(()=>latest.current(),[context?.scope,context?.period.from,context?.period.to]);
}
export function SectionPeriodTools({enabled,title}:{enabled:boolean;title:string}){
 const context=useContext(Context);const [busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>setError(""),[context?.scope]);
 if(!enabled||!context)return null;
 async function download(){if(!context||busy)return;setBusy(true);setError("");try{const datasets=[...context.datasets.current.values()];if(!datasets.length||datasets.every(d=>!d.rows.length&&!d.workbook)){setError("Нет записей для выгрузки за выбранный период");return;}await downloadSectionExcel(title,datasets,context.period);}catch(e){setError(e instanceof Error?e.message:"Не удалось сформировать Excel");}finally{setBusy(false);}}
 return <div className="section-period-tools" aria-label="Период и выгрузка раздела"><DateRangePicker from={context.period.from} to={context.period.to} onChange={(from,to)=>{context.setPeriod(()=>({from,to}));setError("");}}/><button type="button" onClick={()=>void download()} disabled={busy}>{busy?"Подготовка…":"Скачать Excel"}</button>{error?<small role="status">{error}</small>:null}</div>;
}
