import test from 'node:test';
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {normalizeContractCity,inferContractCity,completeContractPrintTemplates,DEFAULT_CONTRACT_PRINT_TEMPLATES,requiredContractPrintFields,type PrintNode,withTerminationAmounts,moneyInRussian} from '@gopark/contracts';
import {fixturePrintValues} from './contract-print.fixture.js';
import {printNodeText,renderContractPdf} from './contract-pdf.js';
import {validatePrintTemplates} from './contract-templates.service.js';
test('city is a required single-line value; the optional city prefix is not printed twice',()=>{
 for(const [value,expected] of [['  Каракол  ','Каракол'],['г. Бишкек','Бишкек'],['г.Каракол','Каракол'],['город Чолпон-Ата','Чолпон-Ата'],['Ош','Ош']])assert.equal(normalizeContractCity(value),expected);
 for(const value of ['', '   ',null,undefined,123,'123','Ош\nБишкек','<script>','а'.repeat(101)])assert.throws(()=>normalizeContractCity(value),/место составления/);
});
test('every document prints the selected city without changing the seller legal address',()=>{
 const values={...fixturePrintValues(),contractCity:'Каракол',sellerAddress:'г. Бишкек, тестовый юридический адрес'};
 for(const document of DEFAULT_CONTRACT_PRINT_TEMPLATES.documents){
  const set={...DEFAULT_CONTRACT_PRINT_TEMPLATES,documents:[document]};assert.ok(requiredContractPrintFields(set,false).includes('contractCity'),document.id);
  const text=document.pages.map(page=>printNodeText(page,values)).join('\n');assert.ok(text.includes('г. Каракол'),document.id);assert.ok(!text.includes('г. г.'));
 }
 assert.equal(values.sellerAddress,'г. Бишкек, тестовый юридический адрес');
});
test('legacy city/date lines upgrade once, retain layout and company text, and allow subsequent editor changes',()=>{
 const legacy=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);delete legacy.cityFieldsVersion;
 function restore(n:PrintNode){for(const c of n.content??[]){if(c.type==='printField'&&c.attrs?.key==='contractCity'){c.type='text';c.text='Бишкек';delete c.attrs;}else restore(c);}}
 for(const d of legacy.documents)for(const p of d.pages)restore(p);
 legacy.documents.find(d=>d.id==='obligations')!.pages[0].content!.splice(1,1);
 const paragraph:PrintNode={type:'paragraph',attrs:{textAlign:'right'},content:[{type:'text',text:'Юридический адрес: г. Бишкек, тестовый адрес'}]};legacy.documents[0].pages[0].content!.push(paragraph);
 assert.equal(inferContractCity(legacy),'Бишкек');const upgraded=completeContractPrintTemplates(legacy);assert.equal(upgraded.cityFieldsVersion,1);validatePrintTemplates(upgraded);
 for(const d of upgraded.documents)assert.ok(requiredContractPrintFields({...upgraded,documents:[d]},false).includes('contractCity'));
 assert.deepEqual(upgraded.documents[0].pages[0].content!.at(-1),paragraph);assert.deepEqual(completeContractPrintTemplates(upgraded),upgraded);
 const edited=structuredClone(upgraded);function remove(n:PrintNode){if(n.content)n.content=n.content.filter(c=>!(c.type==='printField'&&c.attrs?.key==='contractCity'));for(const c of n.content??[])remove(c);}
 for(const page of edited.documents[0].pages)remove(page);assert.deepEqual(completeContractPrintTemplates(edited).documents[0],edited.documents[0]);
});
test('a city/date header remains a clean A4 PDF with the selected city',async()=>{
 const values=withTerminationAmounts({...fixturePrintValues(),contractCity:'Каракол',terminationDate:'2026-12-04',terminationNumber:'42',terminationReason:'По соглашению сторон',terminationPaymentDebt:'0',terminationRepairDebt:'0',terminationFineDebt:'0',terminationPaymentDueDate:'2026-12-31',terminationReturnDate:'2026-12-31'},moneyInRussian);const pdf=await renderContractPdf(DEFAULT_CONTRACT_PRINT_TEMPLATES,values);assert.equal(pdf.subarray(0,5).toString(),'%PDF-');
 if(process.env.CONTRACT_CITY_SAMPLE_PATH)await writeFile(process.env.CONTRACT_CITY_SAMPLE_PATH,pdf);
});
