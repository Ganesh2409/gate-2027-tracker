const trackingStart=()=>lg('g27_elapsed_start')||'2026-02-23';
let reviewSubject='';
function examClock(){
 const paper=examPaper(),iso=examSessions[paper];
 const select=el('select','',Object.entries(examSessions).map(([id,time])=>
  el('option','',[id+' · '+fmtDate(time.slice(0,10))+' · '+time.slice(11,16)+' IST'],{value:id})
 ),{'aria-label':'Tentative GATE CS session'});
 select.value=paper;
 select.onchange=()=>{
  ls('g27_exam_session',select.value);
  if(examPaper()!==select.value)alert('Unable to save your session.');
  render()
 };
 const digits=div('stat-n examDigits',[],{role:'timer','aria-label':'Days, hours, minutes, seconds until GATE CS'});
 for(let i=0;i<4;i++){
  if(i)digits.append(el('span','examColon',[':']));
  digits.append(el('span','examPart',['00']))
 }
 const caption=div('stat-l examCaption',['GATE '+paper+' \u00b7 '+fmtDate(iso.slice(0,10)).split(' ').slice(0,2).join(' ')+' '+iso.slice(11,16)+' IST \u25be']);
 const clock=div('stat examClock',[digits,caption,select]);
 select.title='Days : hours : minutes : seconds \u00b7 Change tentative session';
 tickExam(clock);
 return clock
}
function tickExam(clock=document.querySelector('.examClock')){
 if(!clock)return;
 const t=Math.ceil(examRemaining()/1000);
 const values=[Math.floor(t/86400),Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60];
 clock.querySelectorAll('.examPart').forEach((node,i)=>{
  const val=String(values[i]).padStart(i?2:3,'0');
  if(node.textContent!==val)node.textContent=val
 });
 if(!t)clock.querySelector('.examCaption').textContent='Session started'
}
setInterval(()=>tickExam(),1000);

