// ── g27-logic.js — State, helpers, timer, revision, computed ──
// Requires: g27-data.js loaded first

// ── localStorage ──────────────────────────────────────────────
function lg(k){try{const v=localStorage.getItem(k);return v!==null?JSON.parse(v):null}catch{return null}}
function ls(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}

// ── ACCURATE TIMER ────────────────────────────────────────────
function tElapsed(){const acc=lg('g27_acc')||0;const st=lg('g27_sta');if(!st)return acc;return acc+Math.floor((Date.now()-st)/1000)}
function tStart(){if(lg('g27_sta'))return;ls('g27_sta',Date.now());const std=lg('g27_studied')||{};std[todayKey()]=true;ls('g27_studied',std)}
function tPause(){ls('g27_acc',tElapsed());ls('g27_sta',null)}
function tSaveStop(){const td=todayKey();ls('g27_total_'+td,(lg('g27_total_'+td)||0)+tElapsed());ls('g27_acc',0);ls('g27_sta',null)}
function tReset(){ls('g27_acc',0);ls('g27_sta',null)}
function tRunning(){return!!lg('g27_sta')}
function tPaused(){return!tRunning()&&(lg('g27_acc')||0)>0}
function pomStart(s){if(lg('g27_pst'))return;ls('g27_ptot',s);ls('g27_pst',Date.now())}
function pomPause(){ls('g27_ptot',pomRem());ls('g27_pst',null)}
function pomRem(){const tot=lg('g27_ptot')||0;const st=lg('g27_pst');if(!st)return tot;return Math.max(0,tot-Math.floor((Date.now()-st)/1000))}
function pomRunning(){return!!lg('g27_pst')}
function pomReset(s){ls('g27_ptot',s);ls('g27_pst',null)}
function pomSaveStop(){
  const pomTotal=POM==='pom'?1500:POM==='short'?300:900;
  const elapsed=pomTotal-pomRem();
  if(elapsed>0){const td=todayKey();ls('g27_total_'+td,(lg('g27_total_'+td)||0)+elapsed);}
  pomReset(pomTotal);
}

// ── REVISION REMINDERS ────────────────────────────────────────
function revSchedule(subjId,topicName){
  const data=lg('g27_revs')||{};
  const k=subjId+'::'+topicName;
  if(data[k])return;
  data[k]={scheduledOn:todayKey(),done:{}};
  ls('g27_revs',data);
}
function revGetDueToday(){
  const data=lg('g27_revs')||{};
  const today=todayKey();
  const due=[];
  Object.entries(data).forEach(([k,item])=>{
    const base=new Date(item.scheduledOn);
    REV_DAYS.forEach(d=>{
      const due_date=new Date(base);due_date.setDate(base.getDate()+d);
      const dk=dateKey(due_date);
      if(dk===today&&!item.done[d]){
        const parts=k.split('::');
        due.push({key:k,subj:parts[0],topic:parts[1],day:d,doneKey:d});
      }
    });
  });
  return due;
}
function revMarkDone(topicKey,dayNum){
  const data=lg('g27_revs')||{};
  if(!data[topicKey])return;
  data[topicKey].done[dayNum]=true;
  ls('g27_revs',data);
}
function revGetHighlighted(){
  const data=lg('g27_revs')||{};
  const today=todayKey();
  const highlighted=new Set();
  Object.entries(data).forEach(([k,item])=>{
    const base=new Date(item.scheduledOn);
    REV_DAYS.forEach(d=>{
      const dd=new Date(base);dd.setDate(base.getDate()+d);
      const dk=dateKey(dd);
      if(dk<=today&&!item.done[d])highlighted.add(k);
    });
  });
  return highlighted;
}

// ── MANUAL REVISION SYSTEM ───────────────────────────────────
function getRevDueToday_manual(){
  const data=lg('g27_rev_manual')||{};
  const today=todayKey();
  const due=[];
  Object.entries(data).forEach(([k,item])=>{
    const base=new Date(item.learnedOn);
    REV_DAYS.forEach(d=>{
      const dd=new Date(base);dd.setDate(base.getDate()+d);
      const dk=dateKey(dd);
      if(dk===today&&!(item.done&&item.done[d])){
        const parts=k.split('::');
        due.push({key:k,subj:parts[0],topic:parts[1],day:d});
      }
    });
  });
  return due;
}

