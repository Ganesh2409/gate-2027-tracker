// ── g27-render.js — All render functions + init ───────────────
// Requires: g27-data.js and g27-logic.js loaded first

// ── NAV ───────────────────────────────────────────────────────
function renderNav(){
  const td=todayKey();const tot=lg('g27_total_'+td)||0;
  const h=Math.floor(tot/3600),m=Math.floor((tot%3600)/60);
  const revDue=calRevisionItemsForDate(todayKey()).length;
  return div('nav',[
    div('nav-top',[
      el('button','ico',[svgIco('refresh')],{onClick:()=>{QI=(QI+1)%QUOTES.length;document.querySelector('.nav-quote').textContent=QUOTES[QI]}}),
      div('nav-quote',[motto]),
      el('button','cal-icon-btn quick-find',['Search'],{title:'Search tracker (Ctrl+K)','aria-keyshortcuts':'Control+k Meta+k',onClick:openQuickFind}),
      el('button','ico',[svgIco(DARK?'sun':'moon')],{onClick:()=>{DARK=!DARK;ls('g27_dark',DARK);document.getElementById('root').className=DARK?'dk':'';document.body.classList.toggle('dk',DARK);render()}}),
    ]),
    div('nav-stats',[
      
      examClock(),elapsedStat(),
      statEl(getStreak(),'streak'),
      statEl(marksCoverage()+'pts','marks cov.'),
      statEl(h+'h '+m+'m','today'),
      revDue>0?statEl(revDue,'revisions!',true):'',
    ].filter(Boolean))
  ]);
}

function renderTabs(){
  const tabs=[['dashboard','Dashboard'],['master','Master tracker'],['today','Today'],['revision','📅 Revision'],['calendar','🗓 Calendar'],['phases','Phases'],['notes','Notes'],['gaps','Archived gaps'],['resources','Resources'],['settings','Settings']];
  return div('tabs',tabs.map(([id,label])=>el('button','tab'+(TAB===id?' on':''),[label],{onClick:()=>{if(TAB==='notes'&&id!==TAB&&noteDirty()&&!confirm('Leave Notes? Your draft stays in this tab.'))return;TAB=id;ls('g27_tab',id);render()}})));
}

const priorityCache=new WeakMap();
function difficulty(plan){
  if(!plan)return 0;
  if(priorityCache.has(plan))return priorityCache.get(plan);
  const last=plan?.steps.filter(s=>Number.isInteger(s.result?.confidence))
    .sort((a,b)=>b.result.completedOn.localeCompare(a.result.completedOn)||b.day-a.day)[0];
  const value=last&&last.result.confidence<=2?2:plan.card?.category==='important'?1:0;
  priorityCache.set(plan,value);
  return value;
}
function priorityHint(plan){
  const label=['','Very important','Low confidence'][difficulty(plan)];
  return label?div('cal-item-meta priority-hint',[label]):null;
}
function priorityOrder(a,b,today){
  const x=a.dueDate||a.date,y=b.dueDate||b.date;
  return Number(y<today)-Number(x<today)||difficulty(b.plan)-difficulty(a.plan)||x.localeCompare(y);
}

function weeklyOverview(){
  const today=todayKey(),start=studyDatePlus(today,-6);
  const within=date=>date>=start&&date<=today;
  const db=readMaster()||{Daily:[],Mocks:[],subjects:{}};
  const logs=db.Daily.filter(r=>within(r.date));
  const numeric=n=>Number.isFinite(n)&&n>=0;
  const attempts=logs.filter(r=>numeric(r.attempt));
  const scored=attempts.filter(r=>r.attempt>0&&numeric(r.correct)&&r.correct<=r.attempt);
  const ratio=(right,total)=>total?Math.round(100*right/total)+'%':'—';
  const accuracy=rows=>ratio(sumField(rows,'correct'),sumField(rows,'attempt'));
  let seconds=0;
  for(let i=0;i<7;i++){
    const value=lg('g27_total_'+studyDatePlus(today,-i));
    if(numeric(value))seconds+=value;
  }
  const history=calendarRevisionHistory(revisionPlans(readNotesForRevision()));
  const metrics=[
    ['Timer',Math.floor(seconds/3600)+'h '+Math.floor(seconds%3600/60)+'m'],
    ['Daily PYQs',sumField(attempts,'attempt')],
    ['Accuracy',accuracy(scored)],
    ['Revisions',history.filter(r=>within(r.completedOn)).length]
  ];
  const card=div('card weekly-overview',[div('ct',['Last 7 days · '+fmtDate(start)+' – '+fmtDate(today)]),
    div('week-grid',metrics.map(([label,value])=>div('',[el('strong','',[String(value)]),div('cal-item-meta',[label])])) )]);
  if(sumField(scored,'attempt')<sumField(attempts,'attempt'))
    card.append(div('cal-item-meta',['Accuracy covers '+sumField(scored,'attempt')+' scored PYQs.']));
  const signals=[];
  for(const id of new Set(scored.map(r=>r.subject))){
    const rows=scored.filter(r=>r.subject===id),total=sumField(rows,'attempt');
    if(total>=5&&sumField(rows,'correct')<total*.7)
      signals.push(calSubjectName(id)+' · '+accuracy(rows)+' across '+total+' PYQs');
  }
  for(const m of Array.isArray(db.Mocks)?db.Mocks:[]){
    if(!within(m?.date))continue;
    if(typeof m.weak==='string'&&m.weak.trim())signals.push(String(m.title)+' · '+m.weak.trim());
    if(typeof m.breakdown!=='string')continue;
    for(const part of m.breakdown.split(/[,;\n]/)){
      const match=part.match(/^\s*([^:=]+?)\s*[:=]\s*(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)\s*$/);
      if(match&&+match[3]>0&&+match[2]<.7*match[3])signals.push(match[1]+' · '+match[2]+'/'+match[3]+' in '+String(m.title));
    }
  }
  if(signals.length)card.append(el('details','week-focus',[el('summary','',['Needs practice · '+signals.length]),
    ...signals.map(t=>div('cal-item-title',[t]))]));
  return card;
}

function searchableContent(doc){
  if(typeof doc==='string')return doc;
  const stack=[doc],parts=[];
  while(stack.length){
    const node=stack.pop();
    if(typeof node?.text==='string')parts.push(node.text);
    if(typeof node?.attrs?.latex==='string')parts.push(node.attrs.latex);
    if(Array.isArray(node?.content))for(let i=node.content.length-1;i>=0;i--)stack.push(node.content[i]);
  }
  return parts.join(' ');
}
function openQuickFind(){
  if(document.querySelector('dialog[open]'))return;
  const input=el('input','search-inp',[],{type:'search',placeholder:'Search notes, topics and resources','aria-label':'Search tracker'});
  const results=div('find-results');
  const dialog=el('dialog','quick-dialog',[div('search-row',[input,btn('cal-icon-btn','Close',()=>dialog.close())]),results],{'aria-label':'Search tracker'});
  const source=readNotesForRevision(),entries=[];
  function add(type,name,body,run){
    entries.push({type,name,text:(name+' '+body).toLowerCase(),run});
  }
  for(const card of source?.cards||[]){
    if(!card)continue;
    add('Note',String(card.title||'Untitled'),[searchableContent(card.content),card.topicTags,card.subject,noteSubjects.get(card.subject)].join(' '),()=>{
      dialog.close();pendingNote=JSON.stringify(card);TAB='notes';ls('g27_tab',TAB);render();
    });
  }
  const plans=revisionPlans();
  const scheduled=new Set(plans.map(p=>p.subj+'::'+p.topic));
  for(const plan of plans){
    const name=calSubjectName(plan.subj)+' · '+plan.topic;
    add('Topic',name,plan.subj,()=>{
      results.replaceChildren(btn('cal-icon-btn','Back to results',search),el('h3','',[name]));
      for(const step of plan.steps){
        const status=step.done?'Completed '+(step.result?fmtDate(step.result.completedOn):'· date unknown'):'Due '+fmtDate(step.dueDate);
        const row=div('cal-item',['D'+reviewOffset(step.day)+' · '+status]);
        if(!step.done&&step.dueDate<=todayKey())row.append(btn('cal-icon-btn','Complete',()=>{dialog.close();completeScheduledRevision(plan,step.day)}));
        results.append(row);
      }
    });
  }
  for(const phase of PHASES)for(const subject of getPhaseSubjects(phase)){
    subject.topics.forEach((topic,index)=>{
      if(scheduled.has(subject.id+'::'+topic.n))return;
      add('Topic',subject.name+' · '+topic.n,subject.id,()=>{
        if(noteDirty()&&!confirm('Leave Notes? Your draft stays in this tab.'))return;
        dialog.close();EXP=phase.id;EXS=subject.id;TAB='phases';ls('g27_tab',TAB);render();
        const target=document.querySelectorAll('.sbody .tpc')[index];
        if(target){target.tabIndex=-1;target.focus();target.scrollIntoView({block:'center'})}
      });
    });
  }
  for(const item of resourceLibrary().rows||[]){
    const url=resourceURL(item.url);
    add('Resource',String(item.name||item.url||'Untitled'),[item.desc,item.url,item.subject,item.topic].join(' '),
      url?()=>window.open(url,'_blank','noopener,noreferrer'):null);
  }
  function search(){
    const q=input.value.trim().toLowerCase();
    const matches=entries.filter(e=>e.text.includes(q));
    results.replaceChildren(div('cal-item-meta',[matches.length+' results']));
    let index=0;
    function more(){
      const end=Math.min(index+25,matches.length);
      while(index<end){
        const e=matches[index++];
        const row=btn('find-row',e.type+' · '+e.name+(e.run?'':' · Unsafe link'),e.run||(()=>{}));
        row.disabled=!e.run;results.append(row);
      }
      if(index<matches.length){
        const next=btn('cal-icon-btn','More',()=>{next.remove();more()});
        results.append(next);
      }
    }
    more();results.scrollTop=0;
  }
  input.oninput=search;
  input.onkeydown=e=>{if(e.key==='Enter')results.querySelector('.find-row')?.click()};
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);search();dialog.showModal();input.focus();
}
window.addEventListener('keydown',e=>{
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='k'&&!e.defaultPrevented){
    e.preventDefault();openQuickFind();
  }
});

// ── TIMER ─────────────────────────────────────────────────────
function renderTimer(){
  const running=timerRunning(),paused=timerPaused();
  const elapsed=tElapsed();
  const td=todayKey();const tot=lg('g27_total_'+td)||0;
  const h=Math.floor(tot/3600),m=Math.floor((tot%3600)/60);
  const isPom=POM!=='free';
  const pomTotal=pomLength(POM);
  const pomSecs=running||paused?pomRem():pomTotal;
  const pomPct=isPom?Math.round((1-pomSecs/pomTotal)*100):0;

  return div('card',[
    div('ct',['Study Timer']),
    div('tmode-row',[['free','Free'],['pom',lengths.pom+' min focus'],['short',lengths.short+' min break'],['long',lengths.long+' min break']].map(([mode,label])=>el('button','tmode'+(POM===mode?' on':''),[label],{onClick:()=>chooseTimerMode(mode)}))),
    div('timer-face',[
      isPom?(() => {const b=div('tbar');const f=div('tbar-f',[],{id:'g27-pom-bar'});f.style.width=pomPct+'%';b.appendChild(f);return b})():'',
      div('timer-num'+(running?' run':paused?' paused':''),[fmtSecs(isPom?pomSecs:elapsed)],{id:'g27-tmr-num'}),
      div('timer-sub',['Saved today: '+h+'h '+m+'m'],{id:'g27-tmr-sub'}),
      SAVED?div('saved-msg',['✓ Session saved!']):'',
    ].filter(Boolean)),
    div('btns',[
      !running&&!paused?btn('btn btn-g','▶ Start',startStudy):'',
      running?btn('btn btn-a','⏸ Pause',pauseStudy):'',
      paused?btn('btn btn-g','▶ Resume',resumeStudy):'',
      (running||paused)?btn('btn btn-r','✓ Save & Stop',saveStudy):'',
      btn('btn btn-gh','Reset',resetStudy),
      (running||paused)&&window.documentPictureInPicture?.requestWindow
        ?el('button','btn btn-gh',[timerWindow?'Return to page':'Always on top'],{id:'desktop-timer',onClick:popTimer}):'',
    ].filter(Boolean)),
  ]);
}

