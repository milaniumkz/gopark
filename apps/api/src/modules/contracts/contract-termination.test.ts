import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {DEFAULT_CONTRACT_PRINT_TEMPLATES,completeContractPrintTemplates,regularContractTemplates,terminationAmount,withTerminationAmounts,moneyInRussian} from '@gopark/contracts';
import {fixturePrintValues} from './contract-print.fixture.js';
import {normalizeTerminationValues} from './contract-termination.service.js';
import {printNodeText,renderContractPdf} from './contract-pdf.js';
import {validatePrintTemplates} from './contract-templates.service.js';
const templates={...DEFAULT_CONTRACT_PRINT_TEMPLATES,documents:DEFAULT_CONTRACT_PRINT_TEMPLATES.documents.filter(d=>d.id==='termination')};
const values=()=>withTerminationAmounts({...fixturePrintValues(),terminationNumber:'42',terminationDate:'2026-12-18',terminationReason:'По соглашению сторон',terminationPaymentDebt:'10800',terminationRepairDebt:'25000.50',terminationFineDebt:'0',terminationPaymentDueDate:'2026-12-31',terminationReturnDate:'2026-12-31'},moneyInRussian);
test('termination arithmetic uses cents, rejects invalid amounts and calculates all words',()=>{
 assert.equal(terminationAmount('1 234,56'),123456);assert.equal(terminationAmount('0'),0);
 for(const value of ['', '-1','12.345','NaN','Infinity','1e3','0x10'])assert.equal(terminationAmount(value),null);
 assert.equal(values().terminationTotalDebt,'35800.50');assert.equal(values().terminationFineDebtWords,'ноль сомов');
 assert.equal(withTerminationAmounts({...values(),terminationRepairDebt:''},moneyInRussian).terminationTotalDebt,'');
 assert.equal(withTerminationAmounts({...values(),terminationRepairDebt:'999999999999.99'},moneyInRussian).terminationTotalDebt,'');
 assert.throws(()=>normalizeTerminationValues(values(),{terminationRepairDebt:'999999999999.99'},templates),/превышает/);
});
test('termination validation protects original facts and recomputes forged totals',()=>{
 const base=values(),saved=normalizeTerminationValues(base,{...base,contractNumber:'forged',representativeName:'forged',currentUserName:'forged',terminationTotalDebt:'1',terminationTotalDebtWords:'forged',terminationFineDebt:'100,25'},templates);
 assert.equal(saved.currentUserName,base.currentUserName);assert.equal(saved.contractNumber,base.contractNumber);assert.equal(saved.representativeName,base.representativeName);assert.equal(saved.terminationTotalDebt,'35900.75');assert.notEqual(saved.terminationTotalDebtWords,'forged');
 assert.throws(()=>normalizeTerminationValues(base,{terminationReturnDate:'2026-02-30'},templates),/дат/);
 assert.throws(()=>normalizeTerminationValues(base,{terminationPaymentDueDate:'2026-12-17'},templates),/раньше/);
 assert.throws(()=>normalizeTerminationValues(base,{terminationRepairDebt:''},templates),/сумму/);
});
test('termination is an editable sixth library document, separate from the five document purchase packet',()=>{
 assert.equal(regularContractTemplates(DEFAULT_CONTRACT_PRINT_TEMPLATES).documents.length,5);assert.equal(DEFAULT_CONTRACT_PRINT_TEMPLATES.documents.length,6);
 const edited=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);edited.documents.find(d=>d.id==='termination')!.pages[0].content!.unshift({type:'paragraph',attrs:{textAlign:'right'},content:[{type:'text',text:'Новая редакция'},{type:'printField',attrs:{key:'terminationReturnDate'}}]});assert.doesNotThrow(()=>validatePrintTemplates(edited));
 const legacy=regularContractTemplates(edited);assert.doesNotThrow(()=>validatePrintTemplates(legacy));
 const unknown=structuredClone(legacy);unknown.documents.push({...templates.documents[0],id:'unknown' as any});assert.throws(()=>validatePrintTemplates(unknown),/Неизвестный/);
});
test('termination renders every clause as clean selectable PDF text without raw placeholders',async()=>{
 const normalized=normalizeTerminationValues(values(),values(),templates);const text=templates.documents.flatMap(d=>d.pages).map(p=>printNodeText(p,normalized)).join('\n');
 for(const clause of ['1.1.','2.1.1.','2.1.2.','2.1.3.','2.2.','2.3.','2.4.','3.1.','3.2.','3.3.','3.4.','4.1.','4.2.','4.3.','ПРОДАВЕЦ','ПОКУПАТЕЛЬ'])assert.ok(text.includes(clause),clause);
 assert.ok(text.includes(normalized.driverName));assert.ok(text.includes('31.12.2026'));assert.ok(!text.includes('{{'));
 const pdf=await renderContractPdf(templates,normalized);assert.equal(pdf.subarray(0,5).toString(),'%PDF-');assert.ok(!pdf.toString('latin1').includes('/Subtype /Image'));
 if(process.env.TERMINATION_PRINT_SAMPLE_PATH)await writeFile(process.env.TERMINATION_PRINT_SAMPLE_PATH,pdf);
});

test('the termination template uses the forming employee in both representative positions',()=>{
 const input={...values(),representativeName:'Создатель Исходного Договора',currentUserName:'Оформляющий Расторжение Сотрудник'};
 const text=templates.documents.flatMap(d=>d.pages).map(page=>printNodeText(page,input)).join('\n');
 assert.equal(text.split(input.currentUserName).length-1,2);assert.ok(!text.includes(input.representativeName));
});

test('legacy termination placeholders use the current employee without rewriting ordinary contract representatives',()=>{
 const draft=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);const document=draft.documents.find(d=>d.id==='termination')!;
 function legacy(n:any){if(n.type==='printField'&&n.attrs?.key==='currentUserName')n.attrs.key='representativeName';for(const c of n.content??[])legacy(c);}
 document.pages.forEach(legacy);const ordinary=structuredClone(draft.documents.find(d=>d.id==='purchase'));
 const upgraded=completeContractPrintTemplates(draft);assert.deepEqual(upgraded.documents.find(d=>d.id==='purchase'),ordinary);
 const text=upgraded.documents.find(d=>d.id==='termination')!.pages.map(p=>printNodeText(p,{...values(),representativeName:'Исходный создатель',currentUserName:'Текущий сотрудник'})).join('\n');
 assert.equal(text.split('Текущий сотрудник').length-1,2);assert.ok(!text.includes('Исходный создатель'));
});