// ── NOTIFICATIONS ─────────────────────────────────────────────
function setupNotifications(){setInterval(checkNotifTime,10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden)checkNotifTime();});}
function to12h(t){const p=(t||'09:00').split(':');let h=parseInt(p[0]||'9',10),m=p[1]||'00';const ampm=h>=12?'PM':'AM';let hh=h%12;if(hh===0)hh=12;return{hour:String(hh),minute:String(m).padStart(2,'0'),ampm};}
function from12h(hour,minute,ampm){let h=parseInt(hour||'9',10);if(ampm==='AM'&&h===12)h=0;if(ampm==='PM'&&h!==12)h+=12;return String(h).padStart(2,'0')+':'+String(minute||'00').padStart(2,'0');}
function ensureAudio(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;if(!window.g27AudioCtx)window.g27AudioCtx=new AC();const ctx=window.g27AudioCtx;if(ctx.state==='suspended')ctx.resume();return ctx;}catch(e){return null;}}
function playKrishnaFlute(){const ctx=ensureAudio();if(!ctx)return;const now=ctx.currentTime,notes=[659.25,739.99,830.61,987.77,1108.73,987.77,830.61,739.99,659.25];notes.forEach((freq,i)=>{const t=now+i*0.16,osc=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();osc.type='sine';osc.frequency.setValueAtTime(freq,t);f.type='lowpass';f.frequency.setValueAtTime(2600,t);f.Q.setValueAtTime(8,t);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.95,t+0.018);g.gain.exponentialRampToValueAtTime(0.0001,t+0.18);osc.connect(f);f.connect(g);g.connect(ctx.destination);osc.start(t);osc.stop(t+0.2);});}
function showScreenToast(title,body){const old=document.querySelector('.screen-toast');if(old)old.remove();const toast=document.createElement('div');toast.className='screen-toast';const t=document.createElement('div');t.className='screen-toast-title';t.textContent=title||'GATE 2027 Reminder 📚';const b=document.createElement('div');b.className='screen-toast-body';b.textContent=body||'Time to study.';toast.appendChild(t);toast.appendChild(b);document.body.appendChild(toast);setTimeout(()=>{if(toast&&toast.parentNode)toast.remove();},12000);}
function fireStudyNotification(n,body){const title=n.title||'GATE 2027 Reminder 📚';const msg=body||'Open your GATE tracker and complete the next action.';playKrishnaFlute();showScreenToast(title,msg);if(('Notification'in window)&&Notification.permission==='granted'){try{new Notification(title,{body:msg,silent:true,requireInteraction:true,tag:'g27_'+(n.id||title)});}catch(e){}}}
function checkNotifTime(){if(!lg('g27_notif_on'))return;const now=new Date();const hh=String(now.getHours()).padStart(2,'0');const mm=String(now.getMinutes()).padStart(2,'0');const cur=hh+':'+mm;const saved=lg('g27_notifs');const notifs=Array.isArray(saved)?saved:(lg('g27_notif_times')||['06:00','13:30','21:00']).map((t,i)=>({id:'legacy_'+i,time:t,title:i===0?'Morning Revision':'GATE Study Reminder'}));const dueNow=notifs.filter(n=>n&&n.time===cur);if(!dueNow.length)return;dueNow.forEach((n,idx)=>{const nk='g27_nk_'+todayKey()+'_'+hh+mm+'_'+(n.id||idx);if(lg(nk))return;ls(nk,true);fireStudyNotification(n,'Open your GATE tracker and complete the next action.');});}

