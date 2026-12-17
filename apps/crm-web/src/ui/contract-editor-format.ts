import {Extension,Mark,mergeAttributes} from '@tiptap/core';
function color(value:string){
 if(/^#[0-9a-f]{6}$/i.test(value))return value;
 const rgb=value.match(/^rgb\(\s*(\d+),\s*(\d+),\s*(\d+)\s*\)$/);return rgb?'#'+rgb.slice(1).map(n=>Math.min(255,Number(n)).toString(16).padStart(2,'0')).join(''):null;
}
export const TextStyle=Mark.create({
 name:'textStyle',addAttributes(){return Object.fromEntries(['fontSize','fontFamily','color','backgroundColor'].map(key=>[key,{default:null,parseHTML:(el:HTMLElement)=>{
   if(key==='fontSize'){const size=Number.parseFloat(el.style.fontSize)*(el.style.fontSize.endsWith('px')?.75:1);return size?Math.max(8,Math.min(36,size)):null;}
   if(key==='fontFamily')return /sans|arial|calibri/i.test(el.style.fontFamily)?'DejaVu Sans':el.style.fontFamily?'DejaVu Serif':null;
   return color(el.style[key as 'color']);
 },renderHTML:(attrs:Record<string,unknown>)=>attrs[key]?{style:`${key.replace(/[A-Z]/g,m=>'-'+m.toLowerCase())}:${attrs[key]}${key==='fontSize'?'pt':''}`}:{}}]));},
 parseHTML(){return[{tag:'span[style]'}];},renderHTML({HTMLAttributes}){return['span',mergeAttributes(HTMLAttributes),0];},
});
export const Underline=Mark.create({name:'underline',parseHTML(){return[{tag:'u'},{style:'text-decoration=underline'}];},renderHTML(){return['u',0];},addKeyboardShortcuts(){return{'Mod-u':()=>this.editor.commands.toggleMark(this.name)};}});
export const BlockLayout=Extension.create({name:'blockLayout',addGlobalAttributes(){return[{types:['paragraph','heading'],attributes:{
 blockWidth:{default:100,parseHTML:el=>el.style.width.endsWith('%')?Math.max(40,Math.min(100,Number.parseFloat(el.style.width))):100,renderHTML:a=>({style:`width:${a.blockWidth}%;${a.blockWidth<100?'margin-left:auto;':''}`})},
 indent:{default:0,parseHTML:el=>Math.max(0,Math.min(144,Number.parseFloat(el.style.paddingLeft)||0)),renderHTML:a=>({style:`padding-left:${a.indent}pt`})},
 lineHeight:{default:1.1,parseHTML:el=>Math.max(1,Math.min(2,Number.parseFloat(el.style.lineHeight)||1.1)),renderHTML:a=>({style:`line-height:${a.lineHeight}`})},
 spaceAfter:{default:3,parseHTML:el=>Math.max(0,Math.min(36,Number.parseFloat(el.style.marginBottom)||0)),renderHTML:a=>({style:`margin-bottom:${a.spaceAfter}pt`})},
 pageBreakBefore:{default:false,parseHTML:el=>el.dataset.pageBreak==='true',renderHTML:a=>a.pageBreakBefore?{'data-page-break':'true',style:'break-before:page'}:{}},
 }}];}});
