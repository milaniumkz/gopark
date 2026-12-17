import PDFDocument from "pdfkit";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { isOptionalContractPrintField, type ContractPrintTemplateSet, type ContractPrintValues, type PrintNode } from "@gopark/contracts";

type Run={text:string;bold:boolean;italic:boolean};
export function printNodeText(node:PrintNode,values:ContractPrintValues):string {
  if(node.type==="printField"){
    const key=node.attrs?.key as keyof ContractPrintValues;const value=values[key]||(isOptionalContractPrintField(key)?"—":"");
    return key.endsWith("Date")&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("."):value;
  }
  if(node.type==="text")return node.text??"";
  if(node.type==="hardBreak")return "\n";
  return (node.content??[]).map(n=>printNodeText(n,values)).join(["doc","tableCell","tableHeader"].includes(node.type)?"\n":"");
}
export async function renderContractPdf(templates:ContractPrintTemplateSet, values:ContractPrintValues):Promise<Buffer>{
  const fontDir=[resolve(process.cwd(),"apps/api/assets/fonts"),resolve(process.cwd(),"assets/fonts")].find(p=>existsSync(resolve(p,"DejaVuSerif.ttf")));
  if(!fontDir)throw new Error("Не найден шрифт печатных документов");
  const doc=new PDFDocument({size:"A4",margin:40,autoFirstPage:false,bufferPages:true,info:{Title:`Документы по договору № ${values.contractNumber}`,Author:values.representativeName,Creator:"GoPark CRM"}});
  for(const [name,file]of Object.entries({regular:"DejaVuSerif.ttf",bold:"DejaVuSerif-Bold.ttf",italic:"DejaVuSerif-Italic.ttf",boldItalic:"DejaVuSerif-BoldItalic.ttf"}))doc.registerFont(name,resolve(fontDir,file));
  const chunks:Buffer[]=[];
  const output=new Promise<Buffer>((done,fail)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>done(Buffer.concat(chunks)));doc.on("error",fail);});
  const margin=40,width=515.28,bottom=801.89;
  function runs(n:PrintNode):Run[]{
    if(["text","printField","hardBreak"].includes(n.type))return[{text:printNodeText(n,values),bold:!!n.marks?.some(m=>m.type==="bold"),italic:!!n.marks?.some(m=>m.type==="italic")}];
    return(n.content??[]).flatMap(runs);
  }
  function font(bold:boolean,italic:boolean){return bold?(italic?"boldItalic":"bold"):(italic?"italic":"regular");}
  function placeAndDate(n:PrintNode):{place:PrintNode;date:PrintNode}|null{
    if(n.type!=="paragraph")return null;
    const nodes=n.content??[];
    const index=nodes.findIndex(child=>child.type==="printField"&&["signedDate","contractDate"].includes(String(child.attrs?.key)));
    if(index<1||nodes.slice(index+1).some(child=>printNodeText(child,values).trim()))return null;
    const placeText=nodes.slice(0,index).map(child=>printNodeText(child,values)).join("").trim();
    if(!/^г\.\s*\S/u.test(placeText)||nodes.slice(0,index).some(child=>child.type==="printField"))return null;
    const placeNodes=nodes.slice(0,index).map((child,i)=>i===index-1&&child.type==="text"?{...child,text:(child.text??"").trimEnd()}:child);
    return {
      place:{...n,attrs:{...n.attrs,textAlign:"left"},content:placeNodes},
      date:{...n,attrs:{...n.attrs,textAlign:"right"},content:[nodes[index]!]}
    };
  }
  function paragraph(n:PrintNode,x=margin,w=width,size=10,forceBold=false){
    // Legacy saved templates used spaces to position the date. Lay out both
    // sides independently so proportional fonts and rich-text edits cannot center it.
    const line=placeAndDate(n);
    if(line){
      doc.font("regular").fontSize(size);
      const dateWidth=doc.widthOfString(printNodeText(line.date,values));
      const leftWidth=Math.max(w-dateWidth-16,w/2);
      const height=Math.max(doc.heightOfString(printNodeText(line.place,values),{width:leftWidth,lineGap:1}),doc.heightOfString(printNodeText(line.date,values),{width:w,lineGap:1}));
      if(doc.y+height>bottom)doc.addPage();
      const y=doc.y;
      paragraph(line.place,x,leftWidth,size,forceBold);const placeBottom=doc.y;
      doc.y=y;paragraph(line.date,x,w,size,forceBold);
      doc.y=Math.max(placeBottom,doc.y);doc.x=x;
      return;
    }
    const title=n.type==="heading",level=Number(n.attrs?.level??2);
    const fs=title?size+(level===1?2:level===2?0.5:0):size;
    const text=printNodeText(n,values);
    doc.font(title?"bold":"regular").fontSize(fs);
    const h=doc.heightOfString(text||" ",{width:w,lineGap:1});
    if(doc.y+h+(title?14:0)>bottom && h<bottom-margin)doc.addPage();
    const start=doc.y;
    const parts:Run[]=[];
    for(const r of runs(n)){
      const previous=parts.at(-1);
      if(previous&&previous.bold===r.bold&&previous.italic===r.italic)previous.text+=r.text;
      else parts.push({...r});
    }
    if(!parts.length){doc.y+=fs*.6;return;}
    parts.forEach((r,i)=>{
      doc.font(font(title||forceBold||r.bold,r.italic)).fontSize(fs);
      const options:PDFKit.Mixins.TextOptions={width:w,lineGap:1,continued:i<parts.length-1,align:(n.attrs?.textAlign as "left"|"right"|"center"|"justify")??(title&&level===1?"center":"left")};
      if(i===0)doc.text(r.text,x,start,options);else doc.text(r.text,options);
    });
    doc.y+=title?4:3;
  }
  function table(n:PrintNode){
    const cw=width/2,pad=7,fs=9;
    for(const row of n.content??[]){
      const cells=row.content??[];
      const texts=cells.map(c=>printNodeText(c,values));
      doc.font("regular").fontSize(fs);
      const h=Math.max(...texts.map(t=>doc.heightOfString(t,{width:cw-2*pad,lineGap:1.8})))+2*pad;
      if(h>bottom-margin)throw new Error("Слишком длинный текст в таблице реквизитов. Разделите текст на обычные абзацы.");
      if(doc.y+h>bottom)doc.addPage();
      const y=doc.y;
      texts.forEach((t,i)=>{doc.rect(margin+i*cw,y,cw,h).lineWidth(.6).stroke();doc.font("regular").fontSize(fs).text(t,margin+i*cw+pad,y+pad,{width:cw-2*pad,lineGap:1.8});});
      doc.x=margin;doc.y=y+h+5;
    }
  }
  function block(n:PrintNode,indent=0){
    if(n.type==="table"){table(n);return;}
    if(n.type==="bulletList"||n.type==="orderedList"){
      (n.content??[]).forEach((li,i)=>(li.content??[]).forEach((c,j)=>{
        const prefix=j===0?(n.type==="bulletList"?"• ":`${i+1}. `):"";
        if(c.type==="paragraph")paragraph({...c,content:[{type:"text",text:prefix},...(c.content??[])]},margin+indent+12,width-indent-12);
        else block(c,indent+12);
      }));return;
    }
    paragraph(n,margin+indent,width-indent);
  }
  try{
    for(const template of templates.documents)for(const page of template.pages){doc.addPage();for(const n of page.content??[])block(n);}
    const range=doc.bufferedPageRange();
    for(let i=range.start;i<range.start+range.count;i++){
      doc.switchToPage(i);const oldBottom=doc.page.margins.bottom;doc.page.margins.bottom=0;doc.font("regular").fontSize(8).fillColor("#555555").text(`${i+1} / ${range.count}`,40,815,{width:515,align:"right",lineBreak:false});doc.page.margins.bottom=oldBottom;
    }
    doc.end();
    return await output;
  }catch(e){doc.emit("error",e);doc.end();await output.catch(()=>undefined);throw e;}
}
