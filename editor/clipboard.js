import katex from 'katex';
import MarkdownIt from 'markdown-it';

// Keep math as an allowlisted MathML tree. No source HTML or attributes are saved.
const mathTags=new Set('math mrow mi mn mo mtext mfrac msqrt mroot msup msub msubsup munder mover munderover mtable mtr mtd mstyle menclose mpadded mspace mphantom'.split(' '));
export const mathNamespace='http://www.w3.org/1998/Math/MathML';
const mathAttributes={
  linethickness:/^(?:thin|medium|thick|\d+(?:\.\d+)?(?:em|ex|px|%)?)$/,
  mathvariant:/^[a-z-]{1,30}$/,
  stretchy:/^(?:true|false)$/,
  fence:/^(?:true|false)$/,
  width:/^-?\d+(?:\.\d+)?(?:em|ex|px|%)?$/,
  notation:/^[a-z ]{1,40}$/
};
const isAttributes=value=>value!==null&&typeof value==='object'&&!Array.isArray(value);
function mathParts([tag,...parts]){
  const attributes=isAttributes(parts[0])?parts.shift():{};
  return {tag,attributes,children:parts};
}
export function validMath(tree,depth=0){
  if(typeof tree==='string')return tree.length<=4000;
  if(depth>=32||!Array.isArray(tree)||tree.length>500||!mathTags.has(tree[0]))return false;
  const {attributes,children}=mathParts(tree);
  return Object.entries(attributes).every(([key,value])=>typeof value==='string'&&
    Object.hasOwn(mathAttributes,key)&&mathAttributes[key].test(value))&&
    children.every(child=>validMath(child,depth+1));
}
export function mathText(tree){
  if(typeof tree==='string')return tree;
  const {tag,children}=mathParts(tree);
  return children.map(mathText).join(tag==='mfrac'?'/':'');
}
export function mathDOM(tree,display=false){
  const {tag,attributes,children}=mathParts(tree);
  return [mathNamespace+' '+tag,tag==='math'&&display?{...attributes,display:'block'}:attributes,
    ...children.map(child=>typeof child==='string'?child:mathDOM(child))];
}
function readMath(element,depth=0){
  if(depth>=32)throw Error('Math nesting limit');
  const tag=element.localName;
  if(['annotation','annotation-xml'].includes(tag))return null;
  const children=[...element.childNodes].flatMap(node=>{
    if(node.nodeType===3)return node.nodeValue.trim()? [node.nodeValue]:[];
    if(node.nodeType!==1)return [];
    const child=readMath(node,depth+1);
    return child?[child]:[];
  });
  const attributes={};
  for(const [name,pattern] of Object.entries(mathAttributes)){
    const value=element.getAttribute(name);
    if(value!==null&&pattern.test(value))attributes[name]=value;
  }
  return [mathTags.has(tag)?tag:'mrow',...(Object.keys(attributes).length?[attributes]:[]),...children];
}
function placeholder(tree,display){
  const span=document.createElement('span');
  span.dataset.noteMath=JSON.stringify(tree);
  if(display)span.dataset.displayMath='true';
  span.textContent=mathText(tree);
  return span;
}
export function captureMath(html){
  const template=document.createElement('template');
  template.innerHTML=html;
  for(const element of template.content.querySelectorAll('.katex, .MathJax, math')){
    if(!template.content.contains(element))continue;
    const math=element.matches('math')?element:element.querySelector('math');
    if(!math)continue;
    const target=math.closest('.katex-display')||element;
    if(!template.content.contains(target))continue;
    try{
      const tree=readMath(math);
      if(validMath(tree)&&JSON.stringify(tree).length<=16000)
        target.replaceWith(placeholder(tree,target.matches('.katex-display')||math.getAttribute('display')==='block'));
    }catch{/* Keep the source text available to the paste sanitizer. */}
  }
  return template.innerHTML;
}

// Use KaTeX for TeX parsing, then keep only the native, allowlisted MathML.
function latex(source,display=false){
  if(!source.trim()||source.length>4000)return null;
  try{
    const template=document.createElement('template');
    template.innerHTML=katex.renderToString(source,{
      output:'mathml',displayMode:display,trust:false,throwOnError:true,maxExpand:100,maxSize:10
    });
    const math=template.content.querySelector('math');
    if(!math)return null;
    const tree=readMath(math);
    return validMath(tree)&&JSON.stringify(tree).length<=16000?tree:null;
  }catch{return null}
}

function bracketedMath(source){
  const text=source.trim();
  if(/^[A-Z](?:\s*,\s*[A-Z]){2,}$/.test(text))
    return ['math',['mtext',text.split(/\s*,\s*/).join(', ')]];
  return /\\[a-zA-Z]+/.test(text)?latex(text):null;
}

