// The form and derived roadmap use the same immutable startup snapshot.
const preferenceSource=localStorage.getItem('g27_preferences');
const prefs=(()=>{
 try{return JSON.parse(preferenceSource)||{}}catch{return {}}
})();
function preferencesChanged(){return localStorage.getItem('g27_preferences')!==preferenceSource}
function showPreferenceChange(){
 const stale=preferencesChanged();
 for(const warning of document.querySelectorAll('.preference-warning'))warning.hidden=!stale;
}
function preferenceWarning(){
 const warning=el('p','warn preference-warning',['Settings changed elsewhere. Copy any unsaved edits and reload before saving. ']);
 const reload=btn('','Reload settings',()=>location.reload());
 reload.type='button';warning.append(reload);warning.hidden=!preferencesChanged();
 return warning;
}
window.addEventListener('storage',e=>{if(!e.key||e.key==='g27_preferences')showPreferenceChange()});
function savePreferences(value){
 const save=()=>{
  if(preferencesChanged()){
   showPreferenceChange();
   return alert('Settings changed elsewhere. Reload before saving.');
  }
  if(persistLocal('g27_preferences',value))location.reload();
 };
 if(navigator.locks)return navigator.locks.request('gate-tracker-sync',save);
 save();
}
const weekNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const weekdays=prefs.weekdays||[1,2,3,4,5,6];
const intervals=prefs.intervals||REV_DAYS;
const reviewOffset=key=>intervals[REV_DAYS.indexOf(key)]??key;
const r2Gap=prefs.r2Gap||7;
const lengths=prefs.lengths||{pom:25,short:5,long:15};
const pomLength=mode=>(lengths[mode]||lengths.pom)*60;
const motto=prefs.motto||"Cognizant is the cost. GATE is the exit. I will be there, whatever it takes.";
Object.assign(SUBJECT_WEIGHTS,prefs.weights);
Object.assign(examSessions,prefs.sessions);
for(const ph of PHASES){
 const stored=prefs.phases?.[ph.id];
 const start=stored?.start||ph.start.toISOString().slice(0,10);
 const end=stored?.end||ph.end.toISOString().slice(0,10);
 ph.start=new Date(start+'T00:00:00');
 ph.end=new Date(end+'T23:59:59.999');
 ph.period=fmtDate(start)+' – '+fmtDate(end);
 ph.custom=stored?.title;
}
function settingInput(parent,label,type,value,required=true,attrs={}){
 const x=el('input','',[],{type,...attrs});
 x.value=value??'';x.required=required;
 parent.append(el('label','',[label,x]));
 return x
}
function persistLocal(key,value){
 try{saveRaw(key,JSON.stringify(value));return true}
 catch{alert('Unable to save. Check browser storage.');return false}
}
function phaseFields(parent,ph){
 const grid=div('entry');parent.append(grid);
 return {title:settingInput(grid,'Phase '+(PHASES.indexOf(ph)+1)+' title','text',ph.custom,false,{placeholder:'Automatic'}),
 start:settingInput(grid,'Start','date',dateKey(ph.start)),end:settingInput(grid,'End','date',dateKey(ph.end))}
}
function readPhase(fields){
 const {title,start,end}=fields;
 if(start.value>end.value)return null;
 return {title:title.value.trim(),start:start.value,end:end.value}
}
function phaseEditor(ph){
 const wrap=el('details','master phaseEditor',[el('summary','',['Edit dates & title'])]);
 const f=el('form'),fields=phaseFields(f,ph);
 f.append(preferenceWarning(),el('button','primary',['Save phase']));wrap.append(f);
 f.onsubmit=e=>{
  e.preventDefault();
  const value=readPhase(fields);
  if(!value)return alert('End date must be on or after start.');
  savePreferences({...prefs,phases:{...prefs.phases,[ph.id]:{...prefs.phases?.[ph.id],...value}}})
 };
 return wrap
}
function renderSettings(){
 const form=el('form','master');
 form.append(preferenceWarning());
 const section=(title,hint='')=>{
  const grid=div('entry');
  const heading=el('h3','',[title]);
  form.append(div('card',hint?[heading,el('p','',[hint]),grid]:[heading,grid]));
  return grid
 };
 const general=section('Study plan');
 const start=settingInput(general,'Roadmap start','date',planStart);
 const end=settingInput(general,'Finish by','date',planEnd);
 const slogan=settingInput(general,'Header and footer','text',motto);
 const days=section('Study days');
 const checks=weekNames.map((name,i)=>{
  const x=settingInput(days,name,'checkbox',i,false);x.checked=weekdays.includes(i);return x
 });
 const phases={};
 const phaseCard=div('card',[el('h3','',['Phase calendar'])]);form.append(phaseCard);
 PHASES.forEach(ph=>phases[ph.id]=phaseFields(phaseCard,ph));
 const sessions=section('Exam sessions','All times in IST.');
 const times=Object.fromEntries(Object.entries(examSessions).map(([id,t])=>[id,settingInput(sessions,id,'datetime-local',t.slice(0,16))]));
 const timing=section('Timers and revision','Review days count from learning. Breaks don’t count as study.');
 const num=(grid,title,v,max=365)=>settingInput(grid,title,'number',v,true,{min:1,max});
 const timerFields=Object.entries(lengths).map(([key,n])=>[key,num(timing,({pom:'Focus',short:'Short break',long:'Long break'})[key]+' (min)',n,240)]);
 const stages=intervals.map((n,i)=>num(timing,'Topic review '+(i+1)+' (day)',n));
 const gap=num(timing,'Gap after R1 (days)',r2Gap);
 const practice=num(timing,'Review PYQ goal',prefs.practice||5);
 const history=num(timing,'History days',prefs.history||30);
 const heat=num(timing,'Heatmap weeks',prefs.heat||26,104);
 const idle=num(timing,'Untouched alert (days)',prefs.idle||10);
 const drills=num(timing,'Drill suggestions',prefs.drills||5,50);
 const db=readMaster()||{subjects:{},Daily:[]};
 const subjects=masterSubjects(db);
 const list=div('card',[el('h3','',['Subjects and roadmap order']),el('p','',['Give each priority subject a unique order. Leave blank to exclude. Set totals under Master Tracker → Lectures.'])]);
 form.append(list);
 const ranks=subjects.map(s=>{
  const grid=div('entry');list.append(el('h4','',[s.name]),grid);
  return {s,order:settingInput(grid,'Order','number',focusIds.indexOf(s.id)+1||'',false,{min:1,max:99}),
   weight:settingInput(grid,'Weight','number',SUBJECT_WEIGHTS[s.id]??0,true,{min:0,max:100,step:0.1})}
 });
 const collectContent=contentEditor(form);
 form.append(el('button','primary settingsSave',['Save settings']));
 form.onsubmit=e=>{
  e.preventDefault();
  if(preferencesChanged())return alert('Settings changed elsewhere. Reload before saving.');
  const next={...prefs,planStart:start.value,planEnd:end.value,motto:slogan.value.trim(),weekdays:checks.flatMap((x,i)=>x.checked?[i]:[]),phases:{...prefs.phases},weights:{...prefs.weights},sessions:{...prefs.sessions},lengths:{...prefs.lengths},intervals:stages.map(x=>+x.value),r2Gap:+gap.value,practice:+practice.value};
  Object.assign(next,{history:+history.value,heat:+heat.value,idle:+idle.value,drills:+drills.value});
  if(!collectContent(next))return;
  const span=calendarDistance(next.planStart,next.planEnd);
  if(!next.motto||span<0||span>3650||!next.weekdays.some(i=>(i-new Date(next.planStart).getUTCDay()+7)%7<=span))return alert('Use a nonempty title and a date range with at least one selected study day, up to ten years.');
  for(const [id,f] of Object.entries(phases)){
   next.phases[id]=readPhase(f);
   if(!next.phases[id])return alert('Check phase dates for '+id);
   next.phases[id]={...prefs.phases?.[id],...next.phases[id]};
  }
  for(const [id,x] of Object.entries(times))next.sessions[id]=x.value+':00+05:30';
  for(const [id,x] of timerFields)next.lengths[id]=+x.value;
  if((pomRunning()||lg('g27_pom_paused'))&&next.lengths[POM]!==lengths[POM])return alert('Finish the current timer before changing its duration.');
  if(next.intervals.some((n,i)=>i&&n<=next.intervals[i-1]))return alert('Use increasing review days.');
  const chosen=ranks.filter(r=>r.order.value).sort((a,b)=>a.order.value-b.order.value);
  if(!chosen.length||new Set(chosen.map(r=>+r.order.value)).size!==chosen.length)return alert('Choose at least one priority subject with unique order numbers.');
  for(const {s,weight} of ranks)next.weights[s.id]=+weight.value;
  for(const {s} of chosen)if(!s.total||s.done==null)return alert('Confirm total and opening count for '+s.name+' in Lectures first.');
  next.focus=chosen.map(r=>r.s.id);
  savePreferences(next)
 };
 return form
}
// Validate at the navigation boundary, never when archiving the raw record.
function resourceURL(value){
 if(typeof value!=='string')return null;
 try{
  const u=new URL(value);
  if(['https:','http:'].includes(u.protocol)&&!u.username&&!u.password)return u.href;
 }catch{}
 return null;
}
function resourceLibrary(){
 const key='g27_resources_v1',snapshot=localStorage.getItem(key);
 const items=snapshot!==null?lg(key):[
  {name:'The GATE Grind',url:'https://thegategrind.online/browse',desc:'Browse previous questions and topic practice',kind:'PYQs'},
  {name:'Curious Bytes',url:'https://curiousbytes.in/',desc:'Study resources and syllabus guides',kind:'Study'},
  {name:'Curious Bytes aptitude',url:'https://curiousbytes.in/gate-aptitude',desc:'Aptitude lessons and practice',kind:'Practice',subject:'apt1'},
  ...RESOURCES.map(r=>({...r,kind:'Study'}))
 ];
 // Keep supplemental links separate so opening or editing them never migrates a saved library.
 const extraKey='g27_resource_links_v1',extraSnapshot=localStorage.getItem(extraKey);
 const defaults=[
  {name:'ExamGOAL',url:'https://room.examgoal.com/',kind:'Study'},
  {name:'The GATE Grind home',url:'https://thegategrind.online/',kind:'Study'}
 ];
 if(!Array.isArray(items)||items.some(v=>!v||typeof v!=='object'||Array.isArray(v)))
  return div('card',['Could not read saved resources. Your data is unchanged.']);
 const extras=extraSnapshot!==null?lg(extraKey):defaults.filter(r=>!items.some(v=>resourceURL(v.url)===resourceURL(r.url)));
 if(!Array.isArray(extras)||extras.some(v=>!v||typeof v!=='object'||Array.isArray(v)))
  return div('card',['Could not read saved supplemental links. Your data is unchanged.']);
 return {key,snapshot,items,extraKey,extraSnapshot,extras,defaults,rows:[...items,...extras]};
}
function renderResources(){
 const library=resourceLibrary();
 if(!library.rows)return library;
 const {key,snapshot,items,extraKey,extraSnapshot,extras,defaults,rows}=library;
 const root=div('card master library',[el('h3','',['Resources and saved questions'])]);
 const f=el('form','entry');
 const title=settingInput(f,'Title','text','');
 const url=settingInput(f,'Link','url','',true,{placeholder:'https://…'});
 function dropdown(parent,label,options){
  const x=el('select','',options.map(([value,text])=>el('option','',[text],{value})));
  parent.append(el('label','',[label,x]));return x
 }
 const categories=['Study','PYQs','Practice','Retry','Reviewed','Notes'].map(t=>[t,t]);
 const save=el('button','primary',['Add Resource'],{type:'submit'});
 let editing=null;
 const cancel=btn('','Cancel',()=>{
  editing=null;f.reset();save.textContent='Add Resource';cancel.remove()
 });
 cancel.type='button';
 f.append(save);
 const filters=div('entry'),search=settingInput(filters,'Search','search','',false);
 const filter=dropdown(filters,'List',[['','All lists'],...categories]);
 const list=div('');root.append(f,filters,list);
 function commit(original,replacement){
  if(localStorage.getItem(key)!==snapshot||localStorage.getItem(extraKey)!==extraSnapshot)return alert('Resources changed in another tab. Reload first.');
  const supplemental=extras.includes(original);
  const next=(supplemental?extras:items).slice();
  if(!original)next.push(replacement);
  else if(replacement)next[next.indexOf(original)]=replacement;
  else next.splice(next.indexOf(original),1);
  // Remember suppressed defaults when a matching user link is edited or removed.
  if(!supplemental&&extraSnapshot===null&&extras.length<defaults.length&&!persistLocal(extraKey,extras))return;
  if(persistLocal(supplemental?extraKey:key,next))render()
 }
 f.onsubmit=e=>{
  e.preventDefault();
  const href=resourceURL(url.value);
  if(!href||!title.value.trim())return alert('Use a title and an HTTP or HTTPS link without credentials.');
  const unchanged=editing&&resourceURL(editing.url)===href;
  if(!unchanged&&rows.some(r=>resourceURL(r.url)===href))return alert('Already saved. Edit the existing link.');
  commit(editing,{...(editing||{kind:'Study'}),name:title.value.trim(),url:unchanged?editing.url:href})
 };
 function draw(){
  list.replaceChildren();
  rows.forEach(r=>{
   const text=v=>typeof v==='string'?v:JSON.stringify(v)??'';
   const tags=text(r.kind),name=text(r.name)||'Untitled resource';
   if(filter.value&&filter.value!==tags||![tags,name,r.url,r.desc,r.topic,r.subject&&calSubjectName(r.subject)].map(text).join(' ').toLowerCase().includes(search.value.trim().toLowerCase()))return;
   const href=resourceURL(r.url);
   const link=href?el('a','',[name],{href,target:'_blank',rel:'noopener noreferrer'}):
    div('blocked-link',[el('strong','',['Link disabled — unsafe or unsupported']),div('',[name]),el('code','',[text(r.url)||'(empty link)'])]);
   const row=div('libraryRow',[div('',[link,el('small','',[tags]),el('p','',[text(r.desc)])])]);
   const action=r.kind==='Retry'?'Reviewed':'Retry';
   row.append(btn('',action,()=>commit(r,{...r,kind:action})));
   row.append(btn('','Edit',()=>{
    editing=r;title.value=text(r.name);url.value=text(r.url);save.textContent='Save changes';f.append(cancel);title.focus()
   }),btn('','Remove',()=>{if(confirm('Remove '+name+' from your library?'))commit(r)}));
   list.append(row)
  });
  if(!list.children.length)list.append(el('p','',['No matching resources.']))
 }
 filters.oninput=draw;draw();return root
}
for(const tile of CORE_TILES)Object.assign(tile,prefs.tasks?.[tile.id]);
for(const gap of GAPS)Object.assign(gap,prefs.gaps?.[gap.id]);
for(const ph of PHASES)for(const s of ph.subjects){
 for(const n of prefs.extra?.[s.id]||[])if(!s.topics.some(t=>t.n===n))s.topics.push({n})
}
function contentEditor(form){
 const card=el('details','card',[el('summary','',['Daily tasks, syllabus additions and archived gaps'])]);
 form.append(card);
 const records=[];
 function record(group,obj,fields){
  const g=div('entry');card.append(g);
  const controls=Object.entries(fields).map(([key,label])=>[key,settingInput(g,label,'text',obj[key])]);
  records.push({group,id:obj.id,controls})
 }
 for(const task of CORE_TILES)record('tasks',task,{label:'Daily task',desc:'Instructions'});
 card.append(el('p','',['Add one item per line. Existing topics and progress are kept.']));
 const additions=allSubjects().map(s=>{
  const x=el('textarea','',[],{rows:2,placeholder:'New topics'});
  x.value=(prefs.extra?.[s.id]||[]).join('\n');
  card.append(el('label','',[s.name,x]));
  return {s,x}
 });
 const archive=el('h3','',['Archived gaps']);card.append(archive);
 for(const gap of GAPS)record('gaps',gap,{title:'Title',what:'Problem',fix:'Next step',dl:'Deadline'});
 return next=>{
  next.tasks={...prefs.tasks};next.gaps={...prefs.gaps};next.extra={...prefs.extra};
  for(const {group,id,controls} of records)next[group][id]={...next[group][id],...Object.fromEntries(controls.map(([k,x])=>[k,x.value.trim()]))};
  for(const {s,x} of additions){
   const names=x.value.split('\n').map(t=>t.trim()).filter(Boolean);
   const base=s.topics.map(t=>t.n).filter(n=>!prefs.extra?.[s.id]?.includes(n));
   const all=[...base,...names].map(n=>n.toLowerCase());
   if(new Set(all).size!==all.length||names.some(n=>n.includes('::'))){alert('Check duplicate topics or double colons in '+s.name);return false}
   if(prefs.extra?.[s.id]?.some(n=>!names.includes(n))&&!confirm('Hide removed topics in '+s.name+'? Their saved progress stays under the previous name.'))return false;
   next.extra[s.id]=names
  }
  return true
 }
}