// ── DATE / HELPERS ────────────────────────────────────────────
function todayKey(){return dateKey(new Date())}
function coreLogicSelfCheck(){
 const k=todayKey();
 const checks={
  todayKeyFormat:/^\d{4}-\d{2}-\d{2}$/.test(k),
  tileDailyKey:'g27_tile_done_'+k,
  winDailyKey:'g27_win_'+k,
  noteDailyKey:'g27_note_'+k,
  dynamicPhaseMap:typeof getPhaseSubjects==='function',
  nextActionsScope:typeof getRevisionActions==='function'&&typeof getMissedDppActions==='function'
 };
 try{console.log('GATE tracker core self-check',checks);}catch(e){}
 return checks;
}
function dateKey(d){return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}
function examPaper(){const id=lg('g27_exam_session');return Object.hasOwn(examSessions,id)?id:'CS1'}
function examRemaining(){return Math.max(0,Date.parse(examSessions[examPaper()])-Date.now())}
function daysLeft(){return Math.floor(examRemaining()/86400000)}
function daysElapsed(){return Math.max(0,calendarDistance(trackingStart(),todayKey()))}
function fmtSecs(s){const h=Math.floor(s/3600),m=Math.floor((s%3600)/60),sc=s%60;return(h>0?String(h).padStart(2,'0')+':':'')+String(m).padStart(2,'0')+':'+String(sc).padStart(2,'0')}
function fmtDate(k){try{const[y,mo,d]=k.split('-');return new Date(+y,+mo-1,+d).toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})}catch{return k}}
function getStreak(){let s=0;const d=new Date();const std=lg('g27_studied')||{};for(let i=0;i<365;i++){const k=dateKey(new Date(d));if(std[k])s++;else if(i>0)break;d.setDate(d.getDate()-1);}return s}

// ── STATE ─────────────────────────────────────────────────────
let TAB=lg('g27_tab')||'dashboard'; if(TAB==='tests') TAB='dashboard';
let DARK=lg('g27_dark')||false;
let QI=Math.floor(Date.now()/(12*60*60*1000))%QUOTES.length;
let POM='free';
let EXP=null,EXS=null;
let REV_EXP=null;
let SAVED=false;
let NOTE_VAL=lg('g27_note_'+todayKey())||'';
let NOTE_SAVED=false;
let NOTE_TITLE='';
let NOTE_CONTENT='';
let NOTE_DRAG_SRC=null;
let ML_SUBJ='',ML_MISTAKE='',ML_REASON='',ML_FIX='';
let NOTE_SEARCH='';
let DRAG_SRC=null;
let CUSTOM_INPUT='';
let APP_DAY=todayKey();
// PYQ Score Tracker state
let PYQ_PAPER='GATE CS 2024';
let PYQ_SCORE='';
let PYQ_TOTAL='65';

function ensureDailyRollover(){
 const now=todayKey();
 const last=lg('g27_last_active_day')||now;
 if(last!==now){
  APP_DAY=now;
  ls('g27_last_active_day',now);
  CUSTOM_INPUT='';
  NOTE_VAL=lg('g27_note_'+now)||'';
  NOTE_TITLE='';
  NOTE_CONTENT='';
  NOTE_SAVED=false;
  SAVED=false;
  DRAG_SRC=null;
  NOTE_DRAG_SRC=null;
  SUBJECT_DRAG=null;
  ML_SUBJ='';ML_MISTAKE='';ML_REASON='';ML_FIX='';
  NOTE_SEARCH='';
  PYQ_SCORE='';
  return true;
 }
 APP_DAY=now;
 ls('g27_last_active_day',now);
 return false;
}

// ── FLOATING TIMER STATE ─────────────────────────────────────
let FT_EL=null,FT_TIME=null,FT_BTN_PRIMARY=null,FT_BTN_SAVE=null,FT_BTN_RESET=null,FT_OP_RANGE=null,FT_OP_VAL=null,FT_DRAG=null;
let FT_DRAGGING=false,FT_DRAG_DX=0,FT_DRAG_DY=0;
let FT_MOVE_HANDLER=null,FT_UP_HANDLER=null;
const FT_POS_KEY='g27_float_timer_pos';
const FT_OP_KEY='g27_float_timer_opacity';

