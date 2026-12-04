import { Node, mergeAttributes } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import { Plugin } from "@tiptap/pm/state";
import type { Node as ProseNode } from "@tiptap/pm/model";
import { CONTRACT_PRINT_FIELDS, type PrintNode } from "@gopark/contracts";
function fieldMap(doc:ProseNode){const keys:string[]=[];doc.descendants(node=>{if(node.type.name==="printField")keys.push(node.attrs.key);});return keys.sort().join("|");}
const PrintField=Node.create({
  name:"printField",group:"inline",inline:true,atom:true,selectable:true,
  addAttributes(){return{key:{default:""}};},
  parseHTML(){return[{tag:"span[data-print-field]",getAttrs:el=>({key:(el as HTMLElement).dataset.printField})}];},
  renderHTML({node,HTMLAttributes}){return["span",mergeAttributes(HTMLAttributes,{"data-print-field":node.attrs.key,class:"print-field-token",contenteditable:"false"}),CONTRACT_PRINT_FIELDS[node.attrs.key as keyof typeof CONTRACT_PRINT_FIELDS]??"Данные договора"];},
  addProseMirrorPlugins(){return[new Plugin({filterTransaction:(tr,state)=>!tr.docChanged||fieldMap(tr.doc)===fieldMap(state.doc)})];},
});
export function ContractTemplateEditor({content,onChange,readOnly=false}:{content:PrintNode;onChange:(value:PrintNode)=>void;readOnly?:boolean}){
  const editor=useEditor({extensions:[StarterKit.configure({heading:{levels:[1,2,3]},strike:false,code:false,codeBlock:false,blockquote:false,horizontalRule:false}),TextAlign.configure({types:["heading","paragraph"]}),Table.configure({resizable:false}),TableRow,TableHeader,TableCell,PrintField],content,editable:!readOnly,onUpdate:({editor:e})=>onChange(e.getJSON() as PrintNode),editorProps:{attributes:{"aria-label":"Текст шаблона договора",role:"textbox","aria-multiline":"true"}}});
  if(!editor)return null;
  const action=(label:string,fn:()=>unknown,active=false)=><button type="button" disabled={readOnly} aria-pressed={active} onMouseDown={e=>e.preventDefault()} onClick={()=>fn()}>{label}</button>;
  return <><div className="editor-toolbar" role="toolbar" aria-label="Форматирование текста">
    {action("Жирный",()=>editor.chain().focus().toggleBold().run(),editor.isActive("bold"))}
    {action("Курсив",()=>editor.chain().focus().toggleItalic().run(),editor.isActive("italic"))}
    {action("Заголовок",()=>editor.chain().focus().toggleHeading({level:2}).run(),editor.isActive("heading"))}
    {action("Список",()=>editor.chain().focus().toggleBulletList().run(),editor.isActive("bulletList"))}
    {action("Слева",()=>editor.chain().focus().setTextAlign("left").run())}
    {action("По центру",()=>editor.chain().focus().setTextAlign("center").run())}
    {action("По ширине",()=>editor.chain().focus().setTextAlign("justify").run())}
    {action("Отменить",()=>editor.chain().focus().undo().run())}
    {action("Повторить",()=>editor.chain().focus().redo().run())}
  </div><div className="editor-sheet"><EditorContent editor={editor}/></div></>;
}
