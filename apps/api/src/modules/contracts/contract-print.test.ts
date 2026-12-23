import { fixturePrintValues } from "./contract-print.fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { CONTRACT_PRINT_FIELDS, DEFAULT_CONTRACT_PRINT_TEMPLATES as LIBRARY, regularContractTemplates, requiredContractPrintFields, type ContractPrintValues } from "@gopark/contracts";
import { printFieldCounts, validatePrintTemplates } from "./contract-templates.service.js";
import { printNodeText, renderContractPdf } from "./contract-pdf.js";
import { validatePrintValues } from "./contract-print.service.js";

const DEFAULT_CONTRACT_PRINT_TEMPLATES=regularContractTemplates(LIBRARY);

test("editable legal text allows field removal and still rejects unknown fields and unsafe structure",()=>{
  const original=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);validatePrintTemplates(original);
  const draft=structuredClone(original);draft.documents[0].pages[0].content!.push({type:"paragraph",content:[{type:"text",text:"Добавленный пункт договора."}]});validatePrintTemplates(draft);
  const missing=structuredClone(original);missing.documents[0].pages[0].content=missing.documents[0].pages[0].content!.slice(1);assert.doesNotThrow(()=>validatePrintTemplates(missing));
  const unknown=structuredClone(original);unknown.documents[0].pages[0].content!.push({type:"printField",attrs:{key:"userPassword"}});assert.throws(()=>validatePrintTemplates(unknown),/Неизвестное/);
  const unsafe=structuredClone(original);unsafe.documents[0].pages[0].content!.push({type:"script",text:"x"});assert.throws(()=>validatePrintTemplates(unsafe),/структура/);
  assert.equal(original.documents.reduce((n,d)=>n+d.pages.length,0),18);
});
test("creator name is substituted in opening clauses and signatures, missing data blocks print",()=>{
  const values=fixturePrintValues();validatePrintValues(values);
  const counts=DEFAULT_CONTRACT_PRINT_TEMPLATES.documents.map(d=>d.pages.reduce((n,p)=>n+(printFieldCounts(p).representativeName??0),0));
  assert.deepEqual(counts,[2,2,2,2,1]);
  const text=DEFAULT_CONTRACT_PRINT_TEMPLATES.documents.flatMap(d=>d.pages).map(p=>printNodeText(p,values)).join("\n");
  assert.equal(text.split(values.representativeName).length-1,9);
  assert.ok(!/\{\{\w+\}\}/.test(text));assert.ok(text.includes("04.12.2026"));
  assert.throws(()=>validatePrintValues({...values,representativeDocument:" "}),/IDN/);
  assert.throws(()=>validatePrintValues({...values,authorityDate:"2026-02-30"}),/дату/);
});
test("clean PDF flows source sections into A4 text pages without scanned image objects",async()=>{
  const pdf=await renderContractPdf(DEFAULT_CONTRACT_PRINT_TEMPLATES,fixturePrintValues());
  if(process.env.CONTRACT_PRINT_SAMPLE_PATH)await writeFile(process.env.CONTRACT_PRINT_SAMPLE_PATH,pdf);
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  assert.ok((pdf.toString("latin1").match(/\/Type \/Page\b/g)??[]).length<18);
  assert.ok(!pdf.toString("latin1").includes("/Subtype /Image"));
  assert.ok(pdf.length>20_000);
  if(process.env.CONTRACT_PRINT_SAMPLE_PATH)await writeFile(process.env.CONTRACT_PRINT_SAMPLE_PATH,pdf);
});

test("Word-style formatting and paragraph layout reject unsafe values",()=>{
 const draft=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);
 draft.documents[0].pages[0].content!.push({type:"paragraph",attrs:{blockWidth:50,textAlign:"right",indent:18,lineHeight:1.5,spaceAfter:6,pageBreakBefore:true},content:[{type:"text",text:"Справа",marks:[{type:"underline"},{type:"strike"},{type:"textStyle",attrs:{fontFamily:"DejaVu Sans",fontSize:14,color:"#123456",backgroundColor:"#fff29a"}}]}]});
 assert.doesNotThrow(()=>validatePrintTemplates(draft));
 for(const attrs of [{fontSize:500},{color:"red;script"},{fontFamily:"../private"},{backgroundColor:"url(http://x)"}]){
  const bad=structuredClone(draft);bad.documents[0].pages[0].content!.at(-1)!.content![0]!.marks=[{type:"textStyle",attrs}];assert.throws(()=>validatePrintTemplates(bad),/шрифта/);
 }
 for(const attrs of [{blockWidth:0},{lineHeight:NaN},{spaceAfter:500},{indent:-10},{pageBreakBefore:"yes"}]){const bad=structuredClone(draft);bad.documents[0].pages[0].content!.at(-1)!.attrs=attrs;assert.throws(()=>validatePrintTemplates(bad),/абзаца|разрыв/);}
});

