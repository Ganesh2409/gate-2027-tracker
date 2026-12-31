// ── g27-logic.js — State, helpers, timer, revision, computed ──
// Requires: g27-data.js loaded first

// ── localStorage ──────────────────────────────────────────────
function lg(k){try{const v=localStorage.getItem(k);return v!==null?JSON.parse(v):null}catch{return null}}
function saveRaw(k,raw){
  if(localStorage.getItem(k)===raw)return;
  try{localStorage.setItem(k,raw);}
  catch(e){gateCloud.writeFailed();throw e;}
  gateCloud.changed(k);
}
function ls(k,v){
  try{saveRaw(k,JSON.stringify(v))}
  catch{alert('Local save failed. Check browser storage before continuing.')}
}

// ── ACCURATE TIMER ────────────────────────────────────────────
function tElapsed(){return Math.floor(tSeconds())}
function tSeconds(){const acc=lg('g27_acc')||0;const st=lg('g27_sta');if(!st)return acc;return acc+Math.max(0,Date.now()-st)/1000}
// Use the restore writer's exact comparisons, write verification and guarded undo.
const freeReset={g27_free_paused:false,g27_acc:0,g27_sta:null};
const pomDefaults=seconds=>({g27_pom_paused:false,g27_ptot:seconds,g27_pst:null});
function timerCommit(build,first=[]){
  try{
    const before=trackerBackup.snapshot(true),next=new Map(before);
    const read=(key,fallback)=>next.has(key)?JSON.parse(next.get(key)):fallback;
    const patch=build(read);
    for(const [key,value] of Object.entries(patch))next.set(key,JSON.stringify(value));
    trackerBackup.replace(before,[...next],first,true);
    for(const key of Object.keys(patch))gateCloud.changed(key);
    return true;
  }catch(e){
    gateCloud.writeFailed();
    alert(e.message.includes('Rollback incomplete')?
      'Timer rollback incomplete. Check the total and timer before retrying.':
      'Timer change was not saved. Check storage and other tabs before retrying.');
    return false;
  }
}
function studyFlags(read,day){
  const flags=read('g27_studied',{});
  if(!flags||typeof flags!=='object'||Array.isArray(flags))throw Error('Invalid study flags');
  return {...flags,[day]:true};
}
function tStart(){
  if(tRunning())return false;
  return timerCommit(read=>({g27_sta:Date.now(),g27_studied:studyFlags(read,todayKey())}));
}
function tPause(){return timerCommit(()=>({g27_acc:tSeconds(),g27_free_paused:true,g27_sta:null}))}
function tRunning(){return!!lg('g27_sta')}
function tPaused(){return!tRunning()&&((lg('g27_acc')||0)>0||!!lg('g27_free_paused'))}
function pomStart(s){
  if(pomRunning())return false;
  return timerCommit(()=>({...pomDefaults(s),g27_pst:Date.now()}));
}
function pomPause(){return timerCommit(()=>({g27_pom_paused:true,g27_ptot:pomRem(),g27_pst:null}))}
function pomRem(){const tot=lg('g27_ptot')||0;const st=lg('g27_pst');if(!st)return tot;return Math.max(0,tot-Math.floor((Date.now()-st)/1000))}
function pomRunning(){return!!lg('g27_pst')}
function chooseTimerMode(mode){
  if(timerRunning()||timerPaused())return alert('Save or reset the current timer first.');
  if(timerCommit(()=>({g27_timer_mode:mode,...(mode==='free'?{}:pomDefaults(pomLength(mode)))}))){
    POM=mode;render();
  }
}

