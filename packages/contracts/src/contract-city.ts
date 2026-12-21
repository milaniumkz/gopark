import type {ContractPrintTemplate,ContractPrintTemplateSet,PrintNode} from './contract-print.js';
export function normalizeContractCity(value:unknown):string{
 if(typeof value!=='string'||/[\u0000-\u001f\u007f<>]/u.test(value))throw Error('Укажите корректное место составления договора');
 const city=value.trim().replace(/^(?:город\s+|г(?:\.|\s)\s*)/iu,'').replace(/\s+/g,' ');
 if(!city||city.length>100||!/\p{L}/u.test(city))throw Error('Укажите место составления договора: название города, не более 100 символов');
 return city;
}
const dates=new Set(['signedDate','contractDate','terminationDate']);
function printedCity(n:PrintNode):string|null{
 if(n.type!=='paragraph')return null;const nodes=n.content??[];const i=nodes.findIndex(c=>c.type==='printField'&&dates.has(String(c.attrs?.key)));
 if(i<1||nodes.slice(0,i).some(c=>c.type!=='text'))return null;
 const text=nodes.slice(0,i).map(c=>c.text??'').join('').trim();const match=/^г\.\s*(.+)$/u.exec(text);return match?.[1]?.trim()??null;
}
export function inferContractCity(set?:ContractPrintTemplateSet):string|null{
 let result:string|null=null;function visit(n:PrintNode){result??=printedCity(n);for(const c of n.content??[])visit(c);}
 for(const d of set?.documents??[])for(const p of d.pages)visit(p);return result;
}
/** Upgrade the place/date line once; never alter company addresses or arbitrary legal text. */
export function upgradeContractCityTemplate(document:ContractPrintTemplate){
 let hasCity=false;
 function visit(n:PrintNode){
  if(n.type==='printField'&&n.attrs?.key==='contractCity')hasCity=true;
  const oldCity=printedCity(n);
  if(oldCity){const nodes=n.content!,i=nodes.findIndex(c=>c.type==='printField'&&dates.has(String(c.attrs?.key)));const marks=nodes[0].marks;n.content=[{type:'text',text:'г. ',marks},{type:'printField',attrs:{key:'contractCity'},marks},{type:'text',text:'                                      '},...nodes.slice(i)];hasCity=true;}
  for(const c of n.content??[])visit(c);
 }
 for(const page of document.pages)visit(page);
 if(!hasCity&&document.pages[0]?.content)document.pages[0].content.splice(1,0,{type:'paragraph',content:[{type:'text',text:'г. '},{type:'printField',attrs:{key:'contractCity'}},{type:'text',text:'                                      '},{type:'printField',attrs:{key:'signedDate'}}]});
}
