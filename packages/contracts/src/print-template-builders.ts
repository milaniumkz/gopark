import type { PrintNode } from "./contract-print.js";
export function printInline(text:string):PrintNode[]{return text.split(/(\{\{\w+\}\})/).filter(Boolean).map(part=>/^\{\{/.test(part)?{type:"printField",attrs:{key:part.slice(2,-2)}}:{type:"text",text:part});}
export function printParagraph(text:string):PrintNode{return{type:"paragraph",content:printInline(text)};}
export function printHeading(text:string,level=2):PrintNode{return{type:"heading",attrs:{level},content:printInline(text)};}
export function printPage(...content:PrintNode[]):PrintNode{return{type:"doc",content};}
export function printSignatures(sellerLabel="Продавец / Партнер",buyerLabel="Покупатель / Водитель"):PrintNode{
 const p=printParagraph,h=printHeading;
 return{type:"table",content:[{type:"tableRow",content:[
 {type:"tableCell",attrs:{colspan:1,rowspan:1},content:[h(sellerLabel,3),p("{{sellerName}}"),p("Юр. адрес: {{sellerAddress}}"),p("ИНН {{sellerInn}}"),p("Регистрационный номер {{sellerRegistration}}"),p("ОКПО {{sellerOkpo}}"),p("В лице представителя: {{representativeName}}"),p("Подпись ____________________"),p("Действующего на основании доверенности № {{authorityNumber}} от {{authorityDate}}") ]},
 {type:"tableCell",attrs:{colspan:1,rowspan:1},content:[h(buyerLabel,3),p("Ф.И.О.: {{driverName}}"),p("ПИН / ИНН: {{driverInn}}"),p("Паспорт (серия и номер): {{driverPassport}}"),p("Выдан: {{driverIssuer}}"),p("Тел.: {{driverPhone}}"),p("Родственник: {{relativeContact}}"),p("Подпись ____________________") ]},
 ]}]};
}