function getFloatPos(){
  const p=lg(FT_POS_KEY);
  if(p&&typeof p.x==='number'&&typeof p.y==='number')return p;
  return {x:window.innerWidth-236,y:120};
}
function setFloatOpacity(op){
  const clamped=Math.max(20,Math.min(100,Number(op)||92));
  ls(FT_OP_KEY,clamped);
  if(FT_EL)FT_EL.style.opacity=(clamped/100).toFixed(2);
  if(FT_OP_VAL)FT_OP_VAL.textContent=clamped+'%';
  if(FT_OP_RANGE&&String(FT_OP_RANGE.value)!==String(clamped))FT_OP_RANGE.value=String(clamped);
}
function ensureFloatTimer(){
  if(FT_EL)return;
  FT_EL=document.createElement('div');FT_EL.className='float-timer hidden';

  FT_DRAG=document.createElement('div');FT_DRAG.className='float-drag';FT_DRAG.textContent='⋮⋮';
  FT_TIME=document.createElement('div');FT_TIME.className='float-time';FT_TIME.textContent='00:00';
  const row1=document.createElement('div');row1.className='float-row';
  FT_BTN_PRIMARY=document.createElement('button');FT_BTN_PRIMARY.className='float-btn pause';FT_BTN_PRIMARY.textContent='Pause';
  FT_BTN_SAVE=document.createElement('button');FT_BTN_SAVE.className='float-btn save';FT_BTN_SAVE.textContent='Save & Stop';
  row1.appendChild(FT_BTN_PRIMARY);row1.appendChild(FT_BTN_SAVE);

  const row2=document.createElement('div');row2.className='float-row single';
  FT_BTN_RESET=document.createElement('button');FT_BTN_RESET.className='float-btn reset';FT_BTN_RESET.textContent='Reset';
  row2.appendChild(FT_BTN_RESET);

  const opWrap=document.createElement('div');opWrap.className='float-op-wrap';
  const opLbl=document.createElement('div');opLbl.className='float-op-lbl';opLbl.textContent='Opacity Slider';
  const opRow=document.createElement('div');opRow.className='float-op-row';
  FT_OP_RANGE=document.createElement('input');FT_OP_RANGE.type='range';FT_OP_RANGE.min='20';FT_OP_RANGE.max='100';FT_OP_RANGE.step='1';FT_OP_RANGE.className='float-op-range';
  FT_OP_VAL=document.createElement('div');FT_OP_VAL.className='float-op-val';FT_OP_VAL.textContent='92%';
  opRow.appendChild(FT_OP_RANGE);opRow.appendChild(FT_OP_VAL);
  opWrap.appendChild(opLbl);opWrap.appendChild(opRow);

  FT_EL.appendChild(FT_DRAG);FT_EL.appendChild(FT_TIME);FT_EL.appendChild(row1);FT_EL.appendChild(row2);FT_EL.appendChild(opWrap);
  document.body.appendChild(FT_EL);

  const pos=getFloatPos();
  FT_EL.style.left=Math.max(0,Math.min(window.innerWidth-220,pos.x))+'px';
  FT_EL.style.top=Math.max(0,Math.min(window.innerHeight-56,pos.y))+'px';

  setFloatOpacity(lg(FT_OP_KEY)||92);

  FT_OP_RANGE.addEventListener('input',e=>setFloatOpacity(e.target.value));

  FT_BTN_PRIMARY.addEventListener('click',()=>{
    if(tRunning())tPause();
    else if(tPaused())tStart();
    updateFloatingTimerUI();
    render();
  });
  FT_BTN_SAVE.addEventListener('click',()=>{
    tSaveStop();
    SAVED=true;
    setTimeout(()=>{SAVED=false;render();},2000);
    updateFloatingTimerUI();
    render();
  });
  FT_BTN_RESET.addEventListener('click',()=>{
    tReset();
    updateFloatingTimerUI();
    render();
  });

  FT_DRAG.addEventListener('mousedown',e=>{
    e.preventDefault();
    FT_DRAGGING=true;
    FT_DRAG.classList.add('dragging');
    const rect=FT_EL.getBoundingClientRect();
    FT_DRAG_DX=e.clientX-rect.left;
    FT_DRAG_DY=e.clientY-rect.top;
    if(!FT_MOVE_HANDLER){
      FT_MOVE_HANDLER=(ev)=>{
        if(!FT_DRAGGING)return;
        let nx=ev.clientX-FT_DRAG_DX;
        let ny=ev.clientY-FT_DRAG_DY;
        nx=Math.max(0,Math.min(window.innerWidth-FT_EL.offsetWidth,nx));
        ny=Math.max(0,Math.min(window.innerHeight-FT_EL.offsetHeight,ny));
        FT_EL.style.left=nx+'px';
        FT_EL.style.top=ny+'px';
      };
    }
    if(!FT_UP_HANDLER){
      FT_UP_HANDLER=()=>{
        if(!FT_DRAGGING)return;
        FT_DRAGGING=false;
        FT_DRAG.classList.remove('dragging');
        const rect=FT_EL.getBoundingClientRect();
        ls(FT_POS_KEY,{x:Math.round(rect.left),y:Math.round(rect.top)});
      };
    }
    document.addEventListener('mousemove',FT_MOVE_HANDLER);
    document.addEventListener('mouseup',FT_UP_HANDLER,{once:true});
  });

  window.addEventListener('resize',()=>{
    if(!FT_EL)return;
    const rect=FT_EL.getBoundingClientRect();
    const nx=Math.max(0,Math.min(window.innerWidth-FT_EL.offsetWidth,rect.left));
    const ny=Math.max(0,Math.min(window.innerHeight-FT_EL.offsetHeight,rect.top));
    FT_EL.style.left=nx+'px';
    FT_EL.style.top=ny+'px';
  });
}
function updateFloatingTimerUI(){
  ensureFloatTimer();
  const show=tRunning()||tPaused();
  FT_EL.classList.toggle('hidden',!show);
  if(!show)return;
  const elapsed=tElapsed();
  FT_TIME.textContent=fmtSecs(elapsed);
  FT_TIME.className='float-time'+(tRunning()?' run':tPaused()?' paused':'');
  if(tRunning()){
    FT_BTN_PRIMARY.textContent='Pause';
    FT_BTN_PRIMARY.className='float-btn pause';
  }else{
    FT_BTN_PRIMARY.textContent='Resume';
    FT_BTN_PRIMARY.className='float-btn resume';
  }
}

