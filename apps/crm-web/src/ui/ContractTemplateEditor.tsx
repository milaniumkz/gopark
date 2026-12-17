import {useState} from "react";
import { BlockLayout, TextStyle, Underline } from "./contract-editor-format";
import { Node, mergeAttributes } from "@tiptap/core";
import { EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import TextAlign from "@tiptap/extension-text-align";
import Table from "@tiptap/extension-table";
import TableRow from "@tiptap/extension-table-row";
import TableHeader from "@tiptap/extension-table-header";
import TableCell from "@tiptap/extension-table-cell";
import { CONTRACT_PRINT_FIELDS, type PrintNode } from "@gopark/contracts";
const PrintField=Node.create({
  name:"printField",group:"inline",inline:true,atom:true,selectable:true,
  addAttributes(){return{key:{default:""}};},
  parseHTML(){return[{tag:"span[data-print-field]",getAttrs:el=>{const key=(el as HTMLElement).dataset.printField;return key&&Object.hasOwn(CONTRACT_PRINT_FIELDS,key)?{key}:false;}}];},
  renderHTML({node,HTMLAttributes}){return["span",mergeAttributes(HTMLAttributes,{"data-print-field":node.attrs.key,class:"print-field-token",contenteditable:"false"}),CONTRACT_PRINT_FIELDS[node.attrs.key as keyof typeof CONTRACT_PRINT_FIELDS]??"Данные договора"];},
});
export function ContractTemplateEditor({content,onChange,readOnly=false}:{content:PrintNode;onChange:(value:PrintNode)=>void;readOnly?:boolean}){
  const [field,setField]=useState("");
  const [search,setSearch]=useState(""),[replacement,setReplacement]=useState(""),[searchMessage,setSearchMessage]=useState("");
  const editor=useEditor({extensions:[StarterKit.configure({heading:{levels:[1,2,3]},code:false,codeBlock:false,blockquote:false,horizontalRule:false}),TextAlign.configure({types:["heading","paragraph"]}),BlockLayout,TextStyle,Underline,Table.configure({resizable:false}),TableRow,TableHeader,TableCell,PrintField],content,editable:!readOnly,onUpdate:({editor:e})=>onChange(e.getJSON() as PrintNode),editorProps:{attributes:{"aria-label":"Текст шаблона договора",role:"textbox","aria-multiline":"true"}}});
  if(!editor)return null;
  const action=(label:string,fn:()=>unknown,active=false,enabled=true)=><button type="button" disabled={readOnly||!enabled} aria-pressed={active} onMouseDown={e=>e.preventDefault()} onClick={()=>fn()}>{label}</button>;
  function find(replace=false){
    if(!editor||!search)return;const found:{from:number;to:number}[]=[];
    editor.state.doc.descendants((node,pos)=>{if(!node.isText||!node.text)return;let offset=0;while((offset=node.text.indexOf(search,offset))>=0){found.push({from:pos+offset,to:pos+offset+search.length});offset+=search.length;}});
    if(replace){const tr=editor.state.tr;for(const match of found.reverse())replacement?tr.insertText(replacement,match.from,match.to):tr.delete(match.from,match.to);editor.view.dispatch(tr);setSearchMessage(`Заменено: ${found.length}`);}
    else {const next=found.find(m=>m.from>=editor.state.selection.to)??found[0];if(next)editor.chain().focus().setTextSelection(next).scrollIntoView().run();setSearchMessage(found.length?`Найдено: ${found.length}`:"Текст не найден");}
  }
  const tableColumns=(()=>{const {$from}=editor.state.selection;for(let depth=$from.depth;depth>0;depth--){const node=$from.node(depth);if(node.type.name==="table")return node.firstChild?.childCount??0;}return 0;})();
  const block=(attrs:Record<string,unknown>)=>editor.chain().focus().updateAttributes(editor.isActive("heading")?"heading":"paragraph",attrs).run();
  return <><p className="panel-note">Выделите нужные абзацы. «Блок справа» размещает реквизиты в правой половине листа. Разделы печатаются подряд; новый лист задаётся явно. Синие поля можно удалить клавишей Delete или заменить значением из списка. При печати CRM подставит актуальные данные.</p><div className="editor-toolbar" role="toolbar" aria-label="Форматирование текста">
    <label>Подставляемое значение <select aria-label="Подставляемое значение" disabled={readOnly} value={field} onChange={e=>setField(e.target.value)}><option value="">Выберите значение…</option>{Object.entries(CONTRACT_PRINT_FIELDS).sort((a,b)=>a[1].localeCompare(b[1],"ru")).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    {action("Вставить поле",()=>editor.chain().focus().insertContent({type:"printField",attrs:{key:field},marks:(editor.state.storedMarks??editor.state.selection.$from.marks()).map(mark=>({type:mark.type.name,attrs:mark.attrs}))}).run(),false,!!field)}
    {action("Удалить поле",()=>editor.chain().focus().deleteSelection().run(),false,editor.isActive("printField"))}
    {action("Жирный",()=>editor.chain().focus().toggleBold().run(),editor.isActive("bold"))}
    {action("Подчёркнутый",()=>editor.chain().focus().toggleMark("underline").run(),editor.isActive("underline"))}
    {action("Зачёркнутый",()=>editor.chain().focus().toggleStrike().run(),editor.isActive("strike"))}
    <label>Шрифт <select aria-label="Шрифт" disabled={readOnly} value={editor.getAttributes("textStyle").fontFamily??"DejaVu Serif"} onChange={e=>{const fontFamily=e.currentTarget.value;editor.chain().focus().setMark("textStyle",{fontFamily}).run();}}><option value="DejaVu Serif">С засечками</option><option value="DejaVu Sans">Без засечек</option></select></label>
    <label>Размер <select aria-label="Размер шрифта" disabled={readOnly} value={editor.getAttributes("textStyle").fontSize??10} onChange={e=>{const fontSize=Number(e.currentTarget.value);editor.chain().focus().setMark("textStyle",{fontSize}).run();}}>{[8,9,10,11,12,14,16,18,20,24,28,36].map(n=><option key={n} value={n}>{n} пт</option>)}</select></label>
    <label>Цвет <input aria-label="Цвет текста" type="color" disabled={readOnly} value={editor.getAttributes("textStyle").color??"#000000"} onChange={e=>{const color=e.currentTarget.value;editor.chain().focus().setMark("textStyle",{color}).run();}}/></label>
    {action("Выделить цветом",()=>editor.chain().focus().setMark("textStyle",{backgroundColor:"#fff29a"}).run())}
    {action("Курсив",()=>editor.chain().focus().toggleItalic().run(),editor.isActive("italic"))}
    <label>Стиль <select aria-label="Стиль абзаца" disabled={readOnly} value={editor.isActive("heading")?String(editor.getAttributes("heading").level):"paragraph"} onChange={e=>e.target.value==="paragraph"?editor.chain().focus().setParagraph().run():editor.chain().focus().setHeading({level:Number(e.target.value) as 1|2|3}).run()}><option value="paragraph">Обычный текст</option><option value="1">Заголовок 1</option><option value="2">Заголовок 2</option><option value="3">Заголовок 3</option></select></label>
    {action("Список",()=>editor.chain().focus().toggleBulletList().run(),editor.isActive("bulletList"))}
    {action("Нумерация",()=>editor.chain().focus().toggleOrderedList().run(),editor.isActive("orderedList"))}
    {action("Справа",()=>editor.chain().focus().setTextAlign("right").run())}
    {action("Блок справа",()=>block({blockWidth:50,textAlign:"right",indent:0}))}
    {action("На всю ширину",()=>block({blockWidth:100,indent:0}))}
    {action("Слева",()=>editor.chain().focus().setTextAlign("left").run())}
    {action("По центру",()=>editor.chain().focus().setTextAlign("center").run())}
    {action("По ширине",()=>editor.chain().focus().setTextAlign("justify").run())}
    <label>Интервал <select aria-label="Межстрочный интервал" disabled={readOnly} value={editor.getAttributes(editor.isActive("heading")?"heading":"paragraph").lineHeight??1.1} onChange={e=>block({lineHeight:Number(e.target.value)})}>{[1,1.1,1.15,1.2,1.5,2].map(n=><option key={n}>{n}</option>)}</select></label>
    <label>После абзаца <select aria-label="Интервал после абзаца" disabled={readOnly} value={editor.getAttributes(editor.isActive("heading")?"heading":"paragraph").spaceAfter??3} onChange={e=>block({spaceAfter:Number(e.target.value)})}>{[0,3,6,9,12,18].map(n=><option key={n} value={n}>{n} пт</option>)}</select></label>
    {action("Увеличить отступ",()=>block({indent:Math.min(144,Number(editor.getAttributes(editor.isActive("heading")?"heading":"paragraph").indent??0)+18)}))}
    {action("Уменьшить отступ",()=>block({indent:Math.max(0,Number(editor.getAttributes(editor.isActive("heading")?"heading":"paragraph").indent??0)-18)}))}
    {action("С нового листа",()=>block({pageBreakBefore:!editor.getAttributes(editor.isActive("heading")?"heading":"paragraph").pageBreakBefore}),!!editor.getAttributes(editor.isActive("heading")?"heading":"paragraph").pageBreakBefore)}
    {action("Таблица",()=>editor.chain().focus().insertTable({rows:2,cols:2,withHeaderRow:false}).run())}
    {editor.isActive("table")?<>{action("Строка +",()=>editor.chain().focus().addRowAfter().run())}{action("Строка −",()=>editor.chain().focus().deleteRow().run())}{action("Колонка +",()=>editor.chain().focus().addColumnAfter().run(),false,tableColumns<6)}{action("Колонка −",()=>editor.chain().focus().deleteColumn().run())}{action("Удалить таблицу",()=>editor.chain().focus().deleteTable().run())}</>:null}
    {action("Очистить формат",()=>{editor.chain().focus().unsetAllMarks().run();block({blockWidth:100,indent:0,lineHeight:1.1,spaceAfter:3,pageBreakBefore:false,textAlign:"left"});})}
    {action("Отменить",()=>editor.chain().focus().undo().run())}
    {action("Повторить",()=>editor.chain().focus().redo().run())}
  </div><div className="editor-search"><input aria-label="Найти текст" placeholder="Найти в этом разделе" value={search} onChange={e=>setSearch(e.target.value)}/><button type="button" disabled={!search} onClick={()=>find()}>Найти далее</button><input aria-label="Заменить на" placeholder="Заменить на" value={replacement} onChange={e=>setReplacement(e.target.value)}/><button type="button" disabled={readOnly||!search} onClick={()=>find(true)}>Заменить все</button><span role="status">{searchMessage}</span></div><div className="editor-sheet"><EditorContent editor={editor}/></div></>;
}