// Render literal LaTeX even when the clipboard already contains rich HTML.
// Keep line boundaries from paragraphs and <br> so plain square brackets
// count as delimiters only when they surround a formula on separate lines.
export function renderLatexText(fragment){
  const blocks='p,div,li,blockquote,h1,h2,h3';
  const scopes=[fragment,...fragment.querySelectorAll(blocks)].filter(scope=>
    scope.nodeName==='LI'||!scope.closest?.('li'));
  for(const scope of scopes){
    if(scope!==fragment&&!fragment.contains(scope))continue;
    let text='';
    const runs=[];
    function walk(node){
      if(node.nodeType===3){
        runs.push({node,start:text.length,end:text.length+node.length});
        text+=node.data;
        return;
      }
      if(node.matches?.('pre,code,span[data-note-math],span[data-numerator]'))return;
      if(node!==scope&&node.matches?.(scope.nodeName==='LI'?'li,ul,ol':blocks)){
        text+='\0';
        return;
      }
      if(node.nodeName==='BR'){text+='\n';return}
      const line=node!==scope&&node.matches?.(blocks);
      if(line)text+='\n';
      for(const child of node.childNodes)walk(child);
      if(line)text+='\n';
    }
    walk(scope);
    const formulas=/\\{1,2}\[([^\0]*?)\\{1,2}\]|\$\$([^\0]*?)\$\$|\\{1,2}\(([^\0]*?)\\{1,2}\)|^\[[ \t]*\n([^\0]*?)\n[ \t]*\][ \t]*(?=\n|$)/gm;
    for(const match of [...text.matchAll(formulas)].reverse()){
      const source=match[1]??match[2]??match[3]??match[4];
      const tree=match[4]===undefined?latex(source.trim(),match[3]===undefined):bracketedMath(source);
      if(!tree)continue;
      const start=match.index,end=start+match[0].length;
      const first=runs.find(run=>run.start<=start&&start<run.end);
      const last=runs.find(run=>run.start<end&&end<=run.end);
      if(!first||!last)continue;
      const range=document.createRange();
      range.setStart(first.node,start-first.start);
      range.setEnd(last.node,end-last.start);
      range.deleteContents();
      range.insertNode(placeholder(tree,match[3]===undefined));
    }
  }
}

const markdown=new MarkdownIt({html:false,breaks:true});
markdown.disable('table'); // Notes do not have table nodes.
markdown.inline.ruler.before('escape','note_math',(state,silent)=>{
  const input=state.src.slice(state.pos);
  const match=/^(?:\\{1,2}\(([\s\S]+?)\\{1,2}\)|\\{1,2}\[([\s\S]+?)\\{1,2}\]|\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$)/.exec(input);
  if(!match)return false;
  const display=!!(match[2]||match[3]);
  if(match[4]&&!/[a-zA-Z=^_{}\\]/.test(match[4]))return false;
  if(!silent){
    const token=state.push('note_math','',0);
    token.content=match[1]??match[2]??match[3]??match[4];
    token.meta={display,original:match[0]};
  }
  state.pos+=match[0].length;
  return true;
});
markdown.renderer.rules.note_math=(tokens,index)=>{
  const {content,meta:{display,original}}=tokens[index];
  const tree=latex(content,display);
  return tree?placeholder(tree,display).outerHTML:markdown.utils.escapeHtml(original);
};
// Notes support heading levels one through three.
for(const type of ['heading_open','heading_close']){
  markdown.renderer.rules[type]=(tokens,i,options,env,self)=>{
    if(+tokens[i].tag.slice(1)>3)tokens[i].tag='h3';
    return self.renderToken(tokens,i,options);
  };
}
export function markdownHTML(text){
  const fence=/^\s*\x60{3}(?:markdown|md)?[ \t]*\r?\n([\s\S]*?)\r?\n\x60{3}\s*$/i.exec(text);
  const source=fence?fence[1]:text;
  if(!/^\s*(?:#{1,6} |[-*+] |\d+[.)] |\[[ \t]*$)|\*\*|__|\\{1,2}[([]|\$\$|\$[^$\n]+\$/m.test(source))return null;
  return markdown.render(source);
}

// ChatGPT can copy Markdown as HTML containing a single pre/code block.
export function markdownFromCodeHTML(html){
  const template=document.createElement('template');
  template.innerHTML=html;
  const pre=template.content.querySelector('pre');
  if(!pre||template.content.querySelectorAll('pre').length!==1||
    template.content.textContent.trim()!==pre.textContent.trim())return null;
  const lines=pre.cloneNode(true);
  for(const br of lines.querySelectorAll('br'))br.replaceWith('\n');
  return markdownHTML(lines.textContent);
}
