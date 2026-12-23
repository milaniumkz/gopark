import PDFDocument from "pdfkit";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { isOptionalContractPrintField, type ContractPrintTemplateSet, type ContractPrintValues, type PrintNode } from "@gopark/contracts";

type Run={text:string;bold:boolean;italic:boolean;underline?:boolean;strike?:boolean;size?:number;color?:string;background?:string;family?:string};
type Line={runs:Run[];height:number;width:number;last:boolean;align:string;offset?:number;availableWidth?:number};
export function printNodeText(node:PrintNode,values:ContractPrintValues):string {
  if(node.type==="printField"){
    const key=node.attrs?.key as keyof ContractPrintValues;const value=values[key]||(isOptionalContractPrintField(key)?"—":"");
    return key.endsWith("Date")&&/^\d{4}-\d{2}-\d{2}$/.test(value)?value.split("-").reverse().join("."):value;
  }
  if(node.type==="text")return node.text??"";
  if(node.type==="hardBreak")return "\n";
  return (node.content??[]).map(n=>printNodeText(n,values)).join(["doc","tableCell","tableHeader"].includes(node.type)?"\n":"");
}
export async function renderContractPdf(templates:ContractPrintTemplateSet, values:ContractPrintValues,options:{preliminary?:boolean}={}):Promise<Buffer>{
  const fontDir=[resolve(process.cwd(),"apps/api/assets/fonts"),resolve(process.cwd(),"assets/fonts")].find(p=>existsSync(resolve(p,"DejaVuSerif.ttf")));
  if(!fontDir)throw new Error("Не найден шрифт печатных документов");
  const twoCentimeters=2*72/2.54,top=40,right=40;
  const doc=new PDFDocument({size:"A4",margins:{top,right,bottom:twoCentimeters,left:twoCentimeters},autoFirstPage:false,bufferPages:true,info:{Title:options.preliminary?"Предварительный экземпляр договора — без номера":`Документы по договору № ${values.contractNumber}`,Author:values.representativeName,Creator:"GoPark CRM"}});
  for(const [name,file]of Object.entries({regular:"DejaVuSerif.ttf",bold:"DejaVuSerif-Bold.ttf",italic:"DejaVuSerif-Italic.ttf",boldItalic:"DejaVuSerif-BoldItalic.ttf",sans:"DejaVuSans.ttf",sansBold:"DejaVuSans-Bold.ttf",sansItalic:"DejaVuSans-Oblique.ttf",sansBoldItalic:"DejaVuSans-BoldOblique.ttf"}))doc.registerFont(name,resolve(fontDir,file));
  const chunks:Buffer[]=[];
  const output=new Promise<Buffer>((done,fail)=>{doc.on("data",c=>chunks.push(c));doc.on("end",()=>done(Buffer.concat(chunks)));doc.on("error",fail);});
  const margin=twoCentimeters,width=595.28-margin-right,bottom=841.89-twoCentimeters;
  function runs(n:PrintNode):Run[]{
    if(["text","printField","hardBreak"].includes(n.type))return[{text:printNodeText(n,values),bold:!!n.marks?.some(m=>m.type==="bold"),italic:!!n.marks?.some(m=>m.type==="italic"),underline:n.marks?.some(m=>m.type==="underline"),strike:n.marks?.some(m=>m.type==="strike"),size:Number(n.marks?.find(m=>m.type==="textStyle")?.attrs?.fontSize)||undefined,color:String(n.marks?.find(m=>m.type==="textStyle")?.attrs?.color??"#000000"),family:n.marks?.find(m=>m.type==="textStyle")?.attrs?.fontFamily as string|undefined,background:n.marks?.find(m=>m.type==="textStyle")?.attrs?.backgroundColor as string|undefined}];
    return(n.content??[]).flatMap(runs);
  }
  function font(bold:boolean,italic:boolean,family?:string){if(family==="DejaVu Sans")return bold?(italic?"sansBoldItalic":"sansBold"):(italic?"sansItalic":"sans");return bold?(italic?"boldItalic":"bold"):(italic?"italic":"regular");}
  function placeAndDate(n:PrintNode):{place:PrintNode;date:PrintNode}|null{
    if(n.type!=="paragraph")return null;
    const nodes=n.content??[];
    const index=nodes.findIndex(child=>child.type==="printField"&&["signedDate","contractDate","terminationDate"].includes(String(child.attrs?.key)));
    if(index<1||nodes.slice(index+1).some(child=>printNodeText(child,values).trim()))return null;
    const placeText=nodes.slice(0,index).map(child=>printNodeText(child,values)).join("").trim();
    if(!/^г\.\s*\S/u.test(placeText)||nodes.slice(0,index).some(child=>child.type==="printField"&&child.attrs?.key!=="contractCity"))return null;
    const placeNodes=nodes.slice(0,index).map((child,i)=>i===index-1&&child.type==="text"?{...child,text:(child.text??"").trimEnd()}:child);
    return {
      place:{...n,attrs:{...n.attrs,textAlign:"left"},content:placeNodes},
      date:{...n,attrs:{...n.attrs,textAlign:"right"},content:[nodes[index]!]}
    };
  }
  function runWidth(r:Run){doc.font(font(r.bold,r.italic,r.family)).fontSize(r.size??10);return doc.widthOfString(r.text);}
  function layout(n:PrintNode,w:number,size=10,forceBold=false):Line[]{
    const title=n.type==="heading",level=Number(n.attrs?.level??2),defaultSize=title?size+(level===1?2:level===2?.5:0):size;
    const align=String(n.attrs?.textAlign??(title&&level===1?"center":"left"));
    const spacing=Number(n.attrs?.lineHeight??1.1);
    const lines:Line[]=[];let current:Run[]=[],used=0;
    function flush(last=false){
      while(current.length&&/^\s+$/.test(current.at(-1)!.text)){used-=runWidth(current.pop()!);}
      const fs=Math.max(defaultSize,...current.map(r=>r.size??defaultSize));
      doc.font("regular").fontSize(fs);
      lines.push({runs:current,width:Math.max(0,used),height:doc.currentLineHeight(true)*spacing,last,align});current=[];used=0;
    }
    for(const source of runs(n)){
      const styled={...source,bold:title||forceBold||source.bold,size:source.size??defaultSize};
      for(const token of source.text.split(/(\n|[^\S\n]+|[^\s]+)/u).filter(Boolean)){
        if(token==="\n"){flush(true);continue;}
        const r={...styled,text:token};const rw=runWidth(r);
        if(/^\s+$/.test(token)){if(current.length){current.push(r);used+=rw;}continue;}
        if(used+rw>w&&current.length)flush();
        if(rw<=w){current.push(r);used+=rw;}
        else for(const character of token){const part={...styled,text:character},pw=runWidth(part);if(used+pw>w&&current.length)flush();current.push(part);used+=pw;}
      }
    }
    if(current.length||!lines.length)flush(true);else lines[lines.length-1]!.last=true;
    return lines;
  }
  function drawLine(line:Line,x:number,w:number,y:number){
    x+=line.offset??0;w=line.availableWidth??w;
    let cursor=x+(line.align==="right"?w-line.width:line.align==="center"?(w-line.width)/2:0);
    const spaces=line.runs.filter(r=>/^\s+$/.test(r.text)).length;
    const extra=line.align==="justify"&&!line.last&&spaces?(w-line.width)/spaces:0;
    const maxSize=Math.max(1,...line.runs.map(r=>r.size??10));
    for(const r of line.runs){
      const rw=runWidth(r),offset=(maxSize-(r.size??10))*.9;
      if(r.background){doc.save().fillColor(r.background).rect(cursor,y,rw,line.height).fill().restore();}
      doc.font(font(r.bold,r.italic,r.family)).fontSize(r.size??10).fillColor(r.color??"#000000");
      doc.text(r.text,cursor,y+offset,{lineBreak:false});
      // PDFKit's unwrapped-text path has no measured width for decorations.
      // Draw them from the same run metrics used by the line layout.
      if(r.underline||r.strike){doc.save().strokeColor(r.color??"#000000").lineWidth(Math.max(.5,(r.size??10)/14));for(const baseline of [r.underline?y+offset+doc.currentLineHeight()-.6:null,r.strike?y+offset+(r.size??10)*.65:null])if(baseline!==null)doc.moveTo(cursor,baseline).lineTo(cursor+rw,baseline).stroke();doc.restore();}
      cursor+=rw+(/^\s+$/.test(r.text)?extra:0);
    }
    doc.fillColor("#000000");doc.x=margin;doc.y=y+line.height;
  }
  function paragraph(n:PrintNode,x=margin,w=width,size=10,forceBold=false){
    if(n.attrs?.pageBreakBefore&&doc.y>top+.1)doc.addPage();
    const fraction=Number(n.attrs?.blockWidth??100)/100,indent=Math.min(Number(n.attrs?.indent??0),Math.max(0,w*fraction-48));
    x+=w*(1-fraction)+indent;w=w*fraction-indent;
    const line=placeAndDate(n);
    if(line){
      doc.font("regular").fontSize(size);const dateWidth=doc.widthOfString(printNodeText(line.date,values));
      const leftWidth=Math.max(w-dateWidth-16,w/2);
      const left={...line.place,attrs:{...line.place.attrs,blockWidth:100,indent:0,pageBreakBefore:false}},right={...line.date,attrs:{...line.date.attrs,blockWidth:100,indent:0,pageBreakBefore:false}};
      const height=Math.max(...[layout(left,leftWidth),layout(right,w)].map(ls=>ls.reduce((h,l)=>h+l.height,0)));
      if(doc.y+height>bottom)doc.addPage();const y=doc.y;
      paragraph(left,x,leftWidth,size,forceBold);const placeBottom=doc.y;doc.y=y;paragraph(right,x,w,size,forceBold);doc.y=Math.max(placeBottom,doc.y);doc.x=margin;return;
    }
    const lines=layout(n,w,size,forceBold);
    // Split long paragraphs naturally instead of moving the entire block to the next sheet.
    if(n.type==="heading"&&doc.y+lines.reduce((h,l)=>h+l.height,0)+16>bottom&&doc.y>top)doc.addPage();
    for(const line of lines){if(doc.y+line.height>bottom)doc.addPage();drawLine(line,x,w,doc.y);}
    doc.y+=Number(n.attrs?.spaceAfter??(n.type==="heading"?4:3));
  }
  function cellLines(n:PrintNode,w:number):Line[]{
    return(n.content??[]).flatMap(child=>{
      if(child.type==="bulletList"||child.type==="orderedList")return(child.content??[]).flatMap((li,i)=>(li.content??[]).flatMap((p,j)=>layout({...p,content:[{type:"text",text:j===0?(child.type==="bulletList"?"• ":`${i+Number(child.attrs?.start??1)}. `):""},...(p.content??[])]},w,9)));
      const fraction=Number(child.attrs?.blockWidth??100)/100,indent=Math.min(Number(child.attrs?.indent??0),Math.max(0,w*fraction-48)),available=Math.max(Math.min(48,w),w*fraction-indent);
      const result=layout(child,available,9,n.type==="tableHeader").map(line=>({...line,offset:w-available,availableWidth:available}));if(result.length)result[result.length-1]!.height+=Number(child.attrs?.spaceAfter??2);return result;
    });
  }
  function table(n:PrintNode){
    const pad=5;
    for(const row of n.content??[]){
      const cells=row.content??[];if(!cells.length)continue;const cw=width/cells.length;
      const pending=cells.map(c=>cellLines(c,cw-2*pad));
      while(pending.some(lines=>lines.length)){
        const minHeight=Math.max(...pending.map(ls=>ls[0]?.height??0))+pad*2;
        if(doc.y+minHeight>bottom)doc.addPage();
        const y=doc.y,available=bottom-y-pad*2;
        const portions=pending.map(ls=>{const slice:Line[]=[];let h=0;while(ls.length&&h+ls[0]!.height<=available){const l=ls.shift()!;slice.push(l);h+=l.height;}return slice;});
        const h=Math.max(...portions.map(ls=>ls.reduce((v,l)=>v+l.height,0)))+pad*2;
        portions.forEach((lines,i)=>{doc.rect(margin+i*cw,y,cw,h).lineWidth(.6).stroke();let cursor=y+pad;for(const line of lines){drawLine(line,margin+i*cw+pad,cw-2*pad,cursor);cursor+=line.height;}});
        doc.x=margin;doc.y=y+h;
        if(pending.some(ls=>ls.length))doc.addPage();
      }
    }
    doc.y+=5;
  }
  function block(n:PrintNode,indent=0){
    if(n.type==="table"){table(n);return;}
    if(n.type==="bulletList"||n.type==="orderedList"){
      (n.content??[]).forEach((li,i)=>(li.content??[]).forEach((c,j)=>{
        const prefix=j===0?(n.type==="bulletList"?"• ":`${i+Number(n.attrs?.start??1)}. `):"";
        if(c.type==="paragraph")paragraph({...c,content:[{type:"text",text:prefix},...(c.content??[])]},margin+indent+12,width-indent-12);
        else block(c,indent+12);
      }));return;
    }
    paragraph(n,margin+indent,width-indent);
  }
  try{
    for(const template of templates.documents){doc.addPage();for(const [index,page] of template.pages.entries()){if(index>0&&page.attrs?.pageBreakBefore&&doc.y>top+.1)doc.addPage();for(const n of page.content??[])block(n);}}
    const range=doc.bufferedPageRange();
    for(let i=range.start;i<range.start+range.count;i++){
      doc.switchToPage(i);const oldBottom=doc.page.margins.bottom;doc.page.margins.bottom=0;doc.font("regular").fontSize(8).fillColor("#555555").text(`${i+1} / ${range.count}`,40,815,{width:515,align:"right",lineBreak:false});if(options.preliminary)doc.font("regular").fontSize(7).fillColor("#000000").text("Предварительный экземпляр. Договор не сохранён, номер не присвоен.",margin,815,{width:430,align:"left",lineBreak:false});doc.page.margins.bottom=oldBottom;
    }
    doc.end();
    return await output;
  }catch(e){doc.emit("error",e);doc.end();await output.catch(()=>undefined);throw e;}
}