// ── REVISION REMINDERS ────────────────────────────────────────
const revisionHistoryKey='g27_revision_history_v1';
const topicRevisionStores={auto:'g27_revs',manual:'g27_rev_manual'};
function validStudyDate(value){
  return typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&dateKey(new Date(value+'T12:00:00'))===value;
}
function studyDatePlus(date,days){
  const day=new Date(date+'T12:00:00');
  day.setDate(day.getDate()+days);
  return dateKey(day);
}
function revisionToken(plan,day){return JSON.stringify([plan.kind,plan.key,plan.base,day])}
function revisionLedger(){return Object.values(lg(revisionHistoryKey)||{}).filter(event=>
  event&&validStudyDate(event.completedOn)&&REV_DAYS.includes(event.day)&&typeof event.topic==='string'&&typeof event.subj==='string'
)}
function revisionPlans(source=null){
  const plans=[];
  const history=lg(revisionHistoryKey)||{};
  const topics=new Map();
  for(const [kind,store] of Object.entries(topicRevisionStores)){
    for(const [key,record] of Object.entries(lg(store)||{})){
      const base=record?.[kind==='auto'?'scheduledOn':'learnedOn'];
      const split=key.indexOf('::');
      if(split<1||!validStudyDate(base))continue;
      const token=JSON.stringify([key,base]);
      if(!topics.has(token)){
        const plan={kind:'topic',key,base,subj:key.slice(0,split),topic:key.slice(split+2),records:[]};
        topics.set(token,plan);plans.push(plan);
      }
      topics.get(token).records.push({kind,record});
      if(kind==='manual'&&typeof record.subtopicTitle==='string'&&record.subtopicTitle.trim())
        topics.get(token).topic=record.subtopicTitle;
    }
  }
  source?.cards.forEach((card,index)=>{
    if(!card||!validStudyDate(card.date))return;
    const key=source.rows[index]?.key||source.keys[index-source.rows.length];
    plans.push({kind:'note',key,base:card.date,subj:typeof card.subject==='string'?card.subject:'general',
      topic:typeof card.title==='string'&&card.title.trim()?card.title:'Untitled',card,index,records:[]});
  });
  for(const plan of plans)plan.steps=REV_DAYS.map(day=>{
    const logged=history[revisionToken(plan,day)];
    const doneRecords=plan.records.filter(({record})=>record.done?.[day]);
    const dated=doneRecords.map(({record})=>record.results?.[day]).find(result=>validStudyDate(result?.completedOn));
    const result=validStudyDate(logged?.completedOn)?logged:dated;
    return {day,dueDate:studyDatePlus(plan.base,reviewOffset(day)),done:!!result||doneRecords.length>0,result};
  });
  return plans;
}
function readNotesForRevision(){
  if(!noteStore.loaded)return null;
  try{return noteStore.read()}catch{return null}
}
function writeRevisionPatch(build){
  try{
    const before=trackerBackup.snapshot(true),target=new Map(before);
    const get=key=>{
      const value=target.has(key)?JSON.parse(target.get(key)):{};
      if(!value||typeof value!=='object'||Array.isArray(value))throw Error('Invalid revision records');
      return value;
    };
    const patch=build(get);
    if(!patch)return false;
    for(const [key,value] of Object.entries(patch))target.set(key,JSON.stringify(value));
    trackerBackup.replace(before,[...target],[],true);
    for(const key of Object.keys(patch))gateCloud.changed(key);
    return true;
  }catch(error){alert('Revision change could not be saved. '+error.message);return false}
}
function markRevisionStep(plan,day,done=true,details={}){
  if(!plan||!REV_DAYS.includes(day))return false;
  return writeRevisionPatch(get=>{
    const current=revisionPlans(plan.kind==='note'?readNotesForRevision():null)
      .find(entry=>revisionToken(entry,day)===revisionToken(plan,day));
    if(!current||current.steps.find(step=>step.day===day).done===done)return false;
    const history=get(revisionHistoryKey),token=revisionToken(current,day);
    const result={kind:current.kind,key:current.key,base:current.base,topic:current.topic,subj:current.subj,day,
      dueDate:studyDatePlus(current.base,reviewOffset(day)),completedOn:todayKey(),...details};
    if(done)history[token]=result;else delete history[token];
    const patch={[revisionHistoryKey]:history};
    for(const {kind} of current.records){
      const store=topicRevisionStores[kind],records=get(store),record=records[current.key];
      record.done={...record.done,[day]:done};
      record.results={...record.results};
      if(done)record.results[day]={...record.results[day],completedOn:result.completedOn,...details};
      else delete record.results[day];
      patch[store]=records;
    }
    return patch;
  });
}
function topicRevisionPlan(kind,key){
  return revisionPlans().find(plan=>plan.key===key&&plan.records.some(ref=>ref.kind===kind));
}
// Keep the original storage key stable for existing results and Calendar history.
function saveSubtopicTitle(key,original,title){
  return writeRevisionPatch(get=>{
    const data=get(topicRevisionStores.manual);
    if(JSON.stringify(data[key])!==JSON.stringify(original))throw Error('This topic changed. Reload before editing.');
    const subject=key.split('::')[0];
    if(revisionPlans().some(plan=>plan.subj===subject&&plan.key!==key&&plan.topic.toLowerCase()===title.toLowerCase()))
      throw Error('That topic already exists.');
    data[key].subtopicTitle=title;
    return {[topicRevisionStores.manual]:data};
  });
}
function removeManualRevision(key){
  return writeRevisionPatch(get=>{
    const manual=get(topicRevisionStores.manual);
    if(!Object.hasOwn(manual,key))return false;
    const plan=topicRevisionPlan('manual',key);
    const history=get(revisionHistoryKey);
    let archived=false;
    for(const step of plan?.steps||[]){
      const token=revisionToken(plan,step.day);
      if(step.result&&!history[token]){
        history[token]={...step.result,kind:plan.kind,key,base:plan.base,day:step.day,topic:plan.topic,subj:plan.subj};
        archived=true;
      }
    }
    delete manual[key];
    return {[topicRevisionStores.manual]:manual,...(archived?{[revisionHistoryKey]:history}:{})};
  });
}
function revSchedule(subjId,topicName){
  const data=lg('g27_revs')||{};
  const k=subjId+'::'+topicName;
  if(data[k])return;
  data[k]={scheduledOn:todayKey(),done:{}};
  ls('g27_revs',data);
}
function revGetHighlighted(){
  const data=lg('g27_revs')||{};
  const today=todayKey();
  const highlighted=new Set();
  Object.entries(data).forEach(([k,item])=>{
    const base=new Date(item.scheduledOn+'T12:00:00');
    REV_DAYS.forEach(d=>{
      const dd=new Date(base);dd.setDate(base.getDate()+reviewOffset(d));
      const dk=dateKey(dd);
      if(dk<=today&&!item.done[d])highlighted.add(k);
    });
  });
  return highlighted;
}