// ── DRAGGABLE TILES ───────────────────────────────────────────
function renderTiles(){
  const td=todayKey();
  const done=lg('g27_tile_done_'+td)||{};
  const order=lg('g27_tile_order')||CORE_TILES.map(t=>t.id);
  const custom=lg('g27_custom_'+td)||[];

  const allTiles=[
    ...order.map(id=>CORE_TILES.find(t=>t.id===id)).filter(Boolean),
    ...CORE_TILES.filter(t=>!order.includes(t.id)),
    ...custom.map(c=>({id:c.id,label:c.label,desc:'',tag:'custom',isCustom:true})),
  ];

  const revTiles=getRevisionActions().map(action=>({
    id:'revision_'+revisionToken(action.plan,action.day),label:'Revise: '+action.plan.topic,
    desc:(action.overdue?'Overdue · ':'')+'Day '+reviewOffset(action.day)+' · Quick review + '+(prefs.practice||5)+' PYQs',action
  }));

  const list=div('tile-list');

  const dueList=reviewDisclosure('today','Revisions due · '+revTiles.length);
  if(revTiles.length)list.append(dueList);
  revTiles.forEach(tile=>{
    const isDone=!!done[tile.id];
    const row=div('tile rev-tile'+(isDone?' done-tile':''));
    const top=div('tile-top',[
      chk(isDone,()=>{
        completeNextAction(tile.action);
        render();
      }),
      (() => {const l=div('tile-label');l.textContent=tile.label;const tg=document.createElement('span');tg.className='tile-tag t-rev';tg.textContent='revise';l.appendChild(tg);return l})(),
    ]);
    if(tile.desc){const d=div('tile-desc');d.textContent=tile.desc;row.appendChild(top);row.appendChild(d);}
    else row.appendChild(top);
    dueList.appendChild(row);
  });

  allTiles.forEach((tile,idx)=>{
    const isDone=!!done[tile.id];
    const row=div('tile'+(isDone?' done-tile':''));
    row.draggable=true;
    row.dataset.id=tile.id;
    row.dataset.idx=String(idx);

    row.addEventListener('dragstart',e=>{DRAG_SRC=tile.id;row.classList.add('dragging');e.dataTransfer.effectAllowed='move';});
    row.addEventListener('dragend',()=>{row.classList.remove('dragging');document.querySelectorAll('.tile').forEach(t=>t.classList.remove('drag-over'));});
    row.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='move';row.classList.add('drag-over');});
    row.addEventListener('dragleave',()=>row.classList.remove('drag-over'));
    row.addEventListener('drop',e=>{
      e.preventDefault();row.classList.remove('drag-over');
      if(!DRAG_SRC||DRAG_SRC===tile.id)return;
      const cur=lg('g27_tile_order')||CORE_TILES.map(t=>t.id);
      const from=cur.indexOf(DRAG_SRC);const to=cur.indexOf(tile.id);
      if(from<0||to<0)return;
      cur.splice(from,1);cur.splice(to,0,DRAG_SRC);
      ls('g27_tile_order',cur);render();
    });

    const dragHandle=div('tile-drag');dragHandle.textContent='⠿';
    const cb=chk(isDone,()=>{const d=lg('g27_tile_done_'+td)||{};d[tile.id]=!d[tile.id];ls('g27_tile_done_'+td,d);const std=lg('g27_studied')||{};std[td]=true;ls('g27_studied',std);render()});
    const labelEl=div('tile-label');labelEl.textContent=tile.label;
    if(tile.tag==='core'){const tg=document.createElement('span');tg.className='tile-tag t-core';tg.textContent='core';labelEl.appendChild(tg);}
    if(tile.tag==='custom'){const tg=document.createElement('span');tg.className='tile-tag t-custom';tg.textContent='custom';labelEl.appendChild(tg);}

    const top=div('tile-top',[dragHandle,cb,labelEl]);
    if(tile.isCustom){
      const del=document.createElement('button');del.style.cssText='background:none;border:none;cursor:pointer;color:var(--tx3);font-size:16px;flex-shrink:0';del.textContent='×';
      del.onclick=()=>{const c=lg('g27_custom_'+td)||[];ls('g27_custom_'+td,c.filter(x=>x.id!==tile.id));render()};
      top.appendChild(del);
    }
    row.appendChild(top);
    if(tile.desc){const d=div('tile-desc');d.textContent=tile.desc;row.appendChild(d);}
    list.appendChild(row);
  });

  const addRow=div('add-task-row');
  const inp=document.createElement('input');inp.type='text';inp.className='add-task-inp';inp.placeholder='Add your own task for today...';inp.value=CUSTOM_INPUT;
  inp.oninput=e=>CUSTOM_INPUT=e.target.value;
  inp.onkeydown=e=>{if(e.key==='Enter')addCustom()};
  const addBtn=el('button','add-task-btn',['+ Add'],{onClick:addCustom});
  addRow.appendChild(inp);addRow.appendChild(addBtn);

  function addCustom(){
    if(!CUSTOM_INPUT.trim())return;
    const c=lg('g27_custom_'+td)||[];
    c.push({id:'cust_'+Date.now(),label:CUSTOM_INPUT.trim()});
    ls('g27_custom_'+td,c);CUSTOM_INPUT='';render();
  }

  return div('card',[div('ct',['Today\'s Tasks']),list,addRow]);
}

// ── DASHBOARD ─────────────────────────────────────────────────
function renderDashboard(){
  const {mode,emoji,color,meaning}=studyMode();
  const forgotten=forgottenTopics();
  const allActions=getAllNextActions();

  const modeBanner=div('mode-banner',[
    (()=>{const d=div('');const mn=div('mode-name');mn.textContent=emoji+' '+mode;d.appendChild(mn);const ms=document.createElement('span');ms.style.cssText='font-size:11px;color:var(--tx2)';ms.textContent=meaning;d.appendChild(ms);return d})(),
    (()=>{const d=div('');d.style.textAlign='right';const rb=document.createElement('button');rb.className='fresh-reset-btn';rb.textContent='Reset Today';rb.title='Clear today data';rb.onclick=()=>{resetTodayData();};d.appendChild(rb);return d})(),
  ]);
  modeBanner.style.borderColor=color;

 const doNextCard=div('do-next-card',[(()=>{const det=document.createElement('details');det.open=false;const sum=document.createElement('summary');sum.className='next-summary';sum.append('Revision + Missed DPPs ',el('span','next-count',[allActions.length]));det.appendChild(sum);if(!allActions.length){det.appendChild(div('next-empty',['No revisions due and no missed DPPs ✓']));}else allActions.forEach(a=>{const row=div('next-check-row');const cb=chk(false,()=>{completeNextAction(a);render();});const meta=div('next-check-meta');meta.textContent=a.type;const text=div('next-check-text');text.textContent=a.text;row.appendChild(cb);row.appendChild(meta);row.appendChild(text);det.appendChild(row);});return det;})()]);

  const forgottenAlert=forgotten.length?div('alert-card warn',[
    (()=>{const t=div('alert-title warn-t');t.textContent='⚠ UNTOUCHED TOPICS';return t})(),
    ...forgotten.map(f=>{const r=div('alert-row');r.textContent=f.name+' — untouched for '+f.days+' days';return r;})
  ]):null;

  return div('',[
    modeBanner,renderStudyTarget(),weeklyOverview(),masterPanel(true),
    renderDrillMode(),renderPYQTracker(),doNextCard,forgottenAlert,
    renderHeatmap(),renderSessionHistory(),
  ].filter(Boolean));
}