// ── DOM HELPERS ───────────────────────────────────────────────
function el(tag,cls,children,attrs){
  const e=document.createElement(tag);
  if(cls)e.className=cls;
  if(attrs)Object.entries(attrs).forEach(([k,v])=>{if(k.startsWith('on'))e.addEventListener(k.slice(2).toLowerCase(),v);else if(k==='style')e.style.cssText=v;else e.setAttribute(k,v)});
  if(children)children.forEach(c=>{if(c==null||c===false||c==='')return;e.appendChild(typeof c==='string'||typeof c==='number'?document.createTextNode(String(c)):c)});
  return e;
}
function div(cls,ch,at){return el('div',cls,ch,at)}
function btn(cls,text,cb){const b=el('button',cls,[text]);b.addEventListener('click',cb);return b}
function chk(checked,cb){const c=document.createElement('input');c.type='checkbox';c.checked=checked;c.style.cssText='width:17px;height:17px;accent-color:var(--acc);cursor:pointer;flex-shrink:0';c.addEventListener('change',cb);return c}
function sbox(val,lbl,acc){const b=div('sbox');const v=div('sbox-v');v.textContent=String(val);if(acc)v.style.color='var(--acc)';b.appendChild(v);const l=div('sbox-l');l.textContent=lbl;b.appendChild(l);return b}
function isDataEntryActive(){const a=document.activeElement;if(!a)return false;const tag=(a.tagName||'').toLowerCase();return tag==='input'||tag==='textarea'||tag==='select'||a.isContentEditable;}
function pbr(pct,g){const b=div('pbg');const f=div('pf'+(g&&pct===100?' g':''));f.style.width=pct+'%';b.appendChild(f);return b}
function statEl(val,lbl,acc){const s=div('stat');const n=div('stat-n'+(acc?' acc':''));n.textContent=String(val);if(acc)n.style.color='var(--acc)';s.appendChild(n);const l=div('stat-l');l.textContent=lbl;s.appendChild(l);return s}

