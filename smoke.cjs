const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const context=await browser.newContext();
  const p=await context.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>{if(d.type()==='alert')errors.push(d.message());d.accept()});
  context.setDefaultTimeout(20000);
  await context.route(/^https?:/,r=>r.abort());
  await p.goto(require('url').pathToFileURL(path.resolve('gate2027.html')).href);
  const tab=async name=>{
    await p.locator('.tabs button').filter({hasText:name}).click();
    if(name==='Notes')await p.locator('#g27-note-search').waitFor();
  };
  const click=name=>p.getByRole('button',{name,exact:true}).first().click();
  const save=async name=>Promise.all([p.waitForEvent('load'),click(name)]);
  await p.evaluate(()=>{ls('g27_topics',{'cd::Parsing':true});ls('g27_revs',{'cd::Parsing':{scheduledOn:shiftDay(todayKey(),-2),done:{7:true}}})});
  await tab('Phases');
  assert.equal(await p.locator('.phaseEditor').count(),6);
  const phase=p.locator('.phaseEditor').first();
  await phase.locator('summary').click();
  await phase.locator('input').first().fill('Practice phase');
  await phase.locator('input').nth(1).fill('2020-03-01');
  await phase.locator('input').nth(2).fill('2020-03-02');
  await save('Save phase');
  assert.match(await p.locator('.ph-hdr').first().innerText(),/Practice phase.*overdue/s);
  await tab('Settings');
  await p.getByLabel('Roadmap start').fill('2027-01-01');
  await p.getByLabel('Finish by').fill('2027-01-31');
  await p.getByLabel('Topic review 1').fill('2');
  await p.getByLabel('Focus (min)').fill('30');
  await p.getByLabel('CS1',{exact:true}).fill('2027-04-11T10:15');
  await save('Save settings');
  assert.deepEqual(await p.evaluate(()=>[planDays.length,buildAllocation({subjects:{},Daily:[]}).length,lg('g27_revs')['cd::Parsing'].done[7],calRevisionItemsForDate(todayKey()).length]),[26,131,true,1]);
  await tab('Dashboard');
  assert.match(await p.locator('.examCaption').innerText(),/11 APR/i);
  await tab('Resources');
  await p.getByLabel('Title',{exact:true}).fill('Parsing');
  await p.getByLabel('Link',{exact:true}).fill('https://example.org/q');
  assert.deepEqual(await p.locator('.library form').locator('input,select,button,textarea').evaluateAll(nodes=>nodes.map(n=>n.type)),['text','url','submit']);
  await click('Add Resource');await p.reload();
  const parsing=p.locator('.libraryRow').filter({hasText:'Parsing'});
  await parsing.getByText('Retry',{exact:true}).click();
  await click('Reviewed');
  assert.equal(await parsing.count(),1);
  const resources=await p.evaluate(()=>lg('g27_resources_v1'));
  assert.ok(resources.some(r=>r.url==='https://thegategrind.online/browse'));
  const legacy={name:'My ExamGOAL',url:'https://room.examgoal.com',kind:'Retry',topic:'Parsing',subject:'cd',desc:'Keep me',custom:42};
  await p.evaluate(r=>ls('g27_resources_v1',[r]),legacy);
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>lg('g27_resources_v1')),[legacy]);
  assert.equal(await p.locator('.libraryRow a[href^="https://room.examgoal.com"]').count(),1);
  assert.equal(await p.locator('.libraryRow a[href="https://thegategrind.online/"]').count(),1);
  const legacyRow=p.locator('.libraryRow').filter({hasText:'My ExamGOAL'});
  await legacyRow.getByText('Edit',{exact:true}).click();
  await p.getByLabel('Title',{exact:true}).fill('My ExamGOAL updated');
  await click('Save changes');
  await p.reload();
  assert.deepEqual(await p.evaluate(()=>lg('g27_resources_v1')),[{...legacy,name:'My ExamGOAL updated'}]);
  await p.locator('.libraryRow').filter({hasText:'The GATE Grind home'}).getByText('Remove').click();
  await p.reload();
  assert.equal(await p.locator('.libraryRow').count(),1);
  await legacyRow.getByText('Remove').click();
  await p.reload();
  assert.equal(await p.locator('.libraryRow').count(),0);
  await tab('Notes');
  const records=()=>p.evaluate(()=>[JSON.stringify(noteStore.read().cards),localStorage.g27_mistakes]);
  await p.evaluate(()=>{
   const date=todayKey();
   ls('g27_note_cards',[
    {id:'1',date,title:'Parsing',content:'Grammar',category:'important'},
    {id:'2',date,title:'Networks',content:'Routing',category:'good'},
    {id:'3',date,title:'Trees',content:'Traversal',category:'unsorted'}
   ]);
   ls('g27_mistakes',[
    {id:'m',date,subject:'CD',mistake:'Wrong production',reason:'Missed epsilon',fix:'Check FIRST',extra:42},
    {id:'n',date,mistake:'Sign error'}
   ]);
  });
  const saved=await records();
  await p.reload();
  const search=p.locator('#g27-note-search');
  await search.waitFor();
  assert.equal(await p.locator('.main > :first-child > .search-row:first-child #g27-note-search').count(),1);
  assert.ok((await search.boundingBox()).y<(await p.locator('.note-title-inp').boundingBox()).y);
  for(const [title,body] of [['Parsing','Grammar'],['Networks','Routing'],['Trees','Traversal']]){
   for(const text of [title.toUpperCase(),body.toLowerCase(),'  '+body+'  ']){
    await search.fill(text);
    assert.deepEqual(await p.locator('.note-card-title').allTextContents(),[title]);
   }
  }
  await search.fill('no matching note');
  assert.equal(await p.locator('.note-card').count(),0);
  assert.equal(await p.locator('.search-count').textContent(),'0/3 notes');
  await p.locator('.search-clr').click();
  assert.equal(await search.inputValue(),'');
  assert.equal(await p.locator('.note-card[draggable=true]').count(),3);
  assert.deepEqual(await records(),saved);
  const mistakes=p.locator('.mistake-card');
  assert.match(await mistakes.first().textContent(),/CD.*Wrong production.*Cause.*Missed epsilon.*Correction.*Check FIRST/);
  assert.match(await mistakes.last().textContent(),/General.*Sign error/);
  const log=p.locator('.mistake-form');
  for(const [label,value] of [['Subject','OS'],['Mistake (required)','Wrong page'],['Cause','Used FIFO'],['Correction','Use LRU']]){
   await log.getByLabel(label,{exact:true}).fill(value);
  }
  await log.locator('button').click();
  await log.getByLabel('Mistake (required)').fill('Arithmetic slip');
  await log.locator('button').click();
  await p.reload();
  const [notes,logs]=await records();
  assert.equal(notes,saved[0]);
  const entries=JSON.parse(logs);
  assert.deepEqual(entries.slice(2),JSON.parse(saved[1]));
  assert.equal(entries[0].mistake,'Arithmetic slip');
  assert.deepEqual(['subject','mistake','reason','fix'].map(k=>entries[1][k]),['OS','Wrong page','Used FIFO','Use LRU']);
  assert.equal(await mistakes.count(),4);
  const field=name=>p.locator('.note-fields').getByLabel(name,{exact:true});
  await p.locator('.note-title-inp').fill('Addresses');
  await field('Subject').selectOption('cp');
  await field('Importance').selectOption('important');
  await field('Topics (comma-separated)').fill('Pointers, Recursion, pointers');
  await click('Save Note');
  await p.reload();
  await field('Filter subject').selectOption('cp');
  await field('Filter importance').selectOption('important');
  await field('Filter topic').selectOption('pointers');
  assert.equal(await p.locator('.note-card').count(),1);
  await p.getByRole('button',{name:'Addresses',exact:true}).click();
  await p.getByRole('dialog').getByRole('button',{name:'Edit',exact:true}).click();
  await field('Subject').selectOption('algo');
  await click('Save changes');
  await p.waitForFunction(()=>noteStore.read().cards[0]?.subject==='algo');
  const tagged=JSON.parse((await records())[0]);
  assert.equal(tagged[0].subject,'algo');
  assert.deepEqual(tagged[0].topicTags,['Pointers','Recursion']);
  assert.deepEqual(tagged.slice(1),JSON.parse(saved[0]));
  await search.fill('RECURSION');
  assert.equal(await p.locator('.note-card-title').innerText(),'Addresses');
  await p.locator('.note-card').dragTo(p.locator('.note-targets .note-zone').nth(1));
  await p.waitForFunction(()=>noteStore.read().cards[0]?.category==='good');
  assert.equal(JSON.parse((await records())[0])[0].category,'good');
  await tab('Today');
  await click('5 min break');await p.locator('.btns button').first().click();
  await p.evaluate(()=>ls('g27_pst',Date.now()-60000));
  await p.locator('.btns button').filter({hasText:'Save'}).click();
  await p.waitForFunction(()=>!timerRunning()&&!timerPaused());
  assert.equal(await p.evaluate(()=>lg('g27_total_'+todayKey())),null);
  await click('30 min focus');await p.locator('.btns button').first().click();
  await p.evaluate(()=>ls('g27_pst',Date.now()-60000));
  await p.locator('.btns button').filter({hasText:'Pause'}).click();
  await p.reload();await p.locator('.btns button').filter({hasText:'Save'}).click();
  await p.waitForFunction(()=>!timerRunning()&&!timerPaused());
  assert.ok(await p.evaluate(()=>lg('g27_total_'+todayKey())>=60));
  await p.evaluate(r=>{
   ls('g27_resources_v1',[r]);
   ls('g27_master_v1',{subjects:{},Daily:[{date:todayKey(),subject:'cd',attempt:4,correct:3,legacy:{keep:true}}]});
  },legacy);
  await p.reload();
  await tab('Master tracker');await click('Reports');
  assert.match(await p.locator('.main').innerText(),/Unlogged scheduled days/);
  assert.equal(await p.locator('.main td').filter({hasText:/^75%$/}).count(),2);
  await click('Daily');
  await p.locator('.master table').getByRole('button',{name:'Edit',exact:true}).click();
  await p.getByLabel('Remarks',{exact:true}).fill('Updated synthetic entry');
  await click('Save changes');
  assert.deepEqual(await p.evaluate(()=>lg('g27_master_v1').Daily[0].legacy),{keep:true});
  assert.equal(await p.evaluate(()=>lg('g27_master_v1').Daily[0].remarks),'Updated synthetic entry');
  assert.equal(await p.evaluate(()=>Object.hasOwn(lg('g27_master_v1'),'Errors')),false);
  await tab('Settings');
  const panel=p.locator('#tracker-backup');
  assert.equal(await panel.count(),0);
  await p.evaluate(()=>document.body.append(trackerBackup.panel()));
  const status=panel.locator('[role=status]');
  const other=await context.newPage();
  await other.goto(p.url());
  // Hold the real checksum while a second tab changes a record.
  await p.evaluate(()=>{
   const digest=crypto.subtle.digest.bind(crypto.subtle);
   crypto.subtle.digest=async(...args)=>{
    await new Promise(resolve=>window.releaseDigest=resolve);
    delete crypto.subtle.digest;
    return digest(...args);
   };
  });
  let downloads=0;
  p.on('download',()=>downloads++);
  await click('Download backup');
  await p.waitForFunction(()=>!!window.releaseDigest);
  await other.evaluate(()=>ls('g27_concurrent','updated'));
  await p.waitForFunction(()=>lg('g27_concurrent')==='updated');
  await p.evaluate(()=>window.releaseDigest());
  await status.filter({hasText:/Storage changed/}).waitFor();
  assert.equal(downloads,0);
  await other.close();
  const read=()=>p.evaluate(()=>Object.fromEntries(trackerBackup.snapshot()));
  const before=await read();
  const [exported]=await Promise.all([p.waitForEvent('download'),click('Download backup')]);
  const backup=require('node:fs').readFileSync(await exported.path());
  assert.deepEqual(Object.fromEntries(JSON.parse(backup).entries),before);
  await p.evaluate(()=>{ls('g27_note_cards',[]);ls('g27_mistakes',[]);ls('g27_resources_v1',[]);ls('g27_acc',123)});
  await panel.locator('input').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:backup});
  await panel.getByText('Save current backup').waitFor();
  await Promise.all([p.waitForEvent('download'),click('Save current backup')]);
  await save('Restore snapshot');
  await p.locator('#tracker-backup').waitFor();
  assert.deepEqual(await read(),before);
  await save('Open tracker');
  await tab('Notes');
  assert.equal(await mistakes.count(),4);
  assert.equal(await p.locator('.note-card').count(),4);
  assert.equal(await p.locator('.note-group').filter({hasText:'Algorithms'}).getByText('Addresses').count(),1);
  await tab('Resources');
  assert.equal(await legacyRow.count(),1);
  console.log('Passed Reports, concurrent tab export rejection and integrated restore after reload');
  for(const name of await p.locator('.tabs button').allTextContents())await tab(name);
  assert.deepEqual(errors,[]);
  console.log('Passed phase, settings, review, resource, notes, timer and navigation checks');
 }finally{await browser.close()}
})();
