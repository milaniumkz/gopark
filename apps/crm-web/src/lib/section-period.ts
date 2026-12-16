const dayFormatter=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Bishkek",year:"numeric",month:"2-digit",day:"2-digit"});
export type SectionPeriod={from:string;to:string};
export function inSectionPeriod(value:unknown,{from,to}:SectionPeriod):boolean{
 if(!from&&!to)return true;
 if(typeof value!=="string")return false;
 const day=value.length>10&&Number.isFinite(Date.parse(value))?dayFormatter.format(new Date(value)):value.slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(day))return false;
 return (!from||day>=from)&&(!to||day<=to);
}
export function filterPeriodRows<T>(rows:T[],period:SectionPeriod,date:(row:T)=>unknown):T[]{return !period.from&&!period.to?rows:rows.filter(row=>inSectionPeriod(date(row),period));}