// ── NOTIFICATIONS ─────────────────────────────────────────────
function setupNotifications(){
  setInterval(checkNotifTime,1000);
  for(const event of ['storage','focus','pageshow'])window.addEventListener(event,checkNotifTime);
  document.addEventListener('visibilitychange',checkNotifTime);
  checkNotifTime();
}
function dailyReminders(){
  const list=lg('g27_notifs'),times=lg('g27_notif_times');
  if(Array.isArray(list))return list;
  if(localStorage.getItem('g27_notifs')!==null)return [];
  return (Array.isArray(times)?times:['06:00','13:30','21:00']).map((time,i)=>({
    id:'legacy_'+i,time,title:i?'GATE Study Reminder':'Morning Revision'
  }));
}
function reminderMinutes(n,key){
  const v=Number(n[key]);
  return Number.isInteger(v)&&v>=1&&v<=1440?v:key==='durationMinutes'?25:10;
}
function to12h(t){const p=(t||'09:00').split(':');let h=parseInt(p[0]||'9',10),m=p[1]||'00';const ampm=h>=12?'PM':'AM';let hh=h%12;if(hh===0)hh=12;return{hour:String(hh),minute:String(m).padStart(2,'0'),ampm};}
function from12h(hour,minute,ampm){let h=parseInt(hour||'9',10);if(ampm==='AM'&&h===12)h=0;if(ampm==='PM'&&h!==12)h+=12;return String(h).padStart(2,'0')+':'+String(minute||'00').padStart(2,'0');}
function ensureAudio(){try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return null;if(!window.g27AudioCtx)window.g27AudioCtx=new AC();const ctx=window.g27AudioCtx;if(ctx.state==='suspended')ctx.resume();return ctx;}catch(e){return null;}}
function playKrishnaFlute(){const ctx=ensureAudio();if(!ctx)return;const now=ctx.currentTime,notes=[659.25,739.99,830.61,987.77,1108.73,987.77,830.61,739.99,659.25];notes.forEach((freq,i)=>{const t=now+i*0.16,osc=ctx.createOscillator(),g=ctx.createGain(),f=ctx.createBiquadFilter();osc.type='sine';osc.frequency.setValueAtTime(freq,t);f.type='lowpass';f.frequency.setValueAtTime(2600,t);f.Q.setValueAtTime(8,t);g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.95,t+0.018);g.gain.exponentialRampToValueAtTime(0.0001,t+0.18);osc.connect(f);f.connect(g);g.connect(ctx.destination);osc.start(t);osc.stop(t+0.2);});}
function showScreenToast(title,body){const old=document.querySelector('.screen-toast');if(old)old.remove();const toast=document.createElement('div');toast.className='screen-toast';const t=document.createElement('div');t.className='screen-toast-title';t.textContent=title||'GATE 2027 Reminder 📚';const b=document.createElement('div');b.className='screen-toast-body';b.textContent=body||'Time to study.';toast.appendChild(t);toast.appendChild(b);document.body.appendChild(toast);setTimeout(()=>{if(toast&&toast.parentNode)toast.remove();},12000);}
function fireStudyNotification(n,body){const title=n.title||'GATE 2027 Reminder 📚';const msg=body||'Open your GATE tracker and complete the next action.';playKrishnaFlute();if(('Notification'in window)&&Notification.permission==='granted'){try{new Notification(title,{body:msg,silent:true,requireInteraction:true,tag:'g27_'+(n.id||title)});}catch(e){}}}
let reminderSignature='';
const reminderSeen=new Map();
function firstReminderAlert(key,token){
  // Per-tab only. Reload restores the same prompt without replaying its sound.
  if(reminderSeen.get(key)===token)return false;
  reminderSeen.set(key,token);
  try{
    const name='alert:'+key;
    if(sessionStorage.getItem(name)===token)return false;
    sessionStorage.setItem(name,token);
  }catch{}
  return true;
}
function checkNotifTime(){
  const now=Date.now(),day=todayKey(),active=[];
  if(lg('g27_notif_on'))dailyReminders().forEach((n,i)=>{
    if(!n||typeof n.time!=='string')return;
    const id=n.id||'legacy_'+i,key='g27_activity_'+id;
    const saved=lg(key);
    const due=new Date(day+'T'+n.time+':00').getTime();
    const carry=saved?.day<day&&saved.end>now&&now<due;
    const state=saved?.day===day||carry?saved:{day,snoozes:0};
    if(!Number.isFinite(due)||state.done)return;
    if(!state.end&&!(now>=(state.until||due)))return;
    if(!state.until&&!state.end&&lg('g27_nk_'+day+'_'+n.time.replace(':','')+'_'+(n.id||i)))return;
    const duration=reminderMinutes(n,'durationMinutes'),delay=reminderMinutes(n,'snoozeMinutes');
    const running=state.end>now,canWait=state.snoozes<3&&dateKey(new Date(now+delay*60000))===day;
    active.push({key,n,state,duration,delay,running,canWait});
  });
  const sig=JSON.stringify([day,active]);
  let box=document.querySelector('.activity-prompts');
  if(sig!==reminderSignature){
    reminderSignature=sig;
    box?.remove();
    if(!active.length)return;
    box=div('activity-prompts');
    for(const {key,n,state,duration,delay,running,canWait} of active){
      const title=String(n.title||'Study reminder');
      function act(patch){
        if(day!==todayKey()||sig!==reminderSignature)return checkNotifTime();
        const latest=lg(key);
        if(JSON.stringify(latest?.day===state.day?latest:{day,snoozes:0})!==JSON.stringify(state))return checkNotifTime();
        ls(key,{...state,...patch});
        checkNotifTime();
      }
      const actions=div('activity-actions');
      const info=div('cal-item-meta',[running?'Time remaining':state.end?'Time’s up! Mark done when ready.':'Ready for '+duration+' min?']);
      if(running){
        info.dataset.end=state.end;
        actions.append(btn('btn btn-gh','Stop timer',()=>act({end:null})));
      }else{
        actions.append(btn('btn btn-acc','Start',()=>act({end:Date.now()+duration*60000})));
        if(canWait)actions.append(btn('btn btn-gh','Remind me later · '+delay+' min',()=>{
          const until=Date.now()+delay*60000;
          if(dateKey(new Date(until))===day)act({until,end:null,snoozes:state.snoozes+1});
        }));
        const token=JSON.stringify([day,key,n.time,state.until,state.end]);
        if(firstReminderAlert(key,token)){
          fireStudyNotification({...n,title},info.textContent);
        }
      }
      actions.append(btn('btn btn-gh','Done today',()=>act({done:true,end:null})));
      const panel=el('details','card',[el('summary','',[el('strong','',[title])]),info,actions]);
      panel.open=true;
      box.append(panel);
    }
    document.body.append(box);
  }
  box?.querySelectorAll('[data-end]').forEach(node=>{
    const left=Math.max(0,Math.ceil((Number(node.dataset.end)-now)/1000));
    node.textContent=Math.floor(left/60)+':'+String(left%60).padStart(2,'0')+' remaining';
  });
}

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
function getStreak(){
  let count=0;
  const date=new Date(),revisedDays=new Set(revisionLedger().map(event=>event.completedOn));
  for(let i=0;i<365;i++){
    const key=dateKey(date);
    if(revisedDays.has(key)||hasStudyOn(key))count++;
    else if(i>0)break;
    date.setDate(date.getDate()-1);
  }
  return count;
}

