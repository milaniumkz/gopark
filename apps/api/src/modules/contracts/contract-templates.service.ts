import { BadRequestException, ConflictException, Injectable, OnModuleDestroy } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { completeContractPrintTemplates, CONTRACT_PRINT_FIELDS, DEFAULT_CONTRACT_PRINT_TEMPLATES, type ContractPrintTemplateSet, type PrintNode } from "@gopark/contracts";
import { PrismaService } from "../../infrastructure/prisma/prisma.service.js";

export function printFieldCounts(node: PrintNode, counts: Record<string,number> = {}): Record<string,number> {
  if(node.type==="printField") { const k=String(node.attrs?.key); counts[k]=(counts[k]??0)+1; }
  for(const child of node.content??[]) printFieldCounts(child,counts);
  return counts;
}
export function validatePrintTemplates(input: unknown): asserts input is ContractPrintTemplateSet {
  if(!input || typeof input!=="object" || JSON.stringify(input).length>350_000) throw new BadRequestException("Некорректный размер шаблона");
  const set=input as ContractPrintTemplateSet;
  if(typeof set.revision!=="string" || !Array.isArray(set.documents) || set.documents.length!==DEFAULT_CONTRACT_PRINT_TEMPLATES.documents.length) throw new BadRequestException("Сохраните полный набор шаблонов документов");
  let nodes=0;
  const allowed=new Set(["doc","paragraph","heading","text","printField","hardBreak","bulletList","orderedList","listItem","table","tableRow","tableCell","tableHeader"]);
  function visit(n: PrintNode, depth=0) {
    if(!n || typeof n!=="object" || depth>12 || ++nodes>7000 || !allowed.has(n.type)) throw new BadRequestException("Недопустимая структура текста");
    if(n.text!==undefined && (typeof n.text!=="string" || n.text.length>20_000)) throw new BadRequestException("Слишком длинный текст");
    if(n.type==="printField" && !Object.hasOwn(CONTRACT_PRINT_FIELDS,String(n.attrs?.key))) throw new BadRequestException("Неизвестное подставляемое поле");
    if(n.type==="heading" && ![1,2,3].includes(Number(n.attrs?.level))) throw new BadRequestException("Недопустимый заголовок");
    if(n.attrs?.textAlign && !["left","center","right","justify"].includes(String(n.attrs.textAlign))) throw new BadRequestException("Недопустимое выравнивание");
    if(n.marks && (!Array.isArray(n.marks) || n.marks.some(m=>!["bold","italic"].includes(m.type)))) throw new BadRequestException("Недопустимый формат текста");
    if(n.content!==undefined && !Array.isArray(n.content)) throw new BadRequestException("Некорректный текст");
    for(const c of n.content??[])visit(c,depth+1);
    const children=n.content??[];
    if(["paragraph","heading"].includes(n.type)&&children.some(c=>!["text","printField","hardBreak"].includes(c.type)))throw new BadRequestException("Некорректный абзац");
    if(["text","printField","hardBreak"].includes(n.type)&&children.length)throw new BadRequestException("Некорректное поле текста");
    if(["bulletList","orderedList"].includes(n.type)&&children.some(c=>c.type!=="listItem"))throw new BadRequestException("Некорректный список");
    if(["listItem","tableCell","tableHeader"].includes(n.type)&&children.some(c=>!["paragraph","heading","bulletList","orderedList"].includes(c.type)))throw new BadRequestException("Некорректный текст ячейки");
    if(n.type==="doc" && (n.content??[]).some(c=>!["paragraph","heading","bulletList","orderedList","table"].includes(c.type))) throw new BadRequestException("Некорректные блоки страницы");
    if(n.type==="table" && (n.content??[]).some(r=>r.type!=="tableRow" || r.content?.length!==2 || r.content.some(c=>!["tableCell","tableHeader"].includes(c.type) || c.attrs?.colspan && c.attrs.colspan!==1 || c.attrs?.rowspan && c.attrs.rowspan!==1))) throw new BadRequestException("Таблица должна содержать две колонки без объединения ячеек");
  }
  for(const base of DEFAULT_CONTRACT_PRINT_TEMPLATES.documents) {
    const docs=set.documents.filter(d=>d.id===base.id);const doc=docs[0];
    if(docs.length!==1 || typeof doc.title!=="string" || !doc.title.trim() || doc.title.length>120 || !Array.isArray(doc.pages) || doc.pages.length!==base.pages.length) throw new BadRequestException("Сохраните состав документов и страниц");
    doc.pages.forEach((p,i)=>{
      if(p.type!=="doc")throw new BadRequestException("Некорректная страница");visit(p);
      const expected=printFieldCounts(base.pages[i]),actual=printFieldCounts(p);
      for(const [key,count]of Object.entries(expected))if((actual[key]??0)<count)throw new BadRequestException(`Верните подставляемое поле «${CONTRACT_PRINT_FIELDS[key as keyof typeof CONTRACT_PRINT_FIELDS]}» на страницу ${i+1}`);
    });
  }
}
@Injectable()
export class ContractTemplatesService implements OnModuleDestroy {
  private readonly prisma=new PrismaService();
  private memory=structuredClone(DEFAULT_CONTRACT_PRINT_TEMPLATES);
  onModuleDestroy(){return this.prisma.onModuleDestroy();}
  async get():Promise<ContractPrintTemplateSet>{
    const row=await this.prisma.client?.contractDocumentTemplates.findUnique({where:{id:"default"}});
    return completeContractPrintTemplates(structuredClone(row?.data??this.memory));
  }
  async save(input:ContractPrintTemplateSet):Promise<ContractPrintTemplateSet>{
    validatePrintTemplates(input);
    const next={...input,revision:randomUUID()};
    if(!this.prisma.client){if(input.revision!==this.memory.revision)throw new ConflictException("Шаблоны изменены другим сотрудником. Обновите страницу.");this.memory=structuredClone(next);return next;}
    return this.prisma.client.$transaction(async(tx:any)=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(2036548160)`;
      const row=await tx.contractDocumentTemplates.findUnique({where:{id:"default"}});
      if(input.revision!==(row?.data??DEFAULT_CONTRACT_PRINT_TEMPLATES).revision)throw new ConflictException("Шаблоны изменены другим сотрудником. Обновите страницу.");
      await tx.contractDocumentTemplates.upsert({where:{id:"default"},create:{id:"default",data:next},update:{data:next}});
      return next;
    });
  }
}