const reviewTasks={
 D3:'Recall the concept without notes. Check what you missed.',
 D7:'Solve '+(prefs.practice||5)+' topic PYQs without hints. Log the mistakes.',
 D14:'Try a timed mixed set and redo missed questions.',
 R1:'Rebuild a one-page subject summary from memory.',
 R2:'Solve a timed subject set and review every error.',
 R3:'Reattempt unresolved questions and review formulas.'
};
// First entries may create only one section. Keep defaults virtual.
function readMaster(){
 const stored=lg(masterKey);
 if(!stored)return null;
 const db={subjects:{},Daily:[],Mocks:[],Errors:[],...stored};
 if(!db.subjects||!Array.isArray(db.Daily)||db.Daily.some(r=>!r||typeof r.date!=='string'))return null;
 return db;
}
function subjectReviews(){
 const db=readMaster();
 if(!db)return [];
 const out=[];
 for(const s of masterSubjects(db)){
  const day=!s.r1?1:!s.r2?2:!s.r3?3:0;
  const dueDate=[null,s.finished,s.r1&&shiftDay(s.r1,r2Gap),s.due3][day];
  if(dueDate)out.push({kind:'subject',subj:s.id,topic:'Subject review',day,dueDate,overdue:dueDate<todayKey()})
 }
 return out
}
function openSubjectReview(id){
 reviewSubject=id;masterView='Revision';editorIndex=-1;TAB='master';ls('g27_tab',TAB);render();
 document.querySelector('.entry')?.scrollIntoView({block:'center'})
}
const openReviewPanels=new Set();
function reviewDisclosure(id,label){
 const panel=el('details','review-disclosure',[el('summary','',[label])]);
 panel.open=openReviewPanels.has(id);
 panel.ontoggle=()=>{
  if(!panel.isConnected)return;
  if(panel.open)openReviewPanels.add(id);else openReviewPanels.delete(id);
 };
 return panel;
}
function reviewPanel(compact){
 const due=calRevisionItemsForDate(todayKey());
 const box=reviewDisclosure(compact?'dashboard':'revision','Revision · '+due.length+' due or overdue');
 box.classList.add('card','master','reviewPanel');
 if(!due.length)box.append(el('p','',['Nothing due']));
 due.slice(0,compact?3:due.length).forEach(item=>box.append(calRevisionRow(item)));
 if(compact){
  box.append(btn('','Revision strategy & queue',()=>{TAB='revision';ls('g27_tab',TAB);render()}));
 }else{
  box.append(el('h3','',['Topic practice']),el('p','',['Start with same-day recall. Each interval counts from the date you learned the topic.']));
  for(const [key,task] of Object.entries(reviewTasks)){
   if(key==='R1')box.append(el('h3','',['Subject reviews']));
   const label={R1:'R1 · On completion',R2:'R2 · '+r2Gap+' days after R1',R3:'R3 · Before mocks and exam'}[key]||'Day '+reviewOffset(+key.slice(1));
   box.append(el('p','',[el('strong','',[label]),' — '+task]))
  }
  box.append(btn('primary','Schedule subject reviews',()=>openSubjectReview('cd')));
  const db=readMaster();
  if(db)for(const s of masterSubjects(db)){
   if(s.r3)continue;
   if(s.due3&&s.due3>=examSessions[examPaper()].slice(0,10)||s.finished&&!s.due3||s.due3&&s.due3<=todayKey()&&!s.r2){
    box.append(el('p','warn',[s.name+' · Check final review timing. ',btn('','Edit',()=>openSubjectReview(s.id))]))
   }
  }
 }
 return box
}
const calendarDistance=(a,b)=>(Date.parse(b)-Date.parse(a))/86400000;
const shiftDay=(d,n)=>new Date(Date.parse(d)+n*86400000).toISOString().slice(0,10);
function elapsedStat(){
 const box=statEl(daysElapsed(),'Elapsed days');
 const reset=btn('elapsedReset','↻',()=>{
  if(!confirm('Start the elapsed counter today? All study history stays unchanged.'))return;
  try{saveRaw('g27_elapsed_start',JSON.stringify(todayKey()));refreshElapsed()}
  catch{alert('Start date could not be saved. Check browser storage.')}
 });
 reset.title='Reset elapsed days only';reset.setAttribute('aria-label',reset.title);
 box.firstChild.replaceChildren(el('span','elapsedValue',[daysElapsed()]));
 box.firstChild.append(reset);
 return box
}
const longDay=d=>new Date(d+'T12:00').toLocaleDateString('en-GB',{dateStyle:'long'});
function refreshElapsed(){
 document.querySelectorAll('.elapsedValue').forEach(x=>x.textContent=daysElapsed());
}
setInterval(refreshElapsed,15000);
window.addEventListener('focus',refreshElapsed);
window.addEventListener('storage',refreshElapsed);
const masterKey='g27_master_v1', originalFocus=['cd','toc','coa','dl'],focusIds=prefs.focus||originalFocus;
const courseTotals={cd:19,dsa:22,os:28,toc:34,coa:35,dbms:37,dm:39,dl:43,algo:44,cn:59,maths:76};
const planStart=prefs.planStart||'2026-12-21',planEnd=prefs.planEnd||'2027-03-31';
function studyDays(a,b){
 const days=[];
 for(let d=a;d<=b;d=shiftDay(d,1))if(weekdays.includes(new Date(d).getUTCDay()))days.push(d);
 return days
}
const planDays=studyDays(planStart,planEnd);
// Keep targets independent of logs made during the plan.
function buildAllocation(db){
 const queue=focusIds.flatMap(id=>{
  const row=db.subjects[id]||{};
  const earlier=sumField(db.Daily.filter(r=>r.subject===id&&r.date<planStart),'lectures');
  return Array(Math.max(0,(row.total??courseTotals[id]??0)-(row.opening||0)-earlier)).fill(id)
 });
 return queue.map((id,i)=>({id,date:planDays[Math.floor(i*planDays.length/queue.length)]}))
}
const sumField=(rows,k)=>rows.reduce((v,r)=>v+(r[k]??0),0);
const percent=(a,b)=>a==null||!b?'—':+(100*a/b).toFixed(1)+'%';
let masterView='Lectures',reportDate='',editorIndex=-1;
function masterSubjects(db,allocation=buildAllocation(db)){
 return allSubjects().filter(s=>!['rev','mock','pyq'].includes(s.id)).map(({id,name})=>{
  const row={total:courseTotals[id],opening:originalFocus.includes(id)?0:null,...db.subjects[id]};
  const logs=db.Daily.filter(r=>r.subject===id).sort((a,b)=>a.date.localeCompare(b.date));
  const count=sumField(logs,'lectures'),done=row.opening==null?null:row.opening+count;
  const overTotal=row.total!=null&&(done??count)>row.total;
  const pending=row.total==null||done==null||overTotal?null:row.total-done;
  const target=row.target||allocation.filter(x=>x.id===id).at(-1)?.date;
  const finished=row.finished||(pending===0&&count?logs.filter(x=>x.lectures).at(-1)?.date:null);
  return {...row,id,name:id==='dsa'?'Data Structures':name,done,pending,target,finished,count,overTotal}
 }).sort((a,b)=>(a.total??(a.id==='cp'?12:Infinity))-(b.total??(b.id==='cp'?12:Infinity)));
}
function masterPanel(compact){
 const root=div('card master'),today=todayKey(),raw=localStorage.getItem(masterKey);
 let stored;
 try{stored=JSON.parse(raw)}catch{}
 const object=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 if(raw!==null&&(!object(stored)||
    ('subjects' in stored&&(!object(stored.subjects)||Object.values(stored.subjects).some(row=>!object(row))))||
    ['Daily','Mocks','Errors'].some(key=>(key!=='Errors'||['Errors','Reports'].includes(masterView))&&key in stored&&(!Array.isArray(stored[key])||
      stored[key].some(row=>!object(row)||typeof row.date!=='string'))))){
  root.append(el('p','warn',['Master Tracker could not read this saved record. Your data is unchanged.']));
  return root
 }
 const db={subjects:{},Daily:[],Mocks:[],Errors:[],...stored};
 const allocation=buildAllocation(db),subjects=masterSubjects(db,allocation);
 const subject=id=>subjects.find(s=>s.id===id),name=id=>subject(id)?.name;
 const pending=focusIds.reduce((n,id)=>n+(subject(id)?.pending??0),0);
 const days=studyDays(today<planStart?planStart:today,planEnd).length;
 const add=(...items)=>root.append(...items);
 const note=(t,c='')=>el('p',c,[t]);
 const heading=t=>el('h3','',[t]);
 function table(headers,rows){
  const line=(tag,r)=>el('tr','',r.map(v=>el(tag,v==='Behind'||v==='Overdue'?'warn':'',[v??'—'])));
  return div('scroll',[el('table','',[el('thead','',[line('th',headers)]),el('tbody','',rows.map(r=>line('td',r)))])])
 }
 function open(view,i=-1){
  masterView=view;editorIndex=i;TAB='master';ls('g27_tab',TAB);render()
 }
 add(heading(fmtDate(planEnd)+' · Study roadmap'),div('metrics',[
  [pending,'pending / '+allocation.length],[days,'study days'],[days?(pending/days).toFixed(2):'—','per study day'],[days?(weekdays.length*pending/days).toFixed(1):'—','per full week']
 ].map(([v,k])=>div('',[el('strong','',[v]),k]))),
 note(fmtDate(planStart)+' to '+fmtDate(planEnd)+' · '+weekdays.map(i=>weekNames[i]).join(', ')));
 if(planEnd>=examSessions[examPaper()].slice(0,10))add(note('This plan extends to or beyond the selected CS session on '+fmtDate(examSessions[examPaper()].slice(0,10))+'. Adjust dates in Settings.','warn'));
 const summary=list=>table(['Subject','Total','Done','Left','Progress','Target','Status'],list.map(s=>[
  s.name,s.total??(s.id==='cp'?'12+':null),s.done??(s.count?s.count+'+':null),s.pending,s.overTotal?null:percent(s.done,s.total),s.target,
  s.overTotal?'Check lecture counts':s.pending===0?'Complete':s.done==null?'Check baseline':s.target<today||allocation.filter(x=>x.id===s.id&&x.date<today).length>sumField(db.Daily.filter(r=>r.subject===s.id&&r.date>=planStart),'lectures')?'Behind':s.done?'In progress':'Not started'
 ]));
 if(compact){
  add(summary(subjects.filter(s=>focusIds.includes(s.id))),btn('primary','Open master tracker',()=>open('Lectures')));
  return root
 }
 add(div('switches',['Lectures','Daily','PYQs','Revision','Mocks'].map(v=>btn(masterView===v?'primary':'',v,()=>open(v)))));
 const view=masterView,rows=['Daily','Mocks','Errors'].includes(view)?db[view]:null,edit=rows?.[editorIndex]||{};
 const options=Object.fromEntries(subjects.map(s=>[s.id,s.name]));
 const yes={Yes:'Yes',No:'No'};
 const fields={
 Lectures:{total:['Exact total','number'],opening:['Completed before daily logs','number'],target:['Target','date']},
 Daily:{date:['Date','date',true],subject:['Subject',options,true],lectures:['Confirmed new lectures','number'],hours:['Study hours','number'],attempt:['PYQs solved','number'],correct:['Correct PYQs','number'],revision:['Revision done',yes],notes:['Notes updated',yes],hit:['Target met',yes],remarks:['Remarks','text']},
 PYQs:{available:['Total available','number'],prior:['Attempted before logs','number'],right:['Correct before logs','number'],retry:['Need reattempt now','number'],ids:['Reattempt question IDs','text']},
 Revision:{finished:['Subject completed','date'],due3:['R3 due before mock/exam','date'],r1:['R1 completed','date'],r2:['R2 completed','date'],r3:['R3 completed','date']},
 Mocks:{date:['Test date','date',true],title:['Test name','text',true],marks:['Marks / 100','number',true],attempt:['Attempted','number'],wrong:['Incorrect','number'],breakdown:['Subject-wise scores','text'],weak:['Weak areas','text']},
 Errors:{date:['Date','date',true],subject:['Subject',options,true],kind:['Mistake',Object.fromEntries(['Conceptual','Calculation','Silly mistake','Misinterpretation'].map(x=>[x,x])),true],topic:['Topic to practise','text',true],detail:['Question / correction','text'],resolved:['Resolved',yes,true]}
 };
 function form(){
  const f=el('form','entry'),inputs={};
  function field(k,[label,type,required]){
   const x=inputs[k]=typeof type==='object'?el('select','',[el('option','',['—'],{value:''}),...Object.entries(type).map(([v,t])=>el('option','',[t],{value:v}))]):el('input','',[],{type});
   x.name=k;x.required=!!required;
   if(type==='number'){x.min=k==='marks'?-100:0;x.step=['marks','hours'].includes(k)?'0.01':1;if(k==='marks')x.max=100;if(k==='hours')x.max=24}
   if(type==='date'&&!['target','due3'].includes(k))x.max=today;
   f.append(el('label','',[label,x]))
  }
  if(!rows)field('subject',['Subject',options,true]);
  Object.entries(fields[view]).forEach(([k,v])=>field(k,v));
  function populate(){
   const s=rows?edit:subject(inputs.subject.value);
   for(const k in fields[view]){
    const x=inputs[k];x.value=s[k]??(k==='date'?today:'');
    if(k==='target')x.value=db.subjects[s.id]?.target||'';if(k==='total')x.max=10000
   }
  }
  if(!rows){inputs.subject.value=[reviewSubject,...focusIds].find(id=>subject(id))||subjects[0]?.id||'';reviewSubject='';inputs.subject.onchange=populate}
  populate();
  f.append(el('button','primary',[editorIndex<0?'Save '+view:'Save changes'],{type:'submit'}));
  if(editorIndex>=0)f.append(btn('','Cancel',()=>open(view)));
  f.onsubmit=e=>{
   e.preventDefault();
   const r=Object.fromEntries(Object.entries(inputs).map(([k,x])=>[k,x.value.trim()===''?null:x.type==='number'?Number(x.value):x.value.trim()]));
   if(Object.entries(fields[view]).some(([k,v])=>v[2]&&!r[k]&&r[k]!==0))return alert('Complete required fields.');
   const s=subject(r.subject),other=rows?.filter((_,i)=>i!==editorIndex);
   if(localStorage.getItem(masterKey)!==raw)return alert('Another tab changed this tracker. Reload before saving.');
   if(rows){
    const keys=view==='Daily'?['date','subject']:view==='Mocks'?['date','title']:['date','subject','topic','kind','detail'];
    if(other.some(a=>keys.every(k=>String(a[k]).toLowerCase()===String(r[k]).toLowerCase())))return alert('Possible duplicate. Edit the existing row or distinguish the entry.');
    if(view==='Daily'){
     if(editorIndex>=0&&edit.subject!==r.subject){
      const previous=subject(edit.subject);
      if(db.subjects[edit.subject]?.finished&&edit.lectures>0)return alert('Check the original subject completion date in Revision before moving lectures.');
      if(previous?.prior!=null&&edit.attempt>0&&previous.retry>previous.prior+sumField(other.filter(a=>a.subject===edit.subject),'attempt'))
       return alert('Update the original subject reattempt count before moving PYQs.');
     }
     if(r.attempt==null&&r.lectures==null&&r.hours==null&&!r.revision&&!r.notes&&!r.hit&&!r.remarks)return alert('Enter at least one activity or remark.');
     if(s.retry!=null&&s.prior!=null&&s.retry>s.prior+sumField(other.filter(a=>a.subject===s.id),'attempt')+(r.attempt||0))return alert('Update the reattempt count first.');
     const completed=(s.opening??0)+sumField(other.filter(a=>a.subject===s.id),'lectures')+(r.lectures||0);
     if(s.total!=null&&completed>s.total)return alert('Completed lectures exceed the subject total.');
     if(db.subjects[s.id]?.finished&&s.total!=null&&s.total!==completed)return alert('Check the recorded subject completion date in Revision first.');
     if(r.correct!=null&&(r.attempt==null||r.correct>r.attempt))return alert('Check PYQ counts.');
     if(s.available!=null&&(s.prior||0)+sumField(other.filter(a=>a.subject===s.id),'attempt')+(r.attempt||0)>s.available)return alert('PYQs exceed available questions.');
    }
    if(r.wrong!=null&&(r.attempt==null||r.wrong>r.attempt))return alert('Check attempted and incorrect counts.');
    if(editorIndex<0)rows.push(r);else rows[editorIndex]={...edit,...r}
   }else{
    if(view==='Lectures'){
     if(focusIds.includes(s.id)&&(r.total==null||r.opening==null))return alert('A priority subject needs an exact total and confirmed opening count.');
     if(s.finished&&r.total!==s.count+r.opening)return alert('Check the completion date in Revision first.');
     if((s.total!=null&&s.total!==r.total||s.opening!=null&&s.opening!==r.opening)&&!confirm('Change confirmed counts for '+s.name+'? Daily entries will be preserved.'))return;
    }
    if(view==='Lectures'&&r.total!=null&&(r.total<1||r.total<s.count+(r.opening||0)||s.id==='cp'&&r.total<12))return alert('Check total and completed lectures.');
    if(view==='PYQs'){
     const n=(r.prior||0)+sumField(db.Daily.filter(x=>x.subject===s.id),'attempt');
     if(r.right!=null&&(r.prior==null||r.right>r.prior)||r.available!=null&&n>r.available||r.prior!=null&&r.retry>n)return alert('Check PYQ totals.');
    }
    if(view==='Revision'&&r.due3>=examSessions[examPaper()].slice(0,10)&&r.due3!==s.due3)return alert('Choose a final review before your exam.');
    if(view==='Revision'&&(r.finished&&(s.overTotal||s.pending>0)||r.r1&&(!r.finished||r.r1<r.finished)||r.r2&&(!r.r1||r.r2<r.r1)||r.r3&&(!r.r2||r.r3<r.r2)))return alert('Check lecture progress and revision order.');
    delete r.subject;db.subjects[s.id]={...db.subjects[s.id],...r}
   }
   const updated=rows?{...stored,[view]:rows}:{...stored,subjects:db.subjects};
   try{saveRaw(masterKey,JSON.stringify(updated))}catch{return alert('Storage unavailable. Changes were not saved.')}
   open(view)
  };
  return f
 }
 const tips={
 Lectures:'Exclude Daily entries from opening counts. Leave Target blank for a calculated deadline.',
 Daily:'One row per subject per day. Log new lectures and distinct PYQs. Enter hours separately from the timer.',
 PYQs:'Exclude Daily entries from prior counts. Leave unknown totals blank.',
 Revision:'R1 on completion. R2 '+r2Gap+' days after R1. Set R3 before your first mock or exam.',
 Errors:'Mark resolved after an independent retry.'
 };
 if(tips[view])add(note(tips[view]));
 if(view!=='Reports')add(form());
 if(view==='Lectures')add(summary(subjects));
 if(view==='Daily'||view==='Errors'||view==='Mocks'){
  const sorted=rows.map((r,i)=>({...r,i})).sort((a,b)=>a.date.localeCompare(b.date));
  add(table(['',...Object.values(fields[view]).map(x=>x[0]),...view==='Mocks'?['Accuracy','Δ marks']:[]],sorted.map((r,i)=>[
   btn('','Edit',()=>open(view,r.i)),...Object.keys(fields[view]).map(k=>k==='subject'?name(r[k]):r[k]),
   ...view==='Mocks'?[r.wrong==null?'—':percent(r.attempt-r.wrong,r.attempt),i?+(r.marks-sorted[i-1].marks).toFixed(2):'—']:[]
  ]).reverse()));
  if(!rows.length)add(note('No entries recorded in this section.'))
 }
 if(view==='PYQs')add(table(['Subject','Available','Attempted','Correct','Incorrect','Accuracy','Left','Retry','Question IDs'],subjects.map(s=>{
  const logs=db.Daily.filter(x=>x.subject===s.id);
  const n=s.prior==null?null:s.prior+sumField(logs,'attempt');
  const c=n==null||s.prior&&s.right==null||logs.some(r=>r.attempt&&r.correct==null)?null:(s.right||0)+sumField(logs,'correct');
  return [s.name,s.available,n,c,c==null?null:n-c,percent(c,n),n==null||s.available==null?null:s.available-n,s.retry,s.ids]
 })));
 if(view==='Revision'){
  const status=(due,actual)=>actual?'Done · '+actual:!due?'Unscheduled':(due<today?'Overdue · ':'Due · ')+due;
  add(table(['Subject','Completed','R1','R2','R3'],subjects.map(s=>[s.name,s.finished,status(s.finished,s.r1),status(s.r1&&shiftDay(s.r1,r2Gap),s.r2),status(s.due3,s.r3)])))
 }
 if(view==='Reports'){
  const anchor=reportDate||today,pick=el('input','',[],{type:'date',value:anchor});
  pick.onchange=()=>{reportDate=pick.value;open(view)};
  const monday=d=>shiftDay(d,-((new Date(d).getUTCDay()+6)%7));
  const week=monday(anchor),month=anchor.slice(0,7)+'-01',end=new Date(month);
  end.setUTCMonth(end.getUTCMonth()+1);
  const range=(a,b)=>allocation.filter(x=>x.date>=a&&x.date<=b);
  function mix(a,b){
   const list=range(a,b);
   return focusIds.map(id=>[name(id),list.filter(x=>x.id===id).length]).filter(x=>x[1]).map(x=>x.join(' × ')).join(', ')||'—'
  }
  add(heading('Reporting date'),pick,el('p','',[
   el('strong','',['Lectures']),' · Priority subjects only',el('br'),
   el('strong','',['Consistency']),' · Scheduled days with study activity logged in Daily',el('br'),
   el('strong','',['PYQ accuracy']),' · Correct answers ÷ logged attempts across all subjects',el('br'),
   el('em','',['Unlogged scheduled days count against consistency.'])
  ]));
  function report(title,a,b){
   const logs=db.Daily.filter(r=>r.date>=a&&r.date<=b),plan=range(a,b).length;
   const actual=logs.filter(r=>focusIds.includes(r.subject)&&r.lectures!=null);
   const n=actual.length?sumField(actual,'lectures'):null;
   const dates=studyDays(a,b<today?b:today);
   const active=dates.filter(d=>logs.some(r=>r.date===d&&(r.hours||r.lectures||r.attempt||r.revision==='Yes'||r.notes==='Yes'))).length;
   const behind=subjects.filter(s=>focusIds.includes(s.id)&&sumField(db.Daily.filter(r=>r.date>=planStart&&r.date<=b&&r.subject===s.id),'lectures')<allocation.filter(x=>x.id===s.id&&x.date<=b&&x.date<today).length);
   const weak=[...db.Errors.filter(r=>r.date<=b&&r.resolved!=='Yes').map(r=>r.topic),...db.Mocks.filter(r=>r.date>=a&&r.date<=b).map(r=>r.weak)].filter(Boolean);
   add(heading(title+' · '+a+' – '+b),table(['Plan','Logged','Completion','Consistency','PYQ accuracy'],[[plan,n,percent(n,plan),dates.length?active+'/'+dates.length+' · '+percent(active,dates.length):null,logs.some(r=>r.attempt&&r.correct==null)?null:percent(sumField(logs,'correct'),sumField(logs,'attempt'))]]),
   note('Behind · '+(behind.map(s=>s.name).join(', ')||'None')),
   note('Weak areas · '+(weak.join(', ')||'None recorded')))
  }
  report('Week',week,shiftDay(week,6));report('Month',month,shiftDay(end.toISOString().slice(0,10),-1));
  add(heading('Next week · '+shiftDay(week,7)),note(mix(shiftDay(week,7),shiftDay(week,13))),heading('Original weekly targets'));
  const schedule=[];
  for(let d=monday(planStart);d<=planEnd;d=shiftDay(d,7)){
   const b=shiftDay(d,6);
   schedule.push([d,range(d,b).length,mix(d,b)])
  }
  add(table(['Monday','Lectures','Focus'],schedule))
 }
 return root
}
