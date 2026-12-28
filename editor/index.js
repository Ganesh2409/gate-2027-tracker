import {Editor,Extension,Node,getSchema} from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import {TextStyle,FontFamily,FontSize,Color} from '@tiptap/extension-text-style';
import {TaskList,TaskItem} from '@tiptap/extension-list';
import TextAlign from '@tiptap/extension-text-align';
import Highlight from '@tiptap/extension-highlight';
import {DOMParser as ProseMirrorDOMParser,DOMSerializer} from '@tiptap/pm/model';
import DOMPurify from 'dompurify';
import {captureMath,markdownHTML,markdownFromCodeHTML,mathDOM,mathText,renderLatexText,validMath} from './clipboard.js';

const fonts=['Sora','Arial','Georgia','Times New Roman','Verdana','Courier New','monospace'];
const markers={Green:'#e0f5e5',Pink:'#fbe2ed'};
const blocks=['heading','paragraph'];
const validColor=value=>typeof value==='string' && /^(#[\da-f]{3,8}|rgba?\([\d ,.]+\)|[a-z]{1,24})$/i.test(value)&&CSS.supports('color',value);
function safeURL(value){
  try{
    const url=new URL(value);
    return ['https:','http:'].includes(url.protocol)&&!url.username&&!url.password;
  }catch{return false}
}
const layout=Extension.create({
  name:'layout',
  addGlobalAttributes(){return [{types:blocks,attributes:{
    indent:{default:0,parseHTML:e=>Math.min(8,Math.max(0,parseInt(e.dataset.indent)||0)),
      renderHTML:a=>a.indent?{'data-indent':a.indent,style:'margin-inline-start:'+a.indent*1.5+'em'}:{}},
    spacing:{default:null,parseHTML:e=>e.style.lineHeight||null,
      renderHTML:a=>a.spacing?{style:'line-height:'+a.spacing}:{}}
  }}]}
});
const validFractionPart=value=>typeof value==='string'&&value.trim().length>0&&value.length<=240;
const fraction=Node.create({
  name:'fraction',
  group:'inline',
  inline:true,
  atom:true,
  addAttributes(){
    return {numerator:{default:''},denominator:{default:''}};
  },
  parseHTML(){
    return [{tag:'span[data-numerator][data-denominator]',getAttrs(element){
      const {numerator,denominator}=element.dataset;
      return validFractionPart(numerator)&&validFractionPart(denominator)?{numerator,denominator}:false;
    }}];
  },
  renderHTML({node}){
    const {numerator,denominator}=node.attrs;
    return ['span',{
      class:'note-fraction','data-numerator':numerator,'data-denominator':denominator,
      role:'math','aria-label':numerator+' over '+denominator
    },['span',numerator],['span',denominator]];
  },
  renderText:({node})=>node.attrs.numerator+'/'+node.attrs.denominator
});
function decodeMath(value){
  if(typeof value!=='string'||value.length>16000)return null;
  try{
    const tree=JSON.parse(value);
    return tree?.[0]==='math'&&validMath(tree)?tree:null;
  }catch{return null}
}
const noteMath=Node.create({
  name:'noteMath',
  group:'inline',
  inline:true,
  atom:true,
  addAttributes(){return {tree:{default:''},display:{default:false}};},
  parseHTML(){
    return [{tag:'span[data-note-math]',getAttrs(element){
      const tree=element.dataset.noteMath;
      return decodeMath(tree)?{tree,display:element.dataset.displayMath==='true'}:false;
    }}];
  },
  renderHTML({node}){
    const {tree,display}=node.attrs,parsed=decodeMath(tree);
    return ['span',{class:'note-math','data-note-math':tree,'data-display-math':String(display)},
      parsed?mathDOM(parsed,display):'Unsupported formula'];
  },
  renderText:({node})=>mathText(decodeMath(node.attrs.tree)||'')
});
const extensions=[
  StarterKit.configure({heading:{levels:[1,2,3]},link:{openOnClick:false,autolink:false,isAllowedUri:safeURL}}),
  TextStyle,FontFamily,FontSize,Color,Highlight.configure({multicolor:true}),
  TextAlign.configure({types:blocks}),TaskList,TaskItem.configure({nested:true}),layout,fraction,noteMath
];
const schema=getSchema(extensions);
function checked(doc){
  const node=schema.nodeFromJSON(doc);
  if(node.type!==schema.topNodeType)throw Error('Invalid document');
  node.check();
  node.descendants(n=>{
    if(n.type.name==='fraction'&&(!validFractionPart(n.attrs.numerator)||!validFractionPart(n.attrs.denominator)))
      throw Error('Invalid fraction');
    if(n.type.name==='noteMath'&&(!decodeMath(n.attrs.tree)||typeof n.attrs.display!=='boolean'))
      throw Error('Invalid formula');
    for(const {type,attrs} of [n,...n.marks]){
      for(const [key,value] of Object.entries(attrs)){
        if(value==null)continue;
        if(!['string','number','boolean'].includes(typeof value))throw Error('Invalid attribute');
        if(key==='color'&&!validColor(value)||
           key==='fontFamily'&&!/^[\w ,'"-]{1,120}$/.test(value)||
           key==='fontSize'&&!/^\d{1,2}(\.\d+)?(px|pt|em|rem)$/.test(value)||
           key==='textAlign'&&!['left','center','right','justify'].includes(value)||
           key==='indent'&&(!Number.isInteger(value)||value<0||value>8)||
           key==='spacing'&&!/^(?:[1-3](?:\.\d+)?|normal|\d{1,2}(?:\.\d+)?(?:pt|px))$/.test(value)||
           key==='level'&&![1,2,3].includes(value)||
           key==='href'&&!safeURL(value))throw Error('Unsupported '+type.name+' attribute');
      }
    }
  });
  return node;
}
function plain(text){
  return {type:'doc',content:text.split(/\r?\n/).map(line=>line?{type:'paragraph',content:[{type:'text',text:line}]}:{type:'paragraph'})};
}
export function text(value){
  if(value?.type!=='doc')return value==null?'':typeof value==='string'?value:JSON.stringify(value);
  try{
    const node=checked(value);
    return node.textBetween(0,node.content.size,'\n',leaf=>leaf.type.name==='fraction'?
      leaf.attrs.numerator+'/'+leaf.attrs.denominator:leaf.type.spec.leafText?.(leaf)||'');
  }
  catch{return 'Unsupported formatted note'}
}
export function display(element,value){
  if(value?.type!=='doc'){element.textContent=text(value);return}
  try{
    const fragment=DOMSerializer.fromSchema(schema).serializeFragment(checked(value).content);
    for(const link of fragment.querySelectorAll('a')){
      link.target='_blank';link.rel='noopener noreferrer';link.removeAttribute('class');
    }
    for(const input of fragment.querySelectorAll('input'))input.disabled=true;
    element.classList.add('rich-body');
    element.append(fragment);
  }catch{element.textContent='Unsupported formatted note'}
}
function paste(html){
  const fragment=DOMPurify.sanitize(captureMath(html),{RETURN_DOM_FRAGMENT:true,
    ALLOWED_TAGS:'p div span br b strong i em u s strike del mark a h1 h2 h3 ul ol li label input hr pre code blockquote'.split(' '),
    ALLOWED_ATTR:['style','href','type','checked','start','data-type','data-checked','data-indent','data-color',
      'data-numerator','data-denominator','data-note-math','data-display-math'],
    ALLOW_DATA_ATTR:false});
  for(const element of fragment.querySelectorAll('*')){
    if(element.hasAttribute('href')&&!safeURL(element.getAttribute('href')))element.removeAttribute('href');
    if(element.tagName==='INPUT'&&element.type!=='checkbox')element.remove();
    const style=element.style;
    const allowed=['color','font-family','font-size','font-weight','font-style','text-decoration','text-align','line-height','background-color'];
    const keep=allowed.map(k=>[k,style.getPropertyValue(k)]).filter(([,v])=>v&&!/[;{}]|url\(|var\(/i.test(v));
    element.removeAttribute('style');
    for(const [k,v] of keep)style.setProperty(k,v);
    if(style.backgroundColor&&element.tagName==='SPAN'&&validColor(style.backgroundColor)){
      const mark=document.createElement('mark');
      mark.dataset.color=style.backgroundColor;
      mark.append(...element.childNodes);element.append(mark);
    }
  }
  renderLatexText(fragment);
  const wrapper=document.createElement('div');wrapper.append(fragment);return wrapper.innerHTML;
}

let active;
export function clear(){active?.editor.destroy();active=null}
export function mount(value,onChange,onSave){
  if(active)return active.root;
  const root=document.createElement('div'),bar=document.createElement('div'),area=document.createElement('div');
  root.className='rich-editor';bar.className='rich-toolbar';bar.setAttribute('role','group');
  bar.setAttribute('aria-label','Note formatting');root.append(bar,area);
  const refresh=[];
  const update=()=>refresh.forEach(fn=>fn());
  const editor=new Editor({element:area,extensions,content:value?.type==='doc'?checked(value).toJSON():plain(text(value)),
    editorProps:{attributes:{class:'rich-body','aria-label':'Note content',role:'textbox','aria-multiline':'true'},
      transformPastedHTML:html=>paste(markdownFromCodeHTML(html)??html),
      clipboardTextParser(text,context,plainText,view){
        if(plainText&&view.shiftKey)return null;
        const html=markdownHTML(text);
        if(!html)return null;
        const template=document.createElement('template');
        template.innerHTML=paste(html);
        return ProseMirrorDOMParser.fromSchema(view.state.schema).parseSlice(template.content,{context});
      },
      handleKeyDown(_,event){
        if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'){event.preventDefault();active.save();return true}
        return false;
      }},
    onUpdate:({editor:e})=>onChange(e.getJSON()),onTransaction:update,onSelectionUpdate:update});
  active={root,editor,save:onSave};
  const run=fn=>fn(editor.chain().focus()).run();
  function control(tag,label){
    const field=document.createElement(tag);
    field.title=label;field.setAttribute('aria-label',label);bar.append(field);return field;
  }
  function button(label,icon,command,isActive){
    const b=control('button',label);b.type='button';b.textContent=icon;
    b.onmousedown=e=>e.preventDefault();b.onclick=command;
    if(isActive)refresh.push(()=>b.setAttribute('aria-pressed',String(isActive())));
    return b;
  }
  function menu(label,choices,apply,current){
    const select=control('select',label);
    select.add(new Option(label,''));
    select.options[0].disabled=true;
    for(const v of choices)select.add(new Option(v,v));
    select.onchange=()=>apply(select.value);
    refresh.push(()=>select.value=current()||'');
  }
  function blockStyle(fn){
    run(chain=>chain.command(({tr,state})=>{
      const {from,to}=state.selection;
      state.doc.nodesBetween(from,to,(node,pos)=>{
        if(blocks.includes(node.type.name))tr.setNodeMarkup(pos,undefined,{...node.attrs,...fn(node.attrs)});
      });
      return true;
    }));
  }
  const attr=k=>editor.getAttributes('textStyle')[k];
  const block=()=>editor.getAttributes(editor.isActive('heading')?'heading':'paragraph');
  menu('Style',['Normal','H1','H2','H3'],v=>run(c=>v==='Normal'?c.setParagraph():c.setHeading({level:+v[1]})),()=>block().level?'H'+block().level:'Normal');
  menu('Font',fonts,v=>run(c=>c.setFontFamily(v)),()=>attr('fontFamily'));
  menu('Size',[10,12,14,16,18,20,24,28,32,36,48,64].map(n=>n+'px'),v=>run(c=>c.setFontSize(v)),()=>attr('fontSize'));
  for(const [name,label,icon,cmd] of [
    ['bold','Bold (Ctrl+B)','B','toggleBold'],['italic','Italic (Ctrl+I)','I','toggleItalic'],
    ['underline','Underline (Ctrl+U)','U','toggleUnderline'],['strike','Strikethrough','S','toggleStrike']
  ])button(label,icon,()=>run(c=>c[cmd]()),()=>editor.isActive(name)).className=name;
  const color=control('input','Text color');color.type='color';
  color.oninput=()=>run(c=>c.setColor(color.value));
  refresh.push(()=>{color.value=attr('color')||'#000000'});
  for(const [name,color] of Object.entries(markers)){
    const b=button('Highlight '+name,'',()=>run(c=>c.setHighlight({color})),()=>editor.isActive('highlight',{color}));
    b.style.setProperty('--marker',color);b.className='marker';
  }
  button('Remove highlighting','◩',()=>run(c=>c.unsetHighlight()));
  for(const align of ['left','center','right','justify']){
    const b=button('Align '+align,'',()=>run(c=>c.setTextAlign(align)),()=>(block().textAlign||'left')===align);
    b.className='align-icon';b.style.alignItems=align==='justify'?'stretch':align==='left'?'flex-start':align==='right'?'flex-end':'center';
    for(const w of [16,10,16,12]){const line=document.createElement('i');line.style.width=(align==='justify'?16:w)+'px';b.append(line)}
  }
  for(const [name,label,icon,cmd] of [['bulletList','Bullets','• ≡','toggleBulletList'],['orderedList','Numbered list','1. ≡','toggleOrderedList'],['taskList','Checklist','☑','toggleTaskList']])
    button(label,icon,()=>run(c=>c[cmd]()),()=>editor.isActive(name));
  for(const d of [-1,1])button(d>0?'Indent':'Outdent',d>0?'⇥':'⇤',()=>{
    const item=['listItem','taskItem'].find(i=>editor.isActive(i));
    if(item)run(c=>d>0?c.sinkListItem(item):c.liftListItem(item));
    else blockStyle(a=>({indent:Math.max(0,Math.min(8,a.indent+d))}));
  });
  menu('Spacing',['1','1.15','1.5','2','2.5','3'],v=>blockStyle(()=>({spacing:v})),()=>block().spacing);
  button('Insert divider','━',()=>run(c=>c.setHorizontalRule()));
  function editFraction(){
    const {selection,doc}=editor.state;
    const selected=selection.node?.type.name==='fraction'?selection.node.attrs:null;
    const text=doc.textBetween(selection.from,selection.to);
    const slash=text.lastIndexOf('/');
    const numerator=prompt('Fraction numerator',selected?.numerator??(slash>0?text.slice(0,slash):text));
    if(numerator===null)return;
    const denominator=prompt('Fraction denominator',selected?.denominator??(slash>0?text.slice(slash+1):''));
    if(denominator===null)return;
    if(!validFractionPart(numerator)||!validFractionPart(denominator))
      return alert('Enter 1–240 characters for each part of the fraction.');
    run(c=>c.insertContent({type:'fraction',attrs:{numerator:numerator.trim(),denominator:denominator.trim()}}));
  }
  button('Insert or edit fraction','⅟',editFraction);
  button('Link (Ctrl+K)','🔗',()=>{
    const href=prompt('HTTP or HTTPS link. Leave blank to remove.',editor.getAttributes('link').href||'');
    if(href===null)return;
    if(!href.trim())return run(c=>c.extendMarkRange('link').unsetLink());
    if(!safeURL(href))return alert('Enter a valid HTTP or HTTPS link.');
    if(editor.state.selection.empty&&!editor.isActive('link'))run(c=>c.insertContent({type:'text',text:href,marks:[{type:'link',attrs:{href}}]}));
    else run(c=>c.extendMarkRange('link').setLink({href}));
  },()=>editor.isActive('link'));
  area.addEventListener('keydown',e=>{
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();bar.querySelector('[aria-label^="Link"]').click()}
  });
  button('Clear formatting','Tx',()=>{run(c=>c.unsetAllMarks().clearNodes());blockStyle(()=>({spacing:null,indent:0,textAlign:null}))});
  button('Undo (Ctrl+Z)','↶',()=>run(c=>c.undo()));
  button('Redo (Ctrl+Y)','↷',()=>run(c=>c.redo()));
  update();return root;
}
export function setSave(fn){if(active)active.save=fn}
export function validate(doc){if(doc?.type==='doc')checked(doc)}