// ── COMPUTED ──────────────────────────────────────────────────
function subPct(subj){const t=lg('g27_topics')||{};return subj.topics.length?Math.round(subj.topics.filter(tp=>t[subj.id+'::'+tp.n]).length/subj.topics.length*100):0}
function phPct(ph){let tot=0,dn=0;getPhaseSubjects(ph).forEach(s=>{const t=lg('g27_topics')||{};tot+=s.topics.length;dn+=s.topics.filter(tp=>t[s.id+'::'+tp.n]).length});return tot?Math.round(dn/tot*100):0}
function ovPct(){let tot=0,dn=0;const t=lg('g27_topics')||{};PHASES.forEach(p=>getPhaseSubjects(p).forEach(s=>{tot+=s.topics.length;dn+=s.topics.filter(tp=>t[s.id+'::'+tp.n]).length}));return tot?Math.round(dn/tot*100):0}
function phStatus(ph){const n=new Date();return n>ph.end?'done':n>=ph.start?'active':'upcoming'}

// ── DYNAMIC PHASE SUBJECTS ───────────────────────────────────
let SUBJECT_DRAG=null;
function allSubjects(){return PHASES.flatMap(p=>p.subjects.map(s=>({...s,defaultPhase:p.id})));}
function defaultPhaseForSubject(subjId){const hit=allSubjects().find(s=>s.id===subjId);return hit?hit.defaultPhase:null;}
function subjectPhaseMap(){return lg('g27_subject_phase')||{};}
function getSubjectPhase(subjId){const m=subjectPhaseMap();return m[subjId]||defaultPhaseForSubject(subjId);}
function moveSubjectToPhase(subjId,phaseId){const m=subjectPhaseMap();const def=defaultPhaseForSubject(subjId);if(phaseId===def)delete m[subjId];else m[subjId]=phaseId;ls('g27_subject_phase',m);EXP=phaseId;EXS=null;}
function getPhaseSubjects(ph){return allSubjects().filter(s=>getSubjectPhase(s.id)===ph.id);}
function subjectShortName(name){return name.replace('Data Structures & Algorithms','DSA').replace('Data Structure & Programming','DSA').replace('Database Management Systems','DBMS').replace('Computer Organisation & Architecture','COA').replace('Operating Systems','OS').replace('Computer Networks','CN').replace('Theory of Computation','TOC').replace('Engineering Mathematics','Maths').replace('Discrete Mathematics','DM').replace('General Aptitude','Aptitude').replace('Compiler Design','CD').replace('C Programming','C');}
function phaseTitle(ph){const idx=PHASES.findIndex(p=>p.id===ph.id)+1;const subs=getPhaseSubjects(ph).map(s=>subjectShortName(s.name));if(!subs.length)return 'Phase '+idx+' — Empty';const shown=subs.slice(0,4).join(' + ');return 'Phase '+idx+' — '+shown+(subs.length>4?' + '+(subs.length-4)+' more':'');}