// ── STUDY CALENDAR ────────────────────────────────────────────
let CAL_VIEW=new Date();CAL_VIEW.setDate(1);
let CAL_SELECTED=todayKey();
function calEvents(){return lg('g27_calendar_events')||[];}
function calLogs(){return lg('g27_calendar_logs')||{};}
function calSaveEvents(v){ls('g27_calendar_events',v);}
function calEsc(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function calSubjects(){const out=[];const seen=new Set();PHASES.forEach(p=>p.subjects.forEach(s=>{if(!seen.has(s.id)){seen.add(s.id);out.push({id:s.id,name:s.name});}}));return out;}
function calSubjectName(id){return id==='general'?'General':calSubjects().find(s=>s.id===id)?.name||id||'Study';}
function calInput(label,type,name,value='',options){
  const wrap=div('cal-field');const lab=el('label','',[label]);
  let input;
  if(type==='select'){
    input=document.createElement('select');input.className='cal-input';
    (options||[]).forEach(o=>{const op=document.createElement('option');op.value=o.value;op.textContent=o.label;if(o.value===value)op.selected=true;input.appendChild(op);});
  }else{input=document.createElement('input');input.className='cal-input';input.type=type;input.value=value;}
  input.name=name;wrap.appendChild(lab);wrap.appendChild(input);return {wrap,input};
}
function calStudySummary(k){
  const logs=calLogs()[k]||[];const mins=Math.floor((lg('g27_total_'+k)||0)/60);const wins=lg('g27_win_'+k)||{};const tiles=Object.values(lg('g27_tile_done_'+k)||{}).filter(Boolean).length;
  const note=lg('g27_note_'+k);
  const dailyNote=typeof note==='string'?note:'';
  return {logs,mins,wins,tiles,dailyNote,has:!!dailyNote||dailyActivity(k).length>0||mins>0||Object.values(wins).some(Boolean)||tiles>0||logs.length>0||!!(lg('g27_studied')||{})[k]};
}
function calMarkEvent(id){const ev=calEvents();const item=ev.find(e=>e.id===id);if(item){item.done=!item.done;calSaveEvents(ev);render();}}
function calDeleteEvent(id){calSaveEvents(calEvents().filter(e=>e.id!==id));render();}
function calEventRow(e){
  const row=div('cal-item');const main=div('cal-item-main');const title=div('cal-item-title');title.textContent=e.title;const meta=div('cal-item-meta');meta.textContent=[e.time||'',e.type||'Task',e.notes||''].filter(Boolean).join(' · ');main.appendChild(title);main.appendChild(meta);
  const missed=!e.done&&e.date<todayKey();const chip=div('cal-chip'+(e.done?' done':''));chip.textContent=e.done?'Done':missed?'Missed':e.type||'Task';row.appendChild(main);row.appendChild(chip);
  row.appendChild(btn('cal-icon-btn',e.done?'↶':'✓',()=>calMarkEvent(e.id)));row.appendChild(btn('cal-icon-btn','×',()=>calDeleteEvent(e.id)));return row;
}
function renderUpcomingCalendar(){
  const today=todayKey();const next=calEvents().filter(e=>e.date>=today&&!e.done).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time)).slice(0,4);
  const card=div('card',[div('ct',['Upcoming Calendar Events'])]);
  if(!next.length)card.appendChild(div('cal-empty',['No upcoming events planned. Add revision sessions, PYQ targets or mock tests in Calendar.']));
  else next.forEach(e=>{const row=calEventRow(e);const meta=row.querySelector('.cal-item-meta');if(meta)meta.textContent=fmtDate(e.date)+(e.time?' · '+e.time:'')+' · '+(e.type||'Task');card.appendChild(row);});
  card.appendChild(btn('btn btn-gh','Open Calendar →',()=>{TAB='calendar';ls('g27_tab',TAB);render();}));return card;
}
function calRevisionItemsForDate(dateStr,plans=revisionPlans(readNotesForRevision()),subjects=subjectReviews()){
  const out=[],today=todayKey();
  for(const plan of plans)for(const step of plan.steps){
    if(step.done||!(step.dueDate===dateStr||dateStr===today&&step.dueDate<today))continue;
    out.push({...step,plan,subj:plan.subj,topic:plan.topic,kind:plan.kind,overdue:step.dueDate<today});
  }
  subjects.forEach(item=>{
    if(item.dueDate===dateStr || dateStr===today&&item.overdue)out.push(item);
  });
  return out.sort((a,b)=>priorityOrder(a,b,today)||a.subj.localeCompare(b.subj)||a.topic.localeCompare(b.topic)||a.day-b.day);
}
function completeScheduledRevision(plan,day){
  const confidence=window.prompt('Confidence after revision (optional): 1 = low, 5 = strong. Leave blank to skip.','');
  if(confidence===null)return;
  const questions=window.prompt('Questions solved (optional):',''); if(questions===null)return;
  if(markRevisionStep(plan,day,true,{
    confidence:confidence.trim()?Math.max(1,Math.min(5,parseInt(confidence,10)||1)):null,
    questionsSolved:questions.trim()?Math.max(0,parseInt(questions,10)||0):null
  }))render();
}
function calRevisionRow(item){
  const stage=(item.kind==='subject'?'R':'D')+item.day;
  const shown=item.kind==='subject'?stage:'D'+reviewOffset(item.day);
  const row=div('cal-item',[div('cal-item-main',[
    div('cal-item-title',[calSubjectName(item.subj)+' · '+item.topic]),
    priorityHint(item.plan),
    div('cal-item-meta',[(item.carried?'Carried from ':item.overdue?'Overdue · Scheduled for ':'Scheduled for ')+fmtDate(item.dueDate)+' · '+reviewTasks[stage]])
  ]),div('cal-chip'+(item.done?' done':item.overdue?' missed':''),[shown])]);
  if(item.done)row.append(div('cal-item-meta',[item.completedOn?'Completed '+fmtDate(item.completedOn):'Completed · date unknown']));
  else if(item.kind==='subject')row.append(btn('cal-icon-btn','Record',()=>openSubjectReview(item.subj)));
  else if(item.dueDate<=todayKey())row.append(btn('cal-icon-btn','Complete',()=>completeScheduledRevision(item.plan,item.day)));
  return row;
}
function calendarRevisionHistory(plans){
  const events=new Map();
  for(const event of revisionLedger())events.set(revisionToken(event,event.day),event);
  for(const plan of plans)for(const step of plan.steps){
    const id=revisionToken(plan,step.day);
    if(events.has(id)&&plan.kind==='topic')events.set(id,{...events.get(id),topic:plan.topic});
    if(step.result&&!events.has(id))events.set(id,{...step.result,kind:plan.kind,subj:plan.subj,topic:plan.topic,day:step.day});
  }
  const db=readMaster();
  if(db)for(const subject of masterSubjects(db))for(const day of [1,2,3]){
    const completedOn=subject['r'+day];
    const dueDate=[null,subject.finished,subject.r1&&studyDatePlus(subject.r1,r2Gap),subject.due3][day];
    if(validStudyDate(completedOn))events.set('subject:'+subject.id+':'+day,
      {kind:'subject',subj:subject.id,topic:'Subject review',day,completedOn,dueDate});
  }
  return [...events.values()];
}
function calendarReminderSeries(plans,subjects,history){
  const reminders=new Map();
  const key=item=>item.kind==='subject'?JSON.stringify(['subject',item.subj,item.day]):revisionToken(item,item.day);
  for(const plan of plans)for(const step of plan.steps){
    reminders.set(revisionToken(plan,step.day),{
      ...step,plan,kind:plan.kind,subj:plan.subj,topic:plan.topic,
      dueDate:validStudyDate(step.result?.dueDate)?step.result.dueDate:step.dueDate,completedOn:step.result?.completedOn
    });
  }
  for(const item of subjects)if(validStudyDate(item.dueDate))reminders.set(key(item),item);
  for(const event of history)if(validStudyDate(event.dueDate)){
    const id=key(event);
    reminders.set(id,{...reminders.get(id),...event,done:true});
  }
  return [...reminders.values()].sort((a,b)=>a.dueDate.localeCompare(b.dueDate)||a.topic.localeCompare(b.topic));
}
function calendarRemindersForDate(date,series,today){
  return series.flatMap(item=>{
    const carried=item.dueDate<date&&date<=today&&(!item.done||item.completedOn>=date);
    return item.dueDate===date||carried?[{...item,carried,overdue:!item.done&&item.dueDate<today}]:[];
  });
}
function renderCalendar(){
  const year=CAL_VIEW.getFullYear(),month=CAL_VIEW.getMonth();const monthName=CAL_VIEW.toLocaleDateString('en-IN',{month:'long',year:'numeric'});
  const wrap=div('');
  const header=div('card');const toolbar=div('cal-toolbar');const title=div('cal-month',[monthName]);const actions=div('cal-actions');
  actions.appendChild(btn('cal-icon-btn','‹',()=>{CAL_VIEW.setMonth(CAL_VIEW.getMonth()-1);render();}));actions.appendChild(btn('cal-icon-btn','Today',()=>{CAL_VIEW=new Date();CAL_VIEW.setDate(1);CAL_SELECTED=todayKey();render();}));actions.appendChild(btn('cal-icon-btn','›',()=>{CAL_VIEW.setMonth(CAL_VIEW.getMonth()+1);render();}));toolbar.appendChild(title);toolbar.appendChild(actions);header.appendChild(toolbar);
  const grid=div('cal-grid');['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].forEach(d=>grid.appendChild(div('cal-weekday',[d])));
  const first=new Date(year,month,1);const offset=(first.getDay()+6)%7;const start=new Date(year,month,1-offset);const today=todayKey();const evs=calEvents();
  const plans=revisionPlans(readNotesForRevision()),subjects=subjectReviews(),history=calendarRevisionHistory(plans);
  const reminders=calendarReminderSeries(plans,subjects,history);
  function selectDay(date,showRevisions=false){
    CAL_SELECTED=date;
    render();
    if(showRevisions){
      const heading=document.getElementById('calendar-revision-reminders');
      heading.focus({preventScroll:true});
      heading.scrollIntoView({block:'start'});
    }
  }
  for(let i=0;i<42;i++){
    const d=new Date(start);d.setDate(start.getDate()+i);const k=dateKey(d);const study=calStudySummary(k);const dayEvents=evs.filter(e=>e.date===k);const revs=calendarRemindersForDate(k,reminders,today);const classes=['cal-day',d.getMonth()!==month?'outside':'',k===CAL_SELECTED?'selected':'',k===today?'today':'',revs.length?'has-revisions':''].filter(Boolean).join(' ');
    const frame=div(classes,[],{'data-date':k});
    const cell=btn('cal-day-select','',()=>selectDay(k));
    cell.setAttribute('aria-label',fmtDate(k));
    if(k===CAL_SELECTED)cell.setAttribute('aria-current','date');
    const num=div('cal-day-num',[String(d.getDate())]);cell.appendChild(num);
    // Compact, topic-level revision labels inside each date, like the original reference calendar.
    const labels=div('cal-day-labels');
    revs.slice(0,3).forEach(r=>{const pill=div('cal-rev-label d'+r.day,[r.subj+': '+r.topic+' · '+(r.kind==='subject'?'R'+r.day:'D'+reviewOffset(r.day))]);pill.title=calSubjectName(r.subj)+' — '+r.topic+' · '+(r.kind==='subject'?'R'+r.day:'D'+reviewOffset(r.day))+(r.overdue?' (overdue)':'');labels.appendChild(pill);});
    if(study.has||plans.some(plan=>plan.base===k))labels.appendChild(el('span','cal-dot study',[],{title:'Study recorded'}));
    if(history.some(event=>event.completedOn===k))labels.appendChild(div('cal-rev-label completed-revision',['Revision completed']));
    dayEvents.slice(0,1).forEach(e=>{const pill=div('cal-rev-label event-label',[e.title]);pill.title=e.title;labels.appendChild(pill);});
    cell.appendChild(labels);frame.append(cell);
    if(revs.length>3){
      const more=btn('cal-day-more','+'+(revs.length-3)+' more',()=>selectDay(k,true));
      more.setAttribute('aria-label','Show all '+revs.length+' revision reminders for '+fmtDate(k));
      frame.append(more);
    }
    grid.appendChild(frame);
  }
  header.appendChild(grid);const legend=div('cal-legend');[['cal-dot study','Study history'],['cal-dot revision',intervals.map(d=>'D'+d).join(' / ')+' revision'],['cal-dot event','Upcoming event'],['cal-dot done','Completed event']].forEach(([cls,label])=>{const item=div('');item.appendChild(el('span',cls));item.appendChild(document.createTextNode(label));legend.appendChild(item);});header.appendChild(legend);wrap.appendChild(header);
  const selected=calStudySummary(CAL_SELECTED);const dayEvents=evs.filter(e=>e.date===CAL_SELECTED).sort((a,b)=>(a.time||'').localeCompare(b.time||''));
  const details=div('card',[div('ct',['Selected day']),div('cal-month',[new Date(CAL_SELECTED+'T12:00:00').toLocaleDateString('en-IN',{weekday:'long',day:'numeric',month:'long',year:'numeric'})])]);
  const past=CAL_SELECTED<today;
  const items=past?history.filter(r=>r.completedOn===CAL_SELECTED):
    calendarRemindersForDate(CAL_SELECTED,reminders,today).filter(r=>!r.done);
  details.append(el('h3','ct',[(past?'Completed revisions':'Revision reminders')+' · '+items.length],{id:'calendar-revision-reminders',tabindex:'-1'}));
  for(const r of items){
    const row=div('cal-item'+(past?' completed-revision':''),[
      div('cal-item-title',[calSubjectName(r.subj)+' · '+r.topic]),div('cal-chip',[revisionLabel(r)])
    ]);
    if(past)row.append(div('cal-item-meta',[fmtDate(r.completedOn)]));
    else if(CAL_SELECTED===today)row.append(btn('cal-icon-btn','Complete',()=>r.kind==='subject'?openSubjectReview(r.subj):completeScheduledRevision(r.plan,r.day)));
    details.append(row);
  }
  if(!items.length)details.append(div('cal-empty',[past?'No dated completions.':'No pending revisions.']));
  const study=el('details','note-group',[el('summary','',['Study & events'])]);
  const datedStudy=plans.filter(plan=>plan.base===CAL_SELECTED);
  if(selected.dailyNote)study.append(div('cal-item',[div('cal-item-main',[
    div('cal-item-title',['Daily note']),div('note-card-body',[selected.dailyNote])
  ])]));
  for(const plan of datedStudy)study.append(div('cal-item',[div('cal-item-title',[
    calSubjectName(plan.subj)+' · '+plan.topic+' · '+(plan.kind==='note'?'Note saved':'Topic studied')
  ])]));
  for(const r of dailyActivity(CAL_SELECTED)){
    const fields=[r.lectures!=null?r.lectures+' lectures':'',r.hours!=null?r.hours+' h':'',r.attempt!=null?r.attempt+' PYQs':'',r.revision==='Yes'?'Revised':'',r.notes==='Yes'?'Notes updated':''];
    study.append(div('cal-item',[div('cal-item-main',[div('cal-item-title',[calSubjectName(r.subject)+' / Daily']),div('cal-item-meta',[fields.filter(Boolean).join(', ')])])]));
  }
  if(selected.logs.length){selected.logs.forEach((log,i)=>{const row=div('cal-item');const main=div('cal-item-main',[div('cal-item-title',[log.subjectName||calSubjectName(log.subject)]),div('cal-item-meta',[[log.activity,log.topic,log.minutes?log.minutes+' min':''].filter(Boolean).join(' · ')])]);row.appendChild(main);row.appendChild(btn('cal-icon-btn','×',()=>{const all=calLogs();all[CAL_SELECTED]=(all[CAL_SELECTED]||[]).filter((_,j)=>j!==i);if(!all[CAL_SELECTED].length)delete all[CAL_SELECTED];ls('g27_calendar_logs',all);render();}));study.appendChild(row);});}
  if(selected.mins||Object.values(selected.wins).some(Boolean)||selected.tiles){const meta=div('cal-item-meta',['Existing tracker record: '+(selected.mins?selected.mins+' minutes timer time':'')+(Object.values(selected.wins).some(Boolean)?' · '+Object.values(selected.wins).filter(Boolean).length+' daily wins':'')+(selected.tiles?' · '+selected.tiles+' tasks completed':'')]);study.appendChild(meta);}
  for(const event of dayEvents)study.append(div('cal-item',[div('cal-item-main',[
    div('cal-item-title',[event.title]),
    div('cal-item-meta',[[event.done?'Completed event':'Scheduled event',event.time,event.type,event.notes].filter(Boolean).join(' · ')])
  ])]));
  if(study.childElementCount>1)details.append(study);
  wrap.appendChild(details);return wrap;
}

function renderHeatmap(){
  const WEEKS=Math.min(104,Number(prefs.heat)||26),MN=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  const today=new Date();today.setHours(0,0,0,0);
  const startDay=new Date(today);startDay.setDate(today.getDate()-(WEEKS*7-1));

  const weeks=[];const cur=new Date(startDay);
  for(let w=0;w<WEEKS;w++){
    const week=[];
    for(let d=0;d<7;d++){
      const k=dateKey(cur);
      const mins=Math.floor((lg('g27_total_'+k)||0)/60);
      week.push({k,mins,isFuture:cur>today,month:cur.getMonth()});
      cur.setDate(cur.getDate()+1);
    }
    weeks.push(week);
  }

  const monthRow=div('heatmap-months');
  let lastM=-1;
  weeks.forEach(week=>{
    const lbl=div('heatmap-mlbl');
    const m=week[0].month;
    if(m!==lastM){lbl.textContent=MN[m];lastM=m;}
    monthRow.appendChild(lbl);
  });

  const grid=div('heatmap-grid');
  weeks.forEach(week=>{
    const col=div('heatmap-col');
    week.forEach(day=>{
      const cell=div('heatmap-cell');
      if(day.isFuture){cell.style.opacity='0.2';}
      else{const lvl=day.mins>=300?4:day.mins>=180?3:day.mins>=60?2:day.mins>=1?1:0;if(lvl>0)cell.dataset.level=String(lvl);}
      cell.title=fmtDate(day.k)+(day.mins>0?': '+day.mins+'m studied':': no study');
      col.appendChild(cell);
    });
    grid.appendChild(col);
  });

  const swatches=[{bg:'var(--bg4)',lbl:'None'},{bg:'rgba(217,119,6,.22)',lbl:'<1h'},{bg:'rgba(217,119,6,.48)',lbl:'1-3h'},{bg:'rgba(217,119,6,.76)',lbl:'3-5h'},{bg:'var(--acc)',lbl:'5h+'}];
  const legend=div('heatmap-legend');
  legend.appendChild(document.createTextNode('Less '));
  swatches.forEach(s=>{const sw=document.createElement('span');sw.className='hm-swatch';sw.style.background=s.bg;sw.title=s.lbl;legend.appendChild(sw);});
  legend.appendChild(document.createTextNode(' More'));

  return div('card',[div('ct',['Study Heatmap — Last '+WEEKS+' Weeks']),div('heatmap-wrap',[monthRow,grid]),legend]);
}

// ── SESSION HISTORY ───────────────────────────────────────────
function renderSessionHistory(){
  const WIN_LBL={lecture:'Lecture',dpp:'DPP',recall:'Recall',pyq:'PYQ'};
  const today=new Date();const entries=[];
  const historyDays=Math.min(365,Number(prefs.history)||30);
  for(let i=1;i<=historyDays;i++){
    const d=new Date(today);d.setDate(today.getDate()-i);
    const k=dateKey(d);
    const mins=Math.floor((lg('g27_total_'+k)||0)/60);
    const wins=lg('g27_win_'+k)||{};
    const winKeys=Object.entries(wins).filter(([,v])=>v).map(([wk])=>wk);
    const tileCount=Object.values(lg('g27_tile_done_'+k)||{}).filter(Boolean).length;
    if(mins>0||winKeys.length>0||tileCount>0)entries.push({k,mins,winKeys,tileCount});
  }
  if(!entries.length)return null;

  const rows=entries.map(e=>{
    const row=div('sess-row');
    const dateEl=div('sess-date');dateEl.textContent=fmtDate(e.k);
    const timeEl=div('sess-time');timeEl.textContent=e.mins>0?e.mins+'m':'—';
    const badges=div('sess-badges');
    e.winKeys.forEach(wk=>{const b=div('sess-badge sess-win');b.textContent=WIN_LBL[wk]||wk;badges.appendChild(b);});
    if(e.tileCount>0){const b=div('sess-badge sess-tile');b.textContent=e.tileCount+' tasks';badges.appendChild(b);}
    row.appendChild(dateEl);row.appendChild(badges);row.appendChild(timeEl);
    return row;
  });

  const det=document.createElement('details');
  const sum=document.createElement('summary');
  sum.className='next-summary';
  sum.append('Session History — Last '+historyDays+' Days ',el('span','next-count',[entries.length+' days']));
  det.appendChild(sum);
  rows.forEach(r=>det.appendChild(r));
  return div('card',[det]);
}

// ── STUDY TARGET RING ─────────────────────────────────────────
function renderStudyTarget(){
  const R=44,C=2*Math.PI*R;
  const target=parseFloat(lg('g27_daily_target')||6);
  const td=todayKey();
  const totSecs=lg('g27_total_'+td)||0;
  const targetSecs=target*3600;
  const pct=Math.min(1,totSecs/targetSecs);
  const done=pct>=1;
  const offset=C*(1-pct);
  const doneH=Math.floor(totSecs/3600),doneM=Math.floor((totSecs%3600)/60);
  const doneStr=doneH>0?doneH+'h '+String(doneM).padStart(2,'0')+'m':doneM+'m';
  const goalStr=Number.isInteger(target)?target+'h':target+'h';
  const remain=Math.max(0,targetSecs-totSecs);
  const remH=Math.floor(remain/3600),remM=Math.floor((remain%3600)/60);
  const remStr=done?'Goal reached! 🎯':(remH>0?remH+'h '+String(remM).padStart(2,'0')+'m left':remM+'m left');

  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 110 110');svg.setAttribute('width','110');svg.setAttribute('height','110');svg.className='target-ring-svg';
  const track=document.createElementNS('http://www.w3.org/2000/svg','circle');
  track.setAttribute('cx','55');track.setAttribute('cy','55');track.setAttribute('r',String(R));track.className='ring-track';
  const fill=document.createElementNS('http://www.w3.org/2000/svg','circle');
  fill.setAttribute('cx','55');fill.setAttribute('cy','55');fill.setAttribute('r',String(R));
  fill.setAttribute('stroke-dasharray',C.toFixed(2));
  fill.setAttribute('stroke-dashoffset',offset.toFixed(2));
  fill.className='ring-fill'+(done?' done':'');
  fill.id='g27-ring-fill';
  svg.appendChild(track);svg.appendChild(fill);

  const center=div('target-ring-center');
  const val=div('target-ring-val'+(done?' done':''));val.id='g27-ring-val';val.textContent=doneStr;
  const pctEl=div('target-ring-pct');pctEl.id='g27-ring-pct';pctEl.textContent=Math.round(pct*100)+'%';
  center.appendChild(val);center.appendChild(pctEl);

  const wrap=div('target-ring-wrap');wrap.appendChild(svg);wrap.appendChild(center);

  const right=div('target-right');
  const titleEl=div('ct',['Daily Target']);
  const goalEl=div('target-goal-val');goalEl.textContent=goalStr;
  const statusEl=div('target-status');statusEl.style.color=done?'var(--suc)':'var(--tx2)';statusEl.textContent=remStr;

  const setRow=div('target-set-row');
  const setLbl=div('target-set-lbl');setLbl.textContent='Goal:';
  const inp=document.createElement('input');
  inp.type='number';inp.min='1';inp.max='16';inp.step='0.5';
  inp.className='target-inp';inp.value=target;
  inp.id='g27-target-inp';
  inp.onchange=e=>{
    const v=parseFloat(e.target.value);
    if(v>=0.5&&v<=16){ls('g27_daily_target',v);render();}
  };
  const setHint=div('');setHint.style.cssText='font-size:11px;color:var(--tx3)';setHint.textContent='hrs';
  setRow.appendChild(setLbl);setRow.appendChild(inp);setRow.appendChild(setHint);

  right.appendChild(titleEl);right.appendChild(goalEl);right.appendChild(statusEl);right.appendChild(setRow);

  const inner=div('target-inner');inner.appendChild(wrap);inner.appendChild(right);
  return div('target-card',[inner]);
}

// ── DRILL MODE ────────────────────────────────────────────────
function renderDrillMode(){
  const items=drillTopics();
  const disclosure=document.createElement('details');disclosure.className='drill-disclosure';
  const summary=document.createElement('summary');summary.textContent='Drill Mode — Top 5 Weak Topics'+(items.length?' ('+items.length+')':'');disclosure.appendChild(summary);
  const content=div('card');
  if(!items.length){content.appendChild(div('drill-done-msg',['All started topics complete — great work!']));disclosure.appendChild(content);return disclosure;}
  const rows=items.map(item=>{
    const row=div('drill-item');
    const info=div('');info.style.flex='1';info.style.minWidth='0';
    const topicEl=div('drill-topic');topicEl.textContent=item.topicName;
    const meta=div('');meta.style.cssText='display:flex;gap:6px;align-items:center;margin-top:3px';
    const subEl=div('drill-subject');subEl.textContent=item.subjName.split(' ')[0];
    const wtEl=div('drill-weight');wtEl.textContent=item.weight+'%';
    const barWrap=div('');barWrap.style.cssText='height:3px;background:var(--bg4);border-radius:2px;margin-top:5px;width:100%';
    const barFill=div('');barFill.style.cssText='height:3px;background:var(--acc);border-radius:2px;width:'+item.completion+'%;transition:width .4s';
    barWrap.appendChild(barFill);meta.appendChild(subEl);meta.appendChild(wtEl);info.appendChild(topicEl);info.appendChild(meta);info.appendChild(barWrap);
    const dBtn=el('button','drill-btn',['Mark Done'],{onClick:()=>{const t=lg('g27_topics')||{};t[item.topicKey]=true;ls('g27_topics',t);revSchedule(item.subjId,item.topicName);updateSubjTouch(item.subjId);markStudiedToday();render();}});
    row.appendChild(info);row.appendChild(dBtn);return row;
  });
  summary.title='Ranked by GATE weight × completion gap';
  rows.forEach(r=>content.appendChild(r));disclosure.appendChild(content);return disclosure;
}

// ── PYQ SCORE TRACKER (Feature 3) ─────────────────────────────
function renderPYQTracker(){
  const scores=lg('g27_pyq_scores')||[];
  const pyqSubj=PHASES.find(p=>p.id==='p6').subjects.find(s=>s.id==='pyq');
  const paperYears=pyqSubj?pyqSubj.topics.map(t=>t.n):['GATE CS 2024','GATE CS 2023','GATE CS 2022','GATE CS 2021','GATE CS 2020'];

  const sel=document.createElement('select');sel.className='pyq-sel';
  if(!paperYears.includes(PYQ_PAPER))PYQ_PAPER=paperYears[0];
  paperYears.forEach(yr=>{const o=document.createElement('option');o.value=yr;o.textContent=yr;if(yr===PYQ_PAPER)o.selected=true;sel.appendChild(o);});
  sel.onchange=e=>{PYQ_PAPER=e.target.value;};

  const scoreInp=document.createElement('input');
  scoreInp.type='number';scoreInp.min='0';scoreInp.max='100';scoreInp.step='1';
  scoreInp.className='pyq-score-inp';scoreInp.placeholder='28';scoreInp.value=PYQ_SCORE;
  scoreInp.oninput=e=>{PYQ_SCORE=e.target.value;};

  const slash=document.createElement('span');
  slash.style.cssText='font-size:16px;color:var(--tx3);font-weight:700;font-family:\'JetBrains Mono\',monospace;padding:0 2px';
  slash.textContent='/';

  const totalInp=document.createElement('input');
  totalInp.type='number';totalInp.min='1';totalInp.max='200';totalInp.step='1';
  totalInp.className='pyq-score-inp';totalInp.placeholder='65';totalInp.value=PYQ_TOTAL;
  totalInp.oninput=e=>{PYQ_TOTAL=e.target.value;};

  const logBtn=el('button','pyq-log-btn',['Log Score'],{onClick:()=>{
    const s=parseFloat(PYQ_SCORE);
    const t=Number(PYQ_TOTAL);
    if(!Number.isFinite(s)||s<0||!Number.isInteger(t)||t<1||t>200||s>t)return alert('Check the score and maximum total.');
    const ex=lg('g27_pyq_scores')||[];
    ex.unshift({id:'pyq_'+Date.now(),paper:PYQ_PAPER,score:s,total:t,date:todayKey()});
    ls('g27_pyq_scores',ex);
    PYQ_SCORE='';
    markStudiedToday();
    render();
  }});

  const formRow=div('pyq-row');
  formRow.appendChild(sel);formRow.appendChild(scoreInp);formRow.appendChild(slash);formRow.appendChild(totalInp);formRow.appendChild(logBtn);


  let body=null;
  if(scores.length>0){
    const recent=scores.slice(0,8).slice().reverse();
    const barsWrap=div('pyq-bars');
    recent.forEach(e=>{
      const pct=Math.round((e.score/e.total)*100);
      const wrap=div('pyq-bar-wrap');
      const bar=div('pyq-bar');
      bar.style.height=Math.max(4,Math.round(pct*0.56))+'px';
      bar.style.background=pct>=50?'var(--suc)':pct>=35?'var(--acc)':'var(--dan)';
      const lbl=div('pyq-bar-lbl');lbl.textContent=pct+'%';
      wrap.appendChild(bar);wrap.appendChild(lbl);barsWrap.appendChild(wrap);
    });

    const listRows=scores.slice(0,5).map(e=>{
      const pct=Math.round((e.score/e.total)*100);
      const row=div('pyq-entry-row');
      const nameEl=div('');nameEl.style.cssText='font-size:12px;font-weight:600;color:var(--tx);flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap';nameEl.textContent=e.paper;
      const scoreEl=div('');scoreEl.style.cssText='font-size:12px;color:var(--tx2);font-family:\'JetBrains Mono\',monospace;flex-shrink:0;margin:0 8px';scoreEl.textContent=e.score+'/'+e.total;
      const pctEl=div('pyq-pct '+(pct>=50?'good':pct>=35?'mid':'low'));pctEl.textContent=pct+'%';
      const dateEl=div('');dateEl.style.cssText='font-size:10px;color:var(--tx3);flex-shrink:0;margin:0 8px';dateEl.textContent=fmtDate(e.date);
      const del=document.createElement('button');del.style.cssText='background:none;border:none;cursor:pointer;color:var(--tx3);font-size:14px;padding:0;flex-shrink:0';del.textContent='×';
      del.onclick=()=>{const ex=lg('g27_pyq_scores')||[];ls('g27_pyq_scores',ex.filter(x=>x.id!==e.id));render();};
      row.appendChild(nameEl);row.appendChild(scoreEl);row.appendChild(pctEl);row.appendChild(dateEl);row.appendChild(del);
      return row;
    });

    body=div('');body.appendChild(barsWrap);listRows.forEach(r=>body.appendChild(r));
  }

  return div('card',[div('ct',['PYQ Score Tracker']),formRow,body].filter(Boolean));
}

function renderToday(){return div('',[renderTiles(),renderTimer()])}

// ── PHASES ────────────────────────────────────────────────────
function renderPhases(){
 const highlighted=revGetHighlighted();
 return div('',PHASES.map(ph=>{
  const pct=phPct(ph),st=phStatus(ph),isEx=EXP===ph.id,subjects=getPhaseSubjects(ph);
  const hdr=div('ph-hdr',[div('',[(()=>{const r=document.createElement('div');r.style.cssText='display:flex;align-items:center;gap:6px;margin-bottom:2px';const n=div('ph-name');n.textContent=phaseTitle(ph);const b=div('badge '+(st==='done'?'b-done':st==='active'?'b-act':st==='overdue'?'b-late':'b-soon'));b.textContent=st;r.appendChild(n);r.appendChild(b);return r})(),(()=>{const m=div('ph-meta');m.textContent=ph.period+' · '+subjects.length+' subject(s)';return m})()]),(()=>{const p=div('ph-pct');p.textContent=pct+'%';return p})()]);
  hdr.addEventListener('click',()=>{EXP=isEx?null:ph.id;EXS=null;render()});
  const c=div('card');
  c.addEventListener('dragover',e=>{if(SUBJECT_DRAG){e.preventDefault();c.classList.add('phase-drop-active');}});
  c.addEventListener('dragleave',()=>c.classList.remove('phase-drop-active'));
  c.addEventListener('drop',e=>{if(!SUBJECT_DRAG)return;e.preventDefault();c.classList.remove('phase-drop-active');moveSubjectToPhase(SUBJECT_DRAG,ph.id);SUBJECT_DRAG=null;render();});
  c.appendChild(hdr);c.appendChild((()=>{const b=div('pbg');b.style.margin='10px 0 6px';const f=div('pf'+(pct===100?' g':''));f.style.width=pct+'%';b.appendChild(f);return b})());
  c.appendChild(phaseEditor(ph));
  if(isEx){const body=div('');body.style.marginTop='4px';
   if(!subjects.length){body.appendChild(div('phase-empty',['Drop subjects here.']));}
   subjects.forEach(subj=>{
    const sp=subPct(subj),isExS=EXS===subj.id;
    const drag=div('subj-drag');drag.textContent='⠿';drag.title='Drag subject to another phase';
    const sh=div('sh',[drag,div('sn',[subj.name]),div('sp',[sp+'% '+(isExS?'▲':'▼')])]);
    sh.draggable=true;sh.dataset.subj=subj.id;
    sh.addEventListener('dragstart',e=>{SUBJECT_DRAG=subj.id;sh.classList.add('subj-dragging');e.dataTransfer.effectAllowed='move';e.stopPropagation();});
    sh.addEventListener('dragend',()=>{SUBJECT_DRAG=null;sh.classList.remove('subj-dragging');document.querySelectorAll('.phase-drop-active').forEach(x=>x.classList.remove('phase-drop-active'));});
    sh.addEventListener('click',()=>{EXS=isExS?null:subj.id;render()});body.appendChild(sh);
    if(!isExS){const b=div('pbg');b.style.margin='3px 0 6px';const f=div('pf'+(sp===100?' g':''));f.style.width=sp+'%';b.appendChild(f);body.appendChild(b);}
    if(isExS){const sb=div('sbody');const tops=lg('g27_topics')||{},dpps=lg('g27_dpps')||{};subj.topics.forEach(tp=>{const tk=subj.id+'::'+tp.n,dk=subj.id+'::dpp::'+tp.n,qk=subj.id+'::pyq::'+tp.n;const tDone=!!tops[tk],dDone=!!dpps[dk],qDone=!!dpps[qk],isHL=highlighted.has(subj.id+'::'+tp.n);const row=div('tpc');if(isHL)row.style.cssText='background:var(--acc3);border-radius:6px;padding:4px 6px;margin-bottom:2px';const cb=chk(tDone,()=>{const t=lg('g27_topics')||{};const was=t[tk];t[tk]=!t[tk];ls('g27_topics',t);if(!was&&t[tk]){revSchedule(subj.id,tp.n);updateSubjTouch(subj.id);markStudiedToday();}render();});const nm=div('tpc-n'+(tDone?' tpc-dn':''));nm.textContent=tp.n;if(isHL){const rb=document.createElement('span');rb.className='rev-badge';rb.textContent='revise now';nm.appendChild(rb);}const tags=div('ttags',[(()=>{const d=document.createElement('span');d.className='ptag'+(dDone?' d1':'');d.textContent=dDone?'DPP ✓':'DPP';d.onclick=()=>{const t=lg('g27_dpps')||{};t[dk]=!t[dk];ls('g27_dpps',t);if(t[dk])markStudiedToday();render()};return d})(),(()=>{const d=document.createElement('span');d.className='ptag'+(qDone?' d2':'');d.textContent=qDone?'PYQ ✓':'PYQ';d.onclick=()=>{const t=lg('g27_dpps')||{};t[qk]=!t[qk];ls('g27_dpps',t);if(t[qk])markStudiedToday();render()};return d})()]);row.appendChild(cb);row.appendChild(nm);row.appendChild(tags);sb.appendChild(row);});body.appendChild(sb);}
   });c.appendChild(body);
  }
  return c;
 }));
}

// ── NOTES (Card System) ───────────────────────────────────────
const noteSubjects=new Map([['general','General'],...REV_SUBJECTS_LIST.map(s=>[s.id,s.name])]);
const importance=new Map([['unsorted','Normal'],['good','📌 Good to Remember'],['important','⭐ Very Important']]);
const noteFilters={subject:'',category:'',topic:''};
const expandedNoteSubjects=new Set();
const reviewView={stage:'Today',query:'',page:0};
const emptyNote=()=>({subject:'general',category:'unsorted',topics:'',editing:null});
let noteDraft=emptyNote(),noteSaving=false;
const draftKey='tracker:note-draft:1';
let draftTimer,draftMessage='',draftChecked=false,pendingNote=null;
function draftStatus(message){
  draftMessage=message;
  const label=document.querySelector('#draft-status');
  if(label)label.textContent=message;
}
function flushDraft(){
  clearTimeout(draftTimer);
  if(!noteDirty()||!draftChecked)return;
  const {subject,category,topics,editing}=noteDraft;
  try{
    sessionStorage.setItem(draftKey,JSON.stringify({subject,category,topics,title:NOTE_TITLE,content:NOTE_CONTENT,
      original:editing?editing.source.cards[editing.index]:null,detached:!!noteDraft.detached}));
    draftStatus('Draft saved in this tab');
  }catch{draftStatus('Draft storage unavailable. Save manually.')}
}
function changedDraft(){
  noteDraft.dirty=true;
  draftStatus('Saving draft…');
  clearTimeout(draftTimer);
  draftTimer=setTimeout(flushDraft,350);
}
function forgetDraft(){
  clearTimeout(draftTimer);
  try{sessionStorage.removeItem(draftKey);draftStatus('')}
  catch{draftStatus('Could not clear draft storage')}
}
function restoreDraft(source){
  if(draftChecked)return;
  draftChecked=true;
  try{
    const d=JSON.parse(sessionStorage.getItem(draftKey));
    if(!d)return;
    if(![d.title,d.topics,d.subject,d.category].every(v=>typeof v==='string'))throw Error();
    richNotes.validate(d.content);
    const matches=d.original?source.cards.flatMap((c,i)=>JSON.stringify(c)===JSON.stringify(d.original)?[i]:[]):[];
    const editing=matches.length===1?{index:matches[0],source}:null;
    NOTE_TITLE=d.title;NOTE_CONTENT=d.content;
    noteDraft={subject:d.subject,category:d.category,topics:d.topics,editing,dirty:true,detached:!!d.detached||!!d.original&&!editing};
    draftStatus('Draft restored');
  }catch{draftStatus('Draft unavailable. Check browser storage.')}
}
window.addEventListener('pagehide',flushDraft);
document.addEventListener('visibilitychange',()=>{if(document.hidden)flushDraft()});
function noteDirty(){
  if(noteDraft.editing)return !!noteDraft.dirty;
  return !!(NOTE_TITLE||NOTE_CONTENT||noteDraft.topics||noteDraft.dirty);
}
window.addEventListener('beforeunload',event=>{
  flushDraft();
  if(noteDirty()||noteSaving){event.preventDefault();event.returnValue=''}
});

let editorLoading=false,editorFailed=false;
function renderNotes(){
  if(!window.richNotes){
    if(editorFailed)return div('card',['Editor unavailable. ',btn('','Retry',()=>{editorFailed=false;render()})]);
    if(!editorLoading){
      editorLoading=true;
      const script=document.createElement('script');
      script.src='g27-editor.js';
      script.onload=script.onerror=()=>{
        editorLoading=false;editorFailed=!window.richNotes;
        if(TAB==='notes')render();
      };
      document.head.append(script);
    }
    return div('card',['Loading editor…']);
  }
  if(!noteStore.loaded)return div('card',['Notes storage unavailable. Check browser permissions and reload.']);
  let source;
  try{source=noteStore.read()}catch{return div('card',['Could not read this note collection.'])}
  const {cards}=source;
  restoreDraft(source);
  if(cards.some(r=>!r||typeof r!=='object'||Array.isArray(r)))
    return div('card',['Could not read saved notes.']);
  const noteText=v=>v==null?'':typeof v==='string'?v:JSON.stringify(v);
  let q=NOTE_SEARCH.toLowerCase().trim();
  const subjectOf=c=>noteSubjects.has(c.subject)?c.subject:'general';
  const categoryOf=c=>importance.has(c.category)?c.category:'unsorted';
  const topicsOf=c=>Array.isArray(c.topicTags)?c.topicTags.filter(t=>typeof t==='string'):[];
  const topics=new Map();
  for(const card of cards)for(const t of topicsOf(card))topics.set(t.toLowerCase(),t);
  if(!topics.has(noteFilters.topic))noteFilters.topic='';
  const indexes=new Map(cards.map((card,i)=>[card,i]));
  const searchText=new Map();
  function matches(c){
    if(!searchText.has(c))searchText.set(c,[noteText(c.title),richNotes.text(c.content),...topicsOf(c)].map(t=>t.toLowerCase()));
    return searchText.get(c).some(t=>t.includes(q));
  }
  const filtered=()=>cards.filter(c=>
    (!noteFilters.subject||subjectOf(c)===noteFilters.subject)&&
    (!noteFilters.category||categoryOf(c)===noteFilters.category)&&
    (!noteFilters.topic||topicsOf(c).some(t=>t.toLowerCase()===noteFilters.topic))&&
    (!q||matches(c))
  );

  function dropdown(label,options,model,field,all){
    const select=el('select','',[],{'aria-label':label});
    if(all)select.add(new Option(all,''));
    for(const [id,name] of options)select.add(new Option(name,id));
    select.value=model[field];
    select.onchange=()=>{
      model[field]=select.value;
      if(all)render();else changedDraft();
    };
    return el('label','',[label,select]);
  }

  async function persist(next,expected=source){
    try{await noteStore.save(expected,next);return true}
    catch(error){alert(error.message||'Could not save notes. Check browser storage.');return false}
  }
  function clearDraft(){
    forgetDraft();
    richNotes.clear();NOTE_TITLE='';NOTE_CONTENT='';noteDraft=emptyNote();
  }
  async function saveNote(){
    if(noteSaving)return;
    if(!NOTE_TITLE.trim()&&!richNotes.text(NOTE_CONTENT).trim()&&!NOTE_CONTENT?.content?.some(n=>n.type==='horizontalRule'))return;
    try{richNotes.validate(NOTE_CONTENT)}catch{return alert('Unsupported formatting. Check links and styles before saving.')}
    const {editing,subject,category}=noteDraft;
    const unique=new Map();
    for(const tag of noteDraft.topics.split(',').map(t=>t.trim()).filter(Boolean)){
      if(!unique.has(tag.toLowerCase()))unique.set(tag.toLowerCase(),tag);
    }
    const next=cards.slice();
    const original=editing?cards[editing.index]:{id:'nc_'+crypto.randomUUID(),date:todayKey()};
    const note={...original,title:NOTE_TITLE.trim()||'Untitled',content:NOTE_CONTENT,subject,category,topicTags:[...unique.values()]};
    if(editing)next[editing.index]=note;
    else next.unshift(note);
    noteSaving=true;
    writeCard.inert=true;
    const saved=await persist(next,editing?editing.source:source);
    writeCard.inert=false;
    noteSaving=false;
    if(!saved)return;
    if(!editing)markStudiedToday();
    NOTE_SEARCH='';
    Object.assign(noteFilters,{subject:'',category:'',topic:''});
    clearDraft();render();
  }
  const tagInput=el('input','',[],{placeholder:'Pointers, Recursion',value:noteDraft.topics});
  tagInput.oninput=()=>{noteDraft.topics=tagInput.value;changedDraft()};
  const searchBar=(()=>{
    const row=div('search-row');
    const inp=document.createElement('input');
    inp.type='text';inp.id='g27-note-search';inp.className='search-inp';
    inp.placeholder='Search titles, content or topics…';inp.value=NOTE_SEARCH;
    inp.oninput=e=>{
      NOTE_SEARCH=e.target.value;
      q=NOTE_SEARCH.toLowerCase().trim();
      refreshLibrary();
    };
    const clear=btn('search-clr','× Clear',()=>{
      NOTE_SEARCH=q=inp.value='';
      refreshLibrary();
      inp.focus();
    });
    row.append(inp,clear,el('span','search-count'));
    return row;
  })();

  const writeCard=div('card',[
    div('ct',[noteDraft.editing?'Edit Note':'Write a Note']),
    (()=>{const i=document.createElement('input');i.type='text';i.className='note-title-inp';i.placeholder='Note title (e.g. DBMS — BCNF rules)';i.value=NOTE_TITLE;i.oninput=e=>{NOTE_TITLE=e.target.value;changedDraft()};return i})(),
    richNotes.mount(NOTE_CONTENT,doc=>{NOTE_CONTENT=doc;changedDraft()},saveNote),
    div('note-fields',[
      dropdown('Subject',noteSubjects,noteDraft,'subject'),
      dropdown('Importance',importance,noteDraft,'category'),
      el('label','',['Topics (comma-separated)',tagInput])
    ]),
    noteDraft.detached&&div('warn',['Original changed or missing. Saving creates a new note.']),
    btn('note-save-btn',noteDraft.editing?'Save changes':noteDraft.detached?'Save as new note':'Save Note',saveNote),
    btn('note-edit',noteDraft.editing?'Cancel':'Discard draft',()=>{if(!noteDirty()||confirm('Discard unsaved changes?')){clearDraft();render()}}),
    el('span','cal-item-meta',[draftMessage],{id:'draft-status',role:'status'})
  ]);

  writeCard.inert=noteSaving;
  richNotes.setSave(saveNote);
  const reader=el('dialog','note-reader',[],{'aria-labelledby':'note-reader-title'});
  function openNote(card,index){
    if(reader.open)return;
    const close=btn('note-reader-close','Close',()=>reader.close());
    close.autofocus=true;
    const edit=btn('note-edit','Edit',()=>{
      if(noteSaving||noteDirty()&&!confirm('Discard current draft?'))return;
      try{richNotes.validate(card.content)}catch{return alert('Unsupported document. Original preserved.')}
      reader.close();
      forgetDraft();
      richNotes.clear();
      NOTE_TITLE=noteText(card.title);NOTE_CONTENT=card.content?.type==='doc'?card.content:noteText(card.content);
      noteDraft={editing:{index,source},subject:subjectOf(card),category:categoryOf(card),topics:topicsOf(card).join(', ')};
      render();
      document.querySelector('.note-title-inp').focus();
    });
    const del=btn('note-card-del','Delete',async()=>{
      if(!confirm('Delete this note?'))return;
      del.disabled=true;
      if(await persist(cards.filter((_,i)=>i!==index))){
        reader.close();
        render();
      }else del.disabled=false;
    });
    del.setAttribute('aria-label','Delete note');
    const level=categoryOf(card);
    const body=div('note-card-body');
    if(card.content)richNotes.display(body,card.content);
    const content=div('note-reader-content',[
      div('note-tags',[el('span','',[noteSubjects.get(subjectOf(card))]),
        el('span',level,[importance.get(level)]),...topicsOf(card).map(t=>el('span','',[t]))]),
      body
    ],{tabindex:'0',role:'region','aria-label':'Note content'});
    reader.replaceChildren(
      div('note-reader-heading',[
        el('h2','',[noteText(card.title)||'Untitled'],{id:'note-reader-title'}),
        close
      ]),
      content,
      div('note-reader-actions',[div('note-card-date',[card.date?fmtDate(card.date):'']),edit,del])
    );
    reader.showModal();
  }
  function makeNoteCard(card){
    const index=indexes.get(card);
    const title=noteText(card.title)||'Untitled';
    const node=btn('note-card','',()=>openNote(card,index));
    node.type='button';
    node.title=title;
    node.setAttribute('aria-haspopup','dialog');
    node.draggable=true;
    node.dataset.id=card.id;
    node.ondragstart=e=>{
      NOTE_DRAG_SRC={index,source};
      e.dataTransfer.setData('text/plain',title);
      e.dataTransfer.effectAllowed='move';
    };
    node.ondragend=()=>{NOTE_DRAG_SRC=null};
    node.append(el('span','note-card-title',[title]),el('span','note-chevron',['›'],{'aria-hidden':'true'}));
    return node;
  }
  const filters=div('note-fields',[
    dropdown('Filter subject',noteSubjects,noteFilters,'subject','All subjects'),
    dropdown('Filter importance',importance,noteFilters,'category','All importance'),
    dropdown('Filter topic',topics,noteFilters,'topic','All topics')
  ]);
  const targets=div('note-targets');
  for(const [category,label] of importance){
    const target=div('note-zone',[label]);
    target.ondragover=e=>{e.preventDefault();target.classList.add('drop-active')};
    target.ondragleave=()=>target.classList.remove('drop-active');
    target.ondrop=async e=>{
      e.preventDefault();
      target.classList.remove('drop-active');
      if(!NOTE_DRAG_SRC)return;
      const {index,source:before}=NOTE_DRAG_SRC;
      NOTE_DRAG_SRC=null;
      const next=cards.slice();
      next[index]={...next[index],category};
      if(await persist(next,before))render();
    };
    targets.append(target);
  }
  const libCard=div('card');
  function refreshLibrary(){
    const visCards=filtered();
    const count=searchBar.querySelector('.search-count');
    count.hidden=searchBar.querySelector('.search-clr').hidden=!q;
    count.textContent=q?visCards.length+'/'+cards.length+' notes':'';
    libCard.replaceChildren(div('ct',['Notes Library · '+visCards.length]),filters);
    if(visCards.length)libCard.append(targets);
    else libCard.append(div('note-zone-empty',[cards.length?'No matching notes':'No notes yet']));
    for(const [id,name] of noteSubjects){
      const group=visCards.filter(c=>subjectOf(c)===id);
      if(!group.length)continue;
      const grid=div('note-tile-grid');
      const subjectCount=el('span','note-group-count',[group.length+(group.length===1?' note':' notes')]);
      const section=el('details','note-group',[el('summary','',[el('span','',[name]),subjectCount]),grid]);
      let shown=0;
      function showMore(){
        const batch=group.slice(shown,shown+30);
        shown+=batch.length;
        grid.append(...batch.map(makeNoteCard));
        if(shown<group.length){
          const more=btn('note-edit','Show more',()=>{more.remove();showMore()});
          section.append(more);
        }
      }
      section.open=expandedNoteSubjects.has(id)||!!q||!!noteFilters.subject;
      if(section.open)showMore();
      section.ontoggle=()=>{
        if(section.open&&!shown)showMore();
        if(!section.isConnected||q||noteFilters.subject)return;
        if(section.open)expandedNoteSubjects.add(id);else expandedNoteSubjects.delete(id);
      };
      libCard.append(section);
    }
  }
  refreshLibrary();

  if(pendingNote){
    const index=cards.findIndex(c=>JSON.stringify(c)===pendingNote);
    pendingNote=null;
    if(index>=0)queueMicrotask(()=>{if(reader.isConnected)openNote(cards[index],index)});
    else alert('This note changed. Search again.');
  }
  return div('',[searchBar,writeCard,libCard,reader,renderNotesReview(source,openNote)]);
}

function revisionLabel(item){
  return item.kind==='subject'?'R'+item.day:'D'+reviewOffset(item.day);
}
function renderNotesReview(source,openNote){
  const today=todayKey(),plans=revisionPlans(source),views=['Today',...REV_DAYS,'Completed'];
  const groups=new Map(views.map(view=>[view,[]]));
  const history=new Map();
  for(const event of revisionLedger())if(event.kind!=='subject')
    history.set(revisionToken(event,event.day),{...event,date:event.completedOn});
  for(const plan of plans)for(const step of plan.steps){
    const row={plan,topic:plan.topic,subj:plan.subj,day:step.day};
    if(step.done)history.set(revisionToken(plan,step.day),{...row,date:step.result?.completedOn||''});
    else groups.get(step.dueDate<=today?'Today':step.day).push({...row,date:step.dueDate});
  }
  groups.set('Completed',[...history.values()]);
  const nav=div('activity-actions'),result=div('');
  const search=el('input','notif-title-inp',[],{type:'search',placeholder:'Search revisions', 'aria-label':'Search revisions'});
  search.value=reviewView.query;
  search.oninput=()=>{reviewView.query=search.value;reviewView.page=0;draw()};
  for(const view of views){
    const title=typeof view==='number'?'Upcoming D'+reviewOffset(view):view;
    nav.append(btn('cal-icon-btn',title,()=>{reviewView.stage=view;reviewView.page=0;draw()}));
  }
  function draw(){
    const {stage,query}=reviewView,completed=stage==='Completed';
    views.forEach((view,i)=>nav.children[i].setAttribute('aria-pressed',String(view===stage)));
    const rows=groups.get(stage).filter(r=>(r.topic+' '+calSubjectName(r.subj)).toLowerCase().includes(query.trim().toLowerCase()))
      .sort((a,b)=>(stage==='Today'?priorityOrder(a,b,today):(completed?-1:1)*a.date.localeCompare(b.date))||a.topic.localeCompare(b.topic));
    const size=12,pages=Math.ceil(rows.length/size);
    const page=reviewView.page=Math.max(0,Math.min(pages-1,reviewView.page));
    result.replaceChildren();
    if(!rows.length)return result.append(div('cal-empty',[query?'No matching revisions.':'No revisions here.']));
    const head=el('thead','',[el('tr','',['Note / topic','Stage',completed?'Completed':'Due',''].map(t=>el('th','',[t])))]);
    const body=el('tbody');
    for(const r of rows.slice(page*size,(page+1)*size)){
      const plan=r.plan;
      body.append(el('tr','',[
        el('th','',[plan?.kind==='note'?btn('note-edit',r.topic,()=>openNote(plan.card,plan.index)):r.topic,
          div('cal-item-meta',[calSubjectName(r.subj)]),stage==='Today'?priorityHint(plan):null],{scope:'row'}),
        el('td','',[revisionLabel(r)]),
        el('td','',[r.date?el('time','',[fmtDate(r.date)],{datetime:r.date}):'Date unknown',
          !completed&&r.date<today?div('cal-item-meta',['Overdue']):null]),
        el('td','',[stage==='Today'?btn('cal-icon-btn','Complete',()=>completeScheduledRevision(plan,r.day)):null])
      ]));
    }
    result.append(div('note-review-table',[el('table','',[head,body])]));
    if(pages>1){
      const prev=btn('cal-icon-btn','Previous',()=>{reviewView.page--;draw()});
      const next=btn('cal-icon-btn','Next',()=>{reviewView.page++;draw()});
      prev.disabled=!page;next.disabled=page===pages-1;
      result.append(div('activity-actions',[prev,(page+1)+' / '+pages,next]));
    }
  }
  draw();
  return div('card note-review',[div('ct',['Notes & topic revisions']),nav,search,result]);
}

// ── REVISION TAB ───────────────────────────────────────────────
function renderRevision(){
  const today=todayKey();
  const manualData=lg('g27_rev_manual')||{};
  const manualPlans=new Map(revisionPlans().filter(plan=>plan.records.some(ref=>ref.kind==='manual')).map(plan=>[plan.key,plan]));
  const notifOn=!!(lg('g27_notif_on'));

 let savedNotifs=dailyReminders();
 const unreadable=(localStorage.getItem('g27_notifs')!==null&&!Array.isArray(lg('g27_notifs')))||
   savedNotifs.some(n=>!n||typeof n!=='object'||typeof n.time!=='string');
 if(unreadable)savedNotifs=[];
 function changeReminders(change){
   const arr=dailyReminders();
   if(JSON.stringify(arr)!==JSON.stringify(savedNotifs))return alert('Reminders changed. Reopen Revision before editing.');
   change(arr);
   ls('g27_notifs',arr);
   savedNotifs=arr;
   checkNotifTime();
 }
 function saveNotifField(i,key,val){changeReminders(arr=>{arr[i][key]=val})}
 function minutesField(i,n,key,label){
   const input=el('input','notif-title-inp',[],{type:'number',min:1,max:1440,required:'','aria-label':label});
   input.value=reminderMinutes(n,key);
   input.onchange=()=>{
     if(input.checkValidity())saveNotifField(i,key,input.valueAsNumber);
     else input.value=reminderMinutes(savedNotifs[i],key);
   };
   return el('label','cal-item-meta',[label,input]);
 }
 function buildTimeSelect(i,n){const t12=to12h(n.time||'09:00');const wrap=div('notif-time-12');const hour=document.createElement('select');hour.className='notif-time-sel';for(let h=1;h<=12;h++){const o=document.createElement('option');o.value=String(h);o.textContent=String(h).padStart(2,'0');if(String(h)===t12.hour)o.selected=true;hour.appendChild(o);}const minute=document.createElement('select');minute.className='notif-time-sel';for(let m=0;m<60;m++){const mm=String(m).padStart(2,'0');const o=document.createElement('option');o.value=mm;o.textContent=mm;if(mm===t12.minute)o.selected=true;minute.appendChild(o);}const ampm=document.createElement('select');ampm.className='notif-time-sel';['AM','PM'].forEach(v=>{const o=document.createElement('option');o.value=v;o.textContent=v;if(v===t12.ampm)o.selected=true;ampm.appendChild(o);});function update(){saveNotifField(i,'time',from12h(hour.value,minute.value,ampm.value));}hour.onchange=update;minute.onchange=update;ampm.onchange=update;wrap.appendChild(hour);wrap.appendChild(document.createTextNode(':'));wrap.appendChild(minute);wrap.appendChild(ampm);return wrap;}const notifCard=div('notif-card',[div('ct',['📣 Daily Notifications']),...savedNotifs.map((n,i)=>{const row=div('notif-compact-row');const title=document.createElement('input');title.type='text';title.className='notif-title-inp';title.placeholder='Notification title';title.value=n.title||'';title.oninput=e=>saveNotifField(i,'title',e.target.value);const rm=document.createElement('button');rm.className='notif-rm';rm.textContent='×';rm.title='Delete notification';rm.onclick=()=>{changeReminders(arr=>arr.splice(i,1));render();};row.appendChild(title);row.appendChild(buildTimeSelect(i,n));row.appendChild(rm);row.append(div('activity-actions',[minutesField(i,n,'durationMinutes','Activity (min)'),minutesField(i,n,'snoozeMinutes','Snooze (min)')]));return row;}),(()=>{const b=document.createElement('button');b.className='btn btn-gh';b.style.cssText='font-size:12px;padding:7px 14px;margin-top:10px';b.textContent='+ Add Notification';b.onclick=()=>{changeReminders(arr=>arr.push({id:'n_'+Date.now(),time:'09:00',title:'GATE Study Reminder'}));render();};return b})(),div('notif-footer',[(()=>{const tog=document.createElement('button');tog.className='tog '+(notifOn?'on':'off');const knob=div('tog-knob');tog.appendChild(knob);tog.onclick=()=>{const newState=!notifOn;ls('g27_notif_on',newState);checkNotifTime();ensureAudio();playKrishnaFlute();if(newState&&'Notification'in window&&Notification.permission==='default'){Notification.requestPermission().then(()=>{showScreenToast('Notifications Enabled','Screen popup + flute sound enabled.');render();});}else if(newState){showScreenToast('Notifications Enabled','Screen popup + flute sound enabled.');}render();};return tog})(),(()=>{const l=div('notif-lbl');l.textContent=notifOn?'Screen popup ON':'Tap to enable screen popups';return l})()])]);

  const subjCards=REV_SUBJECTS_LIST.map(subj=>{
    const entries=Object.entries(manualData).filter(([k])=>k.startsWith(subj.id+'::'))
      .map(([key,record])=>({...record,key,topic:manualPlans.get(key)?.topic||key.slice(subj.id.length+2)}));
    const dueCount=entries.filter(entry=>manualPlans.get(entry.key)?.steps.some(step=>step.dueDate===today&&!step.done)).length;
    const isExp=REV_EXP===subj.id;

    const hdr=div('rev-subj-hdr',[
      div('',[
        (()=>{const n=div('rev-subj-name');n.textContent=subj.name;return n})(),
        (()=>{const m=div('rev-subj-meta'+(dueCount>0?' has-due':''));m.textContent=entries.length+' topic(s)'+(dueCount>0?' · '+dueCount+' due today':'');return m})(),
      ]),
      (()=>{const a=document.createElement('span');a.style.cssText='font-size:18px;color:var(--tx3)';a.textContent=isExp?'▲':'▼';return a})(),
    ]);
    hdr.onclick=()=>{REV_EXP=isExp?null:subj.id;render()};

    const card=div('rev-subj');card.appendChild(hdr);

    if(isExp){
      const body=div('rev-subj-body');
      const addRow=div('rev-add-row');
      const inp=document.createElement('input');inp.type='text';inp.className='rev-inp';inp.placeholder='Subtopic studied today (e.g. SQL Joins)';
      const addBtn=document.createElement('button');addBtn.className='rev-add-btn';addBtn.textContent='+ Log';
      function addEntry(){
        const val=inp.value.trim();if(!val)return;
        if(entries.some(entry=>entry.topic.toLowerCase()===val.toLowerCase()))return alert('That topic already exists.');
        const ex=lg('g27_rev_manual')||{};
        let k=subj.id+'::'+val;
        if(ex[k])k=subj.id+'::'+crypto.randomUUID();
        ex[k]={learnedOn:todayKey(),done:{},subtopicTitle:val};
        ls('g27_rev_manual',ex);
        inp.value='';render();
      }
      inp.onkeydown=e=>{if(e.key==='Enter')addEntry();};addBtn.onclick=addEntry;
      addRow.appendChild(inp);addRow.appendChild(addBtn);body.appendChild(addRow);

      if(entries.length===0){const em=div('note-zone-empty');em.textContent='No subtopics logged';body.appendChild(em);}
      else{
        entries.sort((a,b)=>b.learnedOn.localeCompare(a.learnedOn)).forEach(entry=>{
          const plan=manualPlans.get(entry.key);
          const anyDue=plan?.steps.some(step=>step.dueDate===today&&!step.done);
          const row=div('rev-topic-row'+(anyDue?' due-row':''));
          const nm=div('rev-topic-name');nm.textContent=entry.topic;
          const dt=div('rev-topic-date');dt.textContent=fmtDate(entry.learnedOn);
          const pills=div('rev-pills',(plan?.steps||[]).map(step=>{
            const isDue=step.dueDate===today&&!step.done;
            const pill=btn('rev-day-pill '+(step.done?'done-pill':isDue?'due':'pending'),
              'D'+reviewOffset(step.day)+(step.done?' ✓':''),()=>{if(markRevisionStep(plan,step.day,!step.done))render();});
            pill.title='Due: '+fmtDate(step.dueDate);
            pill.setAttribute('aria-pressed',String(step.done));
            return pill;
          }));
          const del=document.createElement('button');del.className='rev-del-btn';del.textContent='×';del.onclick=()=>{if(removeManualRevision(entry.key))render();};
          const edit=btn('note-edit','Edit',()=>{
            const input=el('input','rev-inp',[],{'aria-label':'Subtopic title'});
            input.value=entry.topic;
            const cancel=()=>{row.replaceChildren(nm,dt,pills,edit,del);edit.focus()};
            const save=()=>{
              const title=input.value.trim();
              if(!title){input.focus();return}
              if(title===entry.topic)return cancel();
              if(saveSubtopicTitle(entry.key,manualData[entry.key],title))render();
            };
            input.onkeydown=e=>{
              if(e.isComposing)return;
              if(e.key==='Enter')save();
              if(e.key==='Escape')cancel();
            };
            row.replaceChildren(input,btn('rev-add-btn','Save',save),btn('note-edit','Cancel',cancel));
            input.focus();input.select();
          });
          row.append(nm,dt,pills,edit,del);body.appendChild(row);
        });
      }
      card.appendChild(body);
    }
    return card;
  });

  const reminders=unreadable?div('card',['Could not read saved notifications. Your data is unchanged.']):notifCard;
  return div('',[reviewPanel(false),reminders,...subjCards].filter(Boolean));
}

// ── GAPS ──────────────────────────────────────────────────────
function renderGaps(){
  const gd=lg('g27_gaps')||{};
  const resolved=Object.values(gd).filter(Boolean).length;
  const prog=div('card',[div('ct',['Gaps Resolved — '+resolved+'/'+GAPS.length]),pbr(Math.round(resolved/GAPS.length*100))]);
  const colMap={urgent:'var(--dan)',important:'var(--acc)',plan:'var(--suc)'};
  const levels=[['urgent','🔴 Fix Now'],['important','🟡 Fix This Month'],['plan','🟢 Plan Ahead']];
  const sections=levels.map(([lv,lbl])=>{
    const items=GAPS.filter(g=>g.level===lv);
    const title=div('sec-title');title.textContent=lbl;
    const cards=items.map(g=>{
      const isDone=!!gd[g.id];
      const c=div('gap-card'+(isDone?' resolved':''));c.style.borderLeft='3px solid '+colMap[lv];
      const cb=document.createElement('input');cb.type='checkbox';cb.checked=isDone;cb.className='gap-cb';
      cb.onchange=()=>{const n=lg('g27_gaps')||{};n[g.id]=!isDone;ls('g27_gaps',n);render()};
      const tt=div('gap-title'+(isDone?' gap-resolved-title':''));tt.textContent=g.title;
      const wh=div('gap-what');wh.textContent='Problem: '+g.what;
      const fx=div('gap-fix');fx.textContent='Fix: '+g.fix;
      const dl=div('gap-dl');dl.style.color=colMap[lv];dl.textContent='Deadline: '+g.dl;
      c.appendChild(cb);c.appendChild(tt);c.appendChild(wh);c.appendChild(fx);c.appendChild(dl);return c;
    });
    const w=document.createElement('div');w.appendChild(title);cards.forEach(c=>w.appendChild(c));return w;
  });
  const wrap=div('');wrap.appendChild(prog);sections.forEach(s=>wrap.appendChild(s));return wrap;
}

// ── RESOURCES ─────────────────────────────────────────────────
function renderFooter(){return div('footer-mantra',[motto])}
function svgIco(name){
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg');
  s.setAttribute('width','14');s.setAttribute('height','14');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('fill','none');s.setAttribute('stroke','currentColor');s.setAttribute('stroke-width','2');s.setAttribute('stroke-linecap','round');s.setAttribute('stroke-linejoin','round');
  if(name==='refresh'){const p1=document.createElementNS('http://www.w3.org/2000/svg','polyline');p1.setAttribute('points','1 4 1 10 7 10');const p2=document.createElementNS('http://www.w3.org/2000/svg','path');p2.setAttribute('d','M3.51 15a9 9 0 1 0 .49-4.95');s.appendChild(p1);s.appendChild(p2);}
  else if(name==='moon'){const p=document.createElementNS('http://www.w3.org/2000/svg','path');p.setAttribute('d','M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z');s.appendChild(p);}
  else if(name==='sun'){[['circle',{cx:'12',cy:'12',r:'5'}],['line',{x1:'12',y1:'1',x2:'12',y2:'3'}],['line',{x1:'12',y1:'21',x2:'12',y2:'23'}],['line',{x1:'4.22',y1:'4.22',x2:'5.64',y2:'5.64'}],['line',{x1:'18.36',y1:'18.36',x2:'19.78',y2:'19.78'}],['line',{x1:'1',y1:'12',x2:'3',y2:'12'}],['line',{x1:'21',y1:'12',x2:'23',y2:'12'}],['line',{x1:'4.22',y1:'19.78',x2:'5.64',y2:'18.36'}],['line',{x1:'18.36',y1:'5.64',x2:'19.78',y2:'4.22'}]].forEach(([t,a])=>{const e=document.createElementNS('http://www.w3.org/2000/svg',t);Object.entries(a).forEach(([k,v])=>e.setAttribute(k,v));s.appendChild(e);});}
  return s;
}

// ── IN-PLACE TIMER UPDATE ─────────────────────────────────────
function updateTimerDisplay(){
  const running=timerRunning(),paused=timerPaused();
  const elapsed=tElapsed();
  const td=todayKey();
  const tot=lg('g27_total_'+td)||0;
  const h=Math.floor(tot/3600),m=Math.floor((tot%3600)/60);
  const isPom=POM!=='free';
  const pomTotal=pomLength(POM);
  const pomSecs=isPom?pomRem():0;
  const display=isPom?pomSecs:elapsed;
  const pomPct=isPom?Math.round((1-pomSecs/pomTotal)*100):0;

  const tn=document.getElementById('g27-tmr-num');
  if(tn){tn.textContent=fmtSecs(display);tn.className='timer-num'+(running?' run':paused?' paused':'');}
  const ts=document.getElementById('g27-tmr-sub');
  if(ts)ts.textContent='Saved today: '+h+'h '+m+'m';
  const pb=document.getElementById('g27-pom-bar');
  if(pb)pb.style.width=pomPct+'%';

  const R=44,C=2*Math.PI*R;
  const target=parseFloat(lg('g27_daily_target')||6);
  const targetSecs=target*3600;
  const totSecs=lg('g27_total_'+td)||0;
  const ringPct=Math.min(1,totSecs/targetSecs);
  const done=ringPct>=1;
  const ringOffset=C*(1-ringPct);
  const doneH=Math.floor(totSecs/3600),doneM=Math.floor((totSecs%3600)/60);
  const doneStr=doneH>0?doneH+'h '+String(doneM).padStart(2,'0')+'m':doneM+'m';
  const rf=document.getElementById('g27-ring-fill');
  if(rf){rf.setAttribute('stroke-dashoffset',ringOffset.toFixed(2));rf.className='ring-fill'+(done?' done':'');}
  const rv=document.getElementById('g27-ring-val');
  if(rv){rv.textContent=doneStr;rv.className='target-ring-val'+(done?' done':'');}
  const rp=document.getElementById('g27-ring-pct');
  if(rp)rp.textContent=Math.round(ringPct*100)+'%';

  updateFloatingTimerUI(display);
}

// ── MAIN RENDER ───────────────────────────────────────────────
function render(){
  ensureDailyRollover();
  const root=document.getElementById('root');
  root.className=DARK?'dk':'';
  document.body.classList.toggle('dk',DARK);
  root.innerHTML='';
  const nav=renderNav();
  const badge=gateCloud.badge();
  if(badge)nav.append(badge);
  root.append(el('header','tracker-header',[nav,renderTabs()]));
  const main=div('main');
  if(TAB==='dashboard')main.append(div('warn',[],{id:'db-warning',hidden:''}),renderDashboard());
  else if(TAB==='master')main.appendChild(masterPanel(false)); else if(TAB==='today')main.appendChild(renderToday());
  else if(TAB==='phases')main.appendChild(renderPhases());
  else if(TAB==='revision')main.appendChild(renderRevision());
  else if(TAB==='calendar')main.appendChild(renderCalendar());
  else if(TAB==='notes')main.appendChild(renderNotes());
  else if(TAB==='gaps')main.appendChild(renderGaps());
  else if(TAB==='settings')main.append(div('master',[gateCloud.panel()]),renderSettings());
  else if(TAB==='resources')main.appendChild(renderResources());
  main.appendChild(renderFooter());
  root.appendChild(main);
  if(TAB==='dashboard'||TAB==='settings')gateCloud.showUsage();
  updateFloatingTimerUI();
}

function refreshClocks(){
  tickExam();
  if(timerRunning()||timerPaused())updateTimerDisplay();
}
document.addEventListener('visibilitychange',refreshClocks);
window.addEventListener('pageshow',refreshClocks);
window.addEventListener('focus',refreshClocks);
setInterval(()=>{if(!timerWindow&&timerRunning())updateTimerDisplay();},1000);
setInterval(()=>{if(ensureDailyRollover()&&!isDataEntryActive())render();},30000);
noteStore.ready.then(()=>{
  setupNotifications();
  coreLogicSelfCheck();
  render();
  if(noteStore.loaded)gateCloud.start();
});
window.addEventListener('gate-notes-updated',()=>{if(TAB==='notes'&&!noteDirty())render()});