test("continuous source sections, explicit page breaks and split table rows retain all text",async()=>{
 const templates=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);templates.documents=templates.documents.filter(d=>d.id==="handover");
 const compact=await renderContractPdf(templates,fixturePrintValues());assert.equal((compact.toString("latin1").match(/\/Type \/Page\b/g)??[]).length,1);
 const manual=structuredClone(templates);manual.documents[0].pages[1].attrs={pageBreakBefore:true};const split=await renderContractPdf(manual,fixturePrintValues());assert.equal((split.toString("latin1").match(/\/Type \/Page\b/g)??[]).length,2);
 const large=structuredClone(templates);large.documents[0].pages=[{type:"doc",content:[{type:"table",content:[{type:"tableRow",content:[{type:"tableCell",content:[{type:"paragraph",content:[{type:"text",text:"Длинная строка таблицы. ".repeat(700),marks:[{type:"bold"},{type:"underline"},{type:"strike"},{type:"textStyle",attrs:{fontSize:12,fontFamily:"DejaVu Sans",color:"#123456"}}]}]}]},{type:"tableCell",content:[{type:"paragraph",content:[{type:"text",text:"Соседняя ячейка"}]}]}]}]}]}];
 const long=await renderContractPdf(large,fixturePrintValues());assert.ok((long.toString("latin1").match(/\/Type \/Page\b/g)??[]).length>2);if(process.env.CONTRACT_PRINT_SAMPLE_PATH)await writeFile('/tmp/editor-long-table.pdf',long);
});

test("supplement title can omit its number and insert any known field without restoring removed tokens",async()=>{
 const draft=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);const supplement=draft.documents.find(d=>d.id==="supplement")!;
 supplement.pages[0].content![0]={type:"heading",attrs:{level:1},content:[{type:"text",text:"ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ"}]};
 assert.doesNotThrow(()=>validatePrintTemplates(draft));assert.ok(!requiredContractPrintFields(draft).includes("supplementNumber"));
 const values=fixturePrintValues();delete (values as Partial<ContractPrintValues>).supplementNumber;assert.doesNotThrow(()=>validatePrintValues(values,draft));
 assert.equal(printNodeText(supplement.pages[0].content![0]!,values),"ДОПОЛНИТЕЛЬНОЕ СОГЛАШЕНИЕ");
 supplement.pages[0].content!.push({type:"paragraph",content:[{type:"printField",attrs:{key:"vehicleVin"}},{type:"text",text:" / "},{type:"printField",attrs:{key:"signedDate"}}]});
 assert.doesNotThrow(()=>validatePrintTemplates(draft));assert.equal(printNodeText(supplement.pages[0].content!.at(-1)!,values),`${values.vehicleVin} / 04.12.2026`);
 const pdf=await renderContractPdf({...draft,documents:[supplement]},values);assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
 if(process.env.CONTRACT_PRINT_SAMPLE_PATH)await writeFile("/tmp/fields-supplement.pdf",pdf);
});

test("preliminary PDF keeps pagination, marks its metadata and never marks the final packet",async()=>{
  const values={...fixturePrintValues(),contractNumber:"________",supplementNumber:"________"};
  const final=await renderContractPdf(DEFAULT_CONTRACT_PRINT_TEMPLATES,values);
  const preliminary=await renderContractPdf(DEFAULT_CONTRACT_PRINT_TEMPLATES,values,{preliminary:true});
  const pages=(pdf:Buffer)=>(pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)??[]).length;
  assert.equal(pages(preliminary),pages(final),"preliminary footer must not add blank pages or move legal text");
  const marker=Buffer.from("\ufeffПредварительный экземпляр договора — без номера","utf16le").swap16();
  assert.ok(preliminary.includes(marker),"preliminary copy is clearly marked in PDF metadata");
  assert.ok(!final.includes(marker),"regular documents keep their normal title");
  if(process.env.CONTRACT_PRELIMINARY_SAMPLE_PATH)await writeFile(process.env.CONTRACT_PRELIMINARY_SAMPLE_PATH,preliminary);
});
