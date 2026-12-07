import { fixturePrintValues } from "./contract-print.fixture.js";
import test from "node:test";
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { CONTRACT_PRINT_FIELDS, DEFAULT_CONTRACT_PRINT_TEMPLATES, type ContractPrintValues } from "@gopark/contracts";
import { printFieldCounts, validatePrintTemplates } from "./contract-templates.service.js";
import { printNodeText, renderContractPdf } from "./contract-pdf.js";
import { validatePrintValues } from "./contract-print.service.js";


test("editable legal text preserves all substitution fields, rejects unknown fields and unsafe structure",()=>{
  const original=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);validatePrintTemplates(original);
  const draft=structuredClone(original);draft.documents[0].pages[0].content!.push({type:"paragraph",content:[{type:"text",text:"Добавленный пункт договора."}]});validatePrintTemplates(draft);
  const missing=structuredClone(original);missing.documents[0].pages[0].content=missing.documents[0].pages[0].content!.slice(1);assert.throws(()=>validatePrintTemplates(missing),/подставляемое поле/);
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
test("clean PDF has eighteen A4 text pages and no scanned image objects",async()=>{
  const pdf=await renderContractPdf(DEFAULT_CONTRACT_PRINT_TEMPLATES,fixturePrintValues());
  if(process.env.CONTRACT_PRINT_SAMPLE_PATH)await writeFile(process.env.CONTRACT_PRINT_SAMPLE_PATH,pdf);
  assert.equal(pdf.subarray(0,5).toString(),"%PDF-");
  assert.equal((pdf.toString("latin1").match(/\/Type \/Page\b/g)??[]).length,18);
  assert.ok(!pdf.toString("latin1").includes("/Subtype /Image"));
  assert.ok(pdf.length>20_000);
  if(process.env.CONTRACT_PRINT_SAMPLE_PATH)await writeFile(process.env.CONTRACT_PRINT_SAMPLE_PATH,pdf);
});