// ── v16 HELPER FUNCTIONS ──────────────────────────────────────
function daysSince(k){if(!k)return 999;try{const[y,mo,d]=k.split('-').map(Number);const s=new Date(y,mo-1,d);s.setHours(0,0,0,0);const n=new Date();n.setHours(0,0,0,0);return Math.max(0,Math.floor((n-s)/86400000));}catch{return 999;}}
function updateSubjTouch(subjId){const lt=lg('g27_subj_last_touch')||{};lt[subjId]=todayKey();ls('g27_subj_last_touch',lt);}
function hasStudyOn(k){const std=lg('g27_studied')||{};if(std[k])return true;if((lg('g27_total_'+k)||0)>0)return true;const td=lg('g27_tile_done_'+k)||{};if(Object.values(td).some(Boolean))return true;const win=lg('g27_win_'+k)||{};if(Object.values(win).some(Boolean))return true;const cards=lg('g27_note_cards')||[];if(Array.isArray(cards)&&cards.some(c=>c.date===k))return true;const mistakes=lg('g27_mistakes')||[];if(Array.isArray(mistakes)&&mistakes.some(m=>m.date===k))return true;return false;}
function markStudiedToday(){const std=lg('g27_studied')||{};std[todayKey()]=true;ls('g27_studied',std);}
function resetTodayData(){
 const td=todayKey();
 tReset();
 ls('g27_total_'+td,0);
 ls('g27_win_'+td,{lecture:false,dpp:false,recall:false,pyq:false});
 ls('g27_tile_done_'+td,{});
 ls('g27_custom_'+td,[]);
 const std=lg('g27_studied')||{};
 delete std[td];
 ls('g27_studied',std);
 SAVED=false;
 render();
}
function daysWithoutStudy(){const today=new Date();for(let i=0;i<365;i++){const d=new Date(today);d.setDate(today.getDate()-i);if(hasStudyOn(dateKey(d)))return i;}return 365;}
function lastStudyFmt(){const today=new Date();for(let i=0;i<365;i++){const d=new Date(today);d.setDate(today.getDate()-i);if(hasStudyOn(dateKey(d))){if(i===0)return 'Today';if(i===1)return 'Yesterday';return i+' days ago';}}return 'Never';}
function getBacklogs(){const topics=lg('g27_topics')||{};const dpps=lg('g27_dpps')||{};const now=new Date();now.setHours(23,59,59,999);let pl=0,pd=0,pq=0;PHASES.forEach(ph=>{if(ph.start>now)return;getPhaseSubjects(ph).forEach(s=>s.topics.forEach(tp=>{const tk=s.id+'::'+tp.n,dk=s.id+'::dpp::'+tp.n,qk=s.id+'::pyq::'+tp.n;if(!topics[tk])pl++;else{if(!dpps[dk])pd++;if(!dpps[qk])pq++;}}));});return{pendingLectures:pl,pendingDPPs:pd,pendingPYQs:pq};}
function getMissedDppActions(){const topics=lg('g27_topics')||{};const dpps=lg('g27_dpps')||{};const now=new Date();now.setHours(23,59,59,999);const actions=[];PHASES.forEach(ph=>{if(ph.start>now)return;getPhaseSubjects(ph).forEach(s=>s.topics.forEach(tp=>{const tk=s.id+'::'+tp.n,dk=s.id+'::dpp::'+tp.n;if(topics[tk]&&!dpps[dk])actions.push({type:'DPP',text:tp.n+' ('+subjectShortName(s.name).split(' ')[0]+')',key:dk,kind:'dpp'});}));});return actions;}
function getRevisionActions(){const actions=[];getRevDueToday_manual().forEach(r=>actions.push({type:'REVISION',text:r.topic+' ('+r.subj.toUpperCase()+') — Day '+r.day,key:r.key,day:r.day,kind:'manualRev'}));revGetDueToday().forEach(r=>actions.push({type:'REVISION',text:r.topic+' ('+r.subj.toUpperCase()+') — Day '+r.day,key:r.key,day:r.day,kind:'autoRev'}));return actions;}
function getAllNextActions(){return [...getRevisionActions(),...getMissedDppActions()];}
function getDoNext(){return getAllNextActions().slice(0,3);}
function completeNextAction(action){if(!action)return;if(action.kind==='dpp'){const d=lg('g27_dpps')||{};d[action.key]=true;ls('g27_dpps',d);}else if(action.kind==='manualRev'){const md=lg('g27_rev_manual')||{};if(md[action.key]){md[action.key].done=md[action.key].done||{};md[action.key].done[action.day]=true;ls('g27_rev_manual',md);}}else if(action.kind==='autoRev'){revMarkDone(action.key,action.day);}markStudiedToday();}
function getWinCondition(){return lg('g27_win_'+todayKey())||{lecture:false,dpp:false,recall:false,pyq:false};}
function setWinFlag(key,val){const w=getWinCondition();w[key]=val;ls('g27_win_'+todayKey(),w);if(val)markStudiedToday();}
function winScore(){const w=getWinCondition();return(w.lecture?25:0)+(w.dpp?25:0)+(w.recall?25:0)+(w.pyq?25:0);}
function studyMode(){const d=daysLeft();if(d>=180)return{mode:'Krishna Kala',emoji:'🕰️',color:'var(--suc)',meaning:'Time for guidance, learning and building clarity'};if(d>=75)return{mode:'Arjuna Tapasya',emoji:'🏹',color:'var(--acc)',meaning:'Time for focused practice, discipline and precision'};return{mode:'Kurukshetra Sankalpa',emoji:'⚔️',color:'var(--dan)',meaning:'Time for final battle, revision and fearless execution'};}
function marksCoverage(){let cov=0;const weights=SUBJECT_WEIGHTS;PHASES.forEach(ph=>getPhaseSubjects(ph).forEach(s=>{const w=weights[s.id];if(!w)return;const pct=subPct(s);cov+=w*(pct/100);}));return Math.round(cov)}
function daysSinceLastTouch(){const lt=lg('g27_subj_last_touch')||{};return REV_SUBJECTS_LIST.map(s=>({name:s.name.split(' ')[0],fullName:s.name,id:s.id,days:daysSince(lt[s.id])})).filter(x=>x.days<999).sort((a,b)=>b.days-a.days).slice(0,6);}
function revPriorityQueue(){const lt=lg('g27_subj_last_touch')||{};return REV_SUBJECTS_LIST.map(s=>{const w=SUBJECT_WEIGHTS[s.id]||5;const days=daysSince(lt[s.id]);const priority=days*w;return{name:s.name.split(' ')[0],id:s.id,days,priority};}).filter(x=>x.days<999).sort((a,b)=>b.priority-a.priority).slice(0,4);}
function forgottenTopics(){const lt=lg('g27_subj_last_touch')||{};return REV_SUBJECTS_LIST.filter(s=>lt[s.id]&&daysSince(lt[s.id])>10).map(s=>({name:s.name.split(' ')[0],days:daysSince(lt[s.id])})).sort((a,b)=>b.days-a.days);}
function phExpectedCompletion(ph){const topics=lg('g27_topics')||{};const subs=getPhaseSubjects(ph);const done=subs.flatMap(s=>s.topics.filter(tp=>topics[s.id+'::'+tp.n])).length;const total=subs.flatMap(s=>s.topics).length;const remaining=total-done;if(remaining===0)return'Complete ✓';const elapsed=daysElapsed();if(elapsed===0||done===0)return'—';const pace=done/elapsed;const daysNeeded=Math.ceil(remaining/pace);return'~'+daysNeeded+' days at current pace';}
function executionScore(){const d=lg('g27_tile_done_'+todayKey())||{};let s=0;['c1','c2','c3','c4'].forEach(k=>{if(d[k])s+=25});return s}
function weakSubjects(){let arr=[];PHASES.forEach(p=>getPhaseSubjects(p).forEach(s=>arr.push({name:s.name,p:subPct(s)})));return arr.sort((a,b)=>a.p-b.p).slice(0,5)}
function drillTopics(){
  const topics=lg('g27_topics')||{};
  const now=new Date();now.setHours(23,59,59,999);
  const items=[];
  PHASES.forEach(ph=>{
    if(ph.start>now)return;
    getPhaseSubjects(ph).forEach(s=>{
      const w=SUBJECT_WEIGHTS[s.id]||0;
      if(!w)return;
      const completion=subPct(s);
      const drillScore=w*(1-completion/100);
      s.topics.forEach(tp=>{
        if(!topics[s.id+'::'+tp.n])
          items.push({topicName:tp.n,subjId:s.id,subjName:s.name,weight:w,completion,drillScore,topicKey:s.id+'::'+tp.n});
      });
    });
  });
  items.sort((a,b)=>b.drillScore-a.drillScore||b.weight-a.weight);
  return items.slice(0,5);
}

// ── REVISION OVERDUE HELPER (Feature 4) ──────────────────────
function getOverdueRevisions(){
  const data=lg('g27_revs')||{};
  const today=new Date();today.setHours(0,0,0,0);
  const overdues=[];
  Object.entries(data).forEach(([k,item])=>{
    const base=new Date(item.scheduledOn);
    REV_DAYS.forEach(d=>{
      if(item.done&&item.done[d])return;
      const dd=new Date(base);dd.setDate(base.getDate()+d);dd.setHours(0,0,0,0);
      const daysPast=Math.floor((today-dd)/86400000);
      if(daysPast>=3){
        const parts=k.split('::');
        overdues.push({topicKey:k,subjId:parts[0],topicName:parts[1]||k,revDay:d,daysPast});
      }
    });
  });
  return overdues.sort((a,b)=>b.daysPast-a.daysPast);
}
