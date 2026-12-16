import {cachedJson} from "./api";
import type {SectionPeriod} from "./section-period";
import {excelRows} from "./section-excel-format";
export async function downloadSectionExcel(title:string,datasets:{title:string;rows:unknown[];workbook?:()=>Promise<import("xlsx").WorkBook|undefined>}[],period:SectionPeriod){
 const xlsx=await import("xlsx");const book=xlsx.utils.book_new();const used=new Set<string>();
 function sheetName(title:string){let name=title.replace(/[\\/?*\[\]:]/g," ").slice(0,27)||"Данные";let i=1;while(used.has(name))name=title.slice(0,24)+` ${i++}`;used.add(name);return name;}
 for(const dataset of datasets){
  if(dataset.workbook){const source=await dataset.workbook();if(source)for(const key of source.SheetNames)xlsx.utils.book_append_sheet(book,source.Sheets[key],sheetName(dataset.title+" "+key));continue;}
  let name=dataset.title.replace(/[\\/?*\[\]:]/g," ").slice(0,27)||"Данные";let i=1;while(used.has(name))name=dataset.title.slice(0,24)+` ${i++}`;used.add(name);
  const sheet=xlsx.utils.json_to_sheet(excelRows(dataset.rows,{drivers:cachedJson<any[]>("drivers"),cars:cachedJson<any[]>("cars"),contracts:cachedJson<any[]>("contracts")}));sheet["!cols"]=Array.from({length:30},()=>({wch:24}));xlsx.utils.book_append_sheet(book,sheet,name);
 }
 xlsx.writeFile(book,`${title.replace(/[\\/:*?"<>|]/g," ")}_${period.from||"все"}_${period.to||"даты"}.xlsx`);
}