// ── STATE ─────────────────────────────────────────────────────
let TAB=lg('g27_tab')||'dashboard'; if(TAB==='tests') TAB='dashboard';
let DARK=lg('g27_dark')||false;
let QI=Math.floor(Date.now()/(12*60*60*1000))%QUOTES.length;
let POM=lg('g27_timer_mode')||'free';
let EXP=null,EXS=null;
let REV_EXP=null;
let SAVED=false;
let NOTE_VAL=lg('g27_note_'+todayKey())||'';
let NOTE_SAVED=false;
let NOTE_TITLE='';
let NOTE_CONTENT='';
let NOTE_DRAG_SRC=null;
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
  NOTE_SAVED=false;
  SAVED=false;
  DRAG_SRC=null;
  NOTE_DRAG_SRC=null;
  SUBJECT_DRAG=null;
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
  if(FT_EL)FT_EL.style.opacity=(clamped/100).toFixed(2);
  if(FT_OP_VAL)FT_OP_VAL.textContent=clamped+'%';
  if(FT_OP_RANGE&&String(FT_OP_RANGE.value)!==String(clamped))FT_OP_RANGE.value=String(clamped);
}
function startStudy(){
  if(!(POM==='free'?tStart():pomStart(pomLength(POM))))return;
  render();
  if(popButton&&!timerWindow)popTimer();
}
function pauseStudy(){if(POM==='free')tPause();else pomPause();render()}
function resumeStudy(){if(POM==='free')tStart();else pomStart(pomRem());render()}
function saveStudy(){
  if(!timerRunning()&&!timerPaused())return;
  const day=todayKey(),key='g27_total_'+day,mode=POM;
  const clockKeys=mode==='free'?['g27_sta','g27_acc','g27_free_paused']:['g27_pst','g27_ptot','g27_pom_paused'];
  const clock=()=>JSON.stringify([...clockKeys,'g27_timer_mode'].map(k=>localStorage.getItem(k)));
  const original=clock(),duration=pomLength(mode);
  const elapsed=mode==='free'?tElapsed():duration-pomRem();
  const commit=()=>{
    if(mode!==POM||original!==clock()||(lg('g27_timer_mode')||'free')!==mode){
      render();return;
    }
    const ok=timerCommit(read=>{
      if(mode!=='free'&&mode!=='pom')return pomDefaults(duration);
      const total=read(key,0);
      if(!Number.isFinite(total)||!Number.isFinite(elapsed)||elapsed<0)throw Error('Invalid time');
      return {[key]:total+elapsed,g27_studied:studyFlags(read,day),
        ...(mode==='free'?freeReset:pomDefaults(duration))};
    },[key,'g27_studied']);
    if(!ok){SAVED=false;render();return;}
    SAVED=true;setTimeout(()=>{SAVED=false;render()},2000);render();
  };
  // Two tabs can click Save on the same session. Recheck the original clock under the lock.
  if(navigator.locks)return navigator.locks.request('gate-tracker-sync',commit);
  commit();
}
function resetStudy(){timerCommit(()=>({...freeReset,...pomDefaults(pomLength(POM))}));render()}
let timerWindow=null,openingTimer=false,popButton;
function timerRunning(){return POM==='free'?tRunning():pomRunning()}
function timerPaused(){return POM==='free'?tPaused():!!lg('g27_pom_paused')}
function fitTimer(){
  if(timerWindow||!FT_EL.offsetWidth)return;
  const rect=FT_EL.getBoundingClientRect();
  FT_EL.style.left=Math.max(0,Math.min(innerWidth-rect.width,rect.left))+'px';
  FT_EL.style.top=Math.max(0,Math.min(innerHeight-rect.height,rect.top))+'px';
}
function returnTimer(win){
  if(timerWindow!==win)return;
  timerWindow=null;
  syncDesktopButton();
  document.body.append(FT_EL);
  popButton.textContent='Pop out';
  updateFloatingTimerUI();
  fitTimer();
}
function syncDesktopButton(){
  const button=document.getElementById('desktop-timer');
  if(button)button.textContent=timerWindow?'Return to page':'Always on top';
}
async function popTimer(){
  if(timerWindow){timerWindow.close();return}
  if(openingTimer)return;
  openingTimer=true;
  let win;
  try{
    win=await window.documentPictureInPicture.requestWindow({width:270,height:210});
    if(!timerRunning()&&!timerPaused()){win.close();return}
    timerWindow=win;
    syncDesktopButton();
    win.addEventListener('pagehide',()=>returnTimer(win),{once:true});
    const doc=win.document;
    doc.title='Study timer';
    const style=doc.createElement('style');
    style.textContent=document.querySelector('style').textContent.replace(/@import[^\n]+/g,'')+
      'body{margin:0;padding:0}.float-timer{position:static;width:100%;box-shadow:none}.float-drag{display:none}';
    doc.head.append(style);
    // Move the same controls so both views use the tracker's state and handlers.
    doc.body.append(FT_EL);
    popButton.textContent='Dock';
    updateTimerDisplay();
    win.setInterval(updateTimerDisplay,1000);
  }catch{
    if(win){returnTimer(win);win.close()}
    popButton.textContent='Retry pop-out';
    popButton.title='Window unavailable. Timer continues here.';
  }finally{openingTimer=false}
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
  if(window.documentPictureInPicture?.requestWindow){
    row2.className='float-row';
    popButton=btn('float-btn reset','Pop out',popTimer);
    popButton.title='Toggle always-on-top study timer';
    row2.append(popButton);
  }

  const opWrap=document.createElement('div');opWrap.className='float-op-wrap';
  const opLbl=document.createElement('div');opLbl.className='float-op-lbl';opLbl.textContent='Timer content opacity';
  opLbl.title='Fades the timer controls only. The desktop window stays opaque.';
  const opRow=document.createElement('div');opRow.className='float-op-row';
  FT_OP_RANGE=document.createElement('input');FT_OP_RANGE.type='range';FT_OP_RANGE.setAttribute('aria-label',opLbl.textContent);FT_OP_RANGE.min='20';FT_OP_RANGE.max='100';FT_OP_RANGE.step='1';FT_OP_RANGE.className='float-op-range';
  FT_OP_VAL=document.createElement('div');FT_OP_VAL.className='float-op-val';FT_OP_VAL.textContent='92%';
  opRow.appendChild(FT_OP_RANGE);opRow.appendChild(FT_OP_VAL);
  opWrap.appendChild(opLbl);opWrap.appendChild(opRow);

  FT_EL.appendChild(FT_DRAG);FT_EL.appendChild(FT_TIME);FT_EL.appendChild(row1);FT_EL.appendChild(row2);FT_EL.appendChild(opWrap);
  document.body.appendChild(FT_EL);

  const pos=getFloatPos();
  FT_EL.style.left=Math.max(0,Math.min(window.innerWidth-220,pos.x))+'px';
  FT_EL.style.top=Math.max(0,Math.min(window.innerHeight-56,pos.y))+'px';

  setFloatOpacity(lg(FT_OP_KEY)||92);

  FT_OP_RANGE.addEventListener('input',e=>{
    setFloatOpacity(e.target.value);
    ls(FT_OP_KEY,Number(e.target.value));
  });

  FT_BTN_PRIMARY.addEventListener('click',()=>timerRunning()?pauseStudy():resumeStudy());
  FT_BTN_SAVE.addEventListener('click',saveStudy);
  FT_BTN_RESET.addEventListener('click',resetStudy);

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

  window.addEventListener('resize',fitTimer);
}
function updateFloatingTimerUI(seconds){
  ensureFloatTimer();
  const running=timerRunning(),show=running||timerPaused();
  const wasHidden=FT_EL.classList.contains('hidden');
  FT_EL.classList.toggle('hidden',!show);
  if(!show){timerWindow?.close();return}
  if(timerWindow)timerWindow.document.body.classList.toggle('dk',DARK);
  if(wasHidden)fitTimer();
  FT_TIME.textContent=fmtSecs(seconds??(POM==='free'?tElapsed():pomRem()));
  FT_TIME.className='float-time'+(running?' run':' paused');
  if(running){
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
function phStatus(ph){
 if(!getPhaseSubjects(ph).length)return 'empty';
 if(phPct(ph)===100)return 'done';
 const now=new Date();
 return now>ph.end?'overdue':now>=ph.start?'active':'upcoming'
}
function allSubjects(){return PHASES.flatMap(p=>p.subjects.map(s=>({...s,defaultPhase:p.id})));}
function defaultPhaseForSubject(subjId){const hit=allSubjects().find(s=>s.id===subjId);return hit?hit.defaultPhase:null;}
function subjectPhaseMap(){return lg('g27_subject_phase')||{};}
function getSubjectPhase(subjId){const m=subjectPhaseMap();return m[subjId]||defaultPhaseForSubject(subjId);}
function moveSubjectToPhase(subjId,phaseId){const m=subjectPhaseMap();const def=defaultPhaseForSubject(subjId);if(phaseId===def)delete m[subjId];else m[subjId]=phaseId;ls('g27_subject_phase',m);EXP=phaseId;EXS=null;}
function getPhaseSubjects(ph){return allSubjects().filter(s=>getSubjectPhase(s.id)===ph.id);}
function subjectShortName(name){return name.replace('Data Structures & Algorithms','DSA').replace('Data Structure & Programming','DSA').replace('Database Management Systems','DBMS').replace('Computer Organisation & Architecture','COA').replace('Operating Systems','OS').replace('Computer Networks','CN').replace('Theory of Computation','TOC').replace('Engineering Mathematics','Maths').replace('Discrete Mathematics','DM').replace('General Aptitude','Aptitude').replace('Compiler Design','CD').replace('C Programming','C');}
function phaseTitle(ph){if(ph.custom)return ph.custom;const idx=PHASES.findIndex(p=>p.id===ph.id)+1;const subs=getPhaseSubjects(ph).map(s=>subjectShortName(s.name));if(!subs.length)return 'Phase '+idx+' — Empty';const shown=subs.slice(0,4).join(' + ');return 'Phase '+idx+' — '+shown+(subs.length>4?' + '+(subs.length-4)+' more':'');}

// ── v16 HELPER FUNCTIONS ──────────────────────────────────────
function daysSince(k){if(!k)return 999;try{const[y,mo,d]=k.split('-').map(Number);const s=new Date(y,mo-1,d);s.setHours(0,0,0,0);const n=new Date();n.setHours(0,0,0,0);return Math.max(0,Math.floor((n-s)/86400000));}catch{return 999;}}
function updateSubjTouch(subjId){const lt=lg('g27_subj_last_touch')||{};lt[subjId]=todayKey();ls('g27_subj_last_touch',lt);}
function dailyActivity(k){
 return (lg('g27_master_v1')?.Daily||[]).filter(r=>r.date===k&&(r.hours||r.lectures||r.attempt||r.revision==='Yes'||r.notes==='Yes'))
}
function hasStudyOn(k){if(dailyActivity(k).length||lg('g27_calendar_logs')?.[k]?.length)return true;const std=lg('g27_studied')||{};if(std[k])return true;if((lg('g27_total_'+k)||0)>0)return true;const td=lg('g27_tile_done_'+k)||{};if(Object.values(td).some(Boolean))return true;const win=lg('g27_win_'+k)||{};if(Object.values(win).some(Boolean))return true;const cards=lg('g27_note_cards')||[];if(noteStore.studied(k))return true;if(Array.isArray(cards)&&cards.some(c=>c.date===k))return true;const mistakes=lg('g27_mistakes')||[];if(Array.isArray(mistakes)&&mistakes.some(m=>m.date===k))return true;return false;}
function markStudiedToday(){const std=lg('g27_studied')||{};std[todayKey()]=true;ls('g27_studied',std);}
function resetTodayData(){
 if(!confirm('Clear the current day timer, tasks and study flags? This cannot be undone.'))return;
 const td=todayKey();
 const saved=timerCommit(read=>{
  const flags=studyFlags(read,td);
  delete flags[td];
  return {
   ...freeReset,...pomDefaults(pomLength(POM)),
   ['g27_total_'+td]:0,
   ['g27_win_'+td]:{lecture:false,dpp:false,recall:false,pyq:false},
   ['g27_tile_done_'+td]:{},
   ['g27_custom_'+td]:[],
   g27_studied:flags
  };
 });
 if(!saved)return;
 SAVED=false;
 render();
}
function getMissedDppActions(){const topics=lg('g27_topics')||{};const dpps=lg('g27_dpps')||{};const now=new Date();now.setHours(23,59,59,999);const actions=[];PHASES.forEach(ph=>{if(ph.start>now)return;getPhaseSubjects(ph).forEach(s=>s.topics.forEach(tp=>{const tk=s.id+'::'+tp.n,dk=s.id+'::dpp::'+tp.n;if(topics[tk]&&!dpps[dk])actions.push({type:'DPP',text:tp.n+' ('+subjectShortName(s.name).split(' ')[0]+')',key:dk,kind:'dpp'});}));});return actions;}
function getRevisionActions(){
  const today=todayKey();
  return calRevisionItemsForDate(today,revisionPlans(readNotesForRevision()),[]).map(({plan,day,overdue})=>({
    type:'REVISION',kind:'revision',plan,day,overdue,
    text:plan.topic+' ('+plan.subj.toUpperCase()+') — Day '+reviewOffset(day)+(overdue?' · Overdue':'')
  }));
}
function getAllNextActions(){return [...getRevisionActions(),...getMissedDppActions()];}
function completeNextAction(action){
  if(action?.kind==='revision')return markRevisionStep(action.plan,action.day);
  if(action?.kind==='dpp'){
    const data=lg('g27_dpps')||{};
    data[action.key]=true;ls('g27_dpps',data);markStudiedToday();
  }
}
function studyMode(){const d=daysLeft();if(d>=180)return{mode:'Krishna Kala',emoji:'🕰️',color:'var(--suc)',meaning:'Time for guidance, learning and building clarity'};if(d>=75)return{mode:'Arjuna Tapasya',emoji:'🏹',color:'var(--acc)',meaning:'Time for focused practice, discipline and precision'};return{mode:'Kurukshetra Sankalpa',emoji:'⚔️',color:'var(--dan)',meaning:'Time for final battle, revision and fearless execution'};}
function marksCoverage(){let cov=0;const weights=SUBJECT_WEIGHTS;PHASES.forEach(ph=>getPhaseSubjects(ph).forEach(s=>{const w=weights[s.id];if(!w)return;const pct=subPct(s);cov+=w*(pct/100);}));return Math.round(cov)}
function forgottenTopics(){const lt=lg('g27_subj_last_touch')||{};return REV_SUBJECTS_LIST.filter(s=>lt[s.id]&&daysSince(lt[s.id])>(prefs.idle||10)).map(s=>({name:s.name.split(' ')[0],days:daysSince(lt[s.id])})).sort((a,b)=>b.days-a.days);}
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
  return items.slice(0,prefs.drills||5);
}
