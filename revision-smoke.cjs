const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const {chromium}=require('playwright-core');

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const context=await browser.newContext({timezoneId:'Asia/Kolkata'});
  await context.route(/^https?:/,route=>route.abort());
  const page=await context.newPage();
  await page.clock.setFixedTime(new Date('2027-01-02T09:00:00+05:30'));
  const errors=[],dialogs=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>{dialogs.push(dialog.message());return dialog.accept()});
  await page.goto(pathToFileURL(path.resolve('gate2027.html')).href);
  await page.locator('.tabs').waitFor();
  const tab=name=>page.locator('.tabs').getByRole('button',{name:new RegExp(name+'$')}).click();
  await page.evaluate(()=>{
   ls('g27_preferences',{...prefs,intervals:[8,12,21]});
   ls('g27_note_cards',[
    {id:'old',title:'Rich note',date:'2026-12-25',subject:'cd',topicTags:['Parsing'],extra:{keep:true},
     content:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Searchable grammar',marks:[{type:'bold'}]}]}]}},
    {id:'later',title:'Later note',date:'2027-01-02'},
    {id:'undated',title:'Undated note'}
   ]);
   localStorage.setItem('g27_mistakes','[ { "mistake": "legacy", "future": true } ]');
   ls('g27_cal_fixture',5);
   ls('g27_calendar_logs',{'2026-12-31':[{subject:'cd',topic:'Calendar fixture',minutes:25}]});
   ls('g27_note_2026-12-31','Dated daily note');
   ls('g27_revs',{'cd::Matching topic':{scheduledOn:'2026-12-25',done:{}}});
   ls('g27_rev_manual',{
    'cd::Matching topic':{learnedOn:'2026-12-25',done:{}},
    'os::From Revision tab':{learnedOn:'2026-12-25',done:{}},
    'cd::Legacy topic':{learnedOn:'2026-12-21',done:{3:true,7:true},results:{7:{completedOn:'2027-01-01'}}}
   });
   ls('g27_tab','notes');
  });
  await page.reload();
  const review=page.locator('.note-review');
  const row=title=>review.getByRole('row').filter({hasText:title});
  await review.waitFor();
  assert.equal(await page.locator('.note-group:not(.note-review *)[open]').count(),0);
  assert.equal(await page.locator('.mistake-form,.mistake-card').count(),0);
  const stored=await page.evaluate(()=>[localStorage.g27_note_cards,localStorage.g27_mistakes]);
  assert.equal(await page.evaluate(()=>localStorage.g27_revision_history_v1),undefined);
  assert.deepEqual(await row('Rich note').locator('time').evaluateAll(nodes=>nodes.map(node=>node.dateTime)),
   ['2027-01-02','2027-01-06','2027-01-15']);
  assert.equal(await row('Matching topic').count(),1);
  assert.match(await review.locator('tbody tr').filter({hasText:'Legacy topic'}).textContent(),/Completed · date unknown/);
  assert.equal(await row('Undated note').count(),0);
  const later=review.locator('details').filter({hasText:'Later note'});
  assert.equal(await later.evaluate(node=>node.open),false);
  await later.locator('summary').click();
  assert.equal(await row('Later note').isVisible(),true);
  await page.locator('#g27-note-search').fill('searchable grammar');
  assert.equal(await page.locator('.note-card').count(),1);
  await row('Rich note').getByRole('button',{name:'Rich note',exact:true}).click();
  assert.equal(await page.getByRole('dialog').locator('strong').textContent(),'Searchable grammar');
  await page.keyboard.press('Escape');
  // A failed write leaves the planned item due, with no completion or partial topic update.
  await page.evaluate(()=>{
   const set=Storage.prototype.setItem;
   Storage.prototype.setItem=function(k,v){
    if(k===revisionHistoryKey){Storage.prototype.setItem=set;throw Error('quota')}
    return set.call(this,k,v);
   };
  });
  await row('Matching topic').getByRole('button',{name:'Complete',exact:true}).click();
  assert.match(dialogs.pop(),/could not be saved/);
  assert.equal(await page.evaluate(()=>lg('g27_revs')['cd::Matching topic'].done[3]),undefined);
  await row('Matching topic').getByRole('button',{name:'Complete',exact:true}).click();
  await row('Rich note').getByRole('button',{name:'Complete',exact:true}).click();
  assert.match(await row('Rich note').textContent(),/Completed 2 Jan 2027/);
  await page.reload();
  await review.waitFor();
  assert.match(await row('Rich note').textContent(),/Completed 2 Jan 2027/);
  assert.deepEqual(await page.evaluate(()=>[localStorage.g27_note_cards,localStorage.g27_mistakes]),stored);
  await tab('Revision');
  const queue=page.locator('.reviewPanel');
  assert.equal(await queue.evaluate(el=>el.open),false);
  await queue.locator('summary').click();
  assert.ok(await queue.evaluate(el=>el.open));
  await queue.locator('summary').click();
  await page.locator('.rev-subj-hdr').filter({hasText:'Operating Systems'}).click();
  await page.locator('.rev-topic-row').filter({hasText:'From Revision tab'}).getByRole('button',{name:'D8',exact:true}).click();
  assert.match(await page.locator('.rev-topic-row').filter({hasText:'From Revision tab'}).textContent(),/D8 ✓/);
  await page.locator('.rev-topic-row').filter({hasText:'From Revision tab'}).getByText('Edit',{exact:true}).click();
  await page.getByLabel('Subtopic title').fill('Updated OS title');
  await page.getByLabel('Subtopic title').press('Enter');
  assert.match(await page.locator('.rev-topic-row').filter({hasText:'Updated OS title'}).textContent(),/D8 ✓/);
  await page.reload();
  await tab('Calendar');
  assert.match(await page.locator('.cal-item.completed-revision').last().textContent(),/Updated OS title/);
  assert.equal(await page.locator('.cal-item.completed-revision').count(),3);
  assert.equal(await page.getByText('Revision reminders', {exact:false}).count(),1);
  const day=date=>page.locator('.cal-day[data-date="'+date+'"]');
  await day('2027-01-01').locator('.cal-day-select').click();
  assert.equal(await page.locator('.cal-item.completed-revision').count(),1);
  assert.match(await page.locator('.cal-item.completed-revision').textContent(),/Legacy topic/);
  await day('2026-12-31').locator('.cal-day-select').click();
  assert.equal(await page.locator('.cal-item.completed-revision').count(),0);
  assert.equal(await page.getByText(/Calendar fixture/).count(),1);
  assert.equal(await page.getByText('Dated daily note',{exact:true}).count(),1);
  await day('2027-01-06').locator('.cal-day-select').click();
  assert.ok(await page.getByText('Revision reminders · 3',{exact:true}).count());
  const archive=await page.evaluate(async()=>JSON.parse(await trackerBackup.encode(trackerBackup.snapshot())));
  assert.equal(new Map(archive.entries).get('g27_mistakes'),stored[1]);
  assert.equal(Object.keys(JSON.parse(new Map(archive.entries).get('g27_revision_history_v1'))).length,3);
  await page.evaluate(()=>{
    const data=lg('g27_rev_manual');
    for(const title of ['Past reminder A','Past reminder B','Past reminder C','Past reminder D'])
      data['cd::'+title]={learnedOn:'2026-12-25',done:{}};
    ls('g27_rev_manual',data);
    render();
  });
  const priorDay=day('2027-01-02');
  await priorDay.locator('.cal-day-more').click();
  const reminders=page.locator('#calendar-revision-reminders');
  assert.ok(await reminders.evaluate(el=>el===document.activeElement));
  const reminder=name=>page.locator('.cal-item').filter({has:page.getByText('Compiler Design · '+name,{exact:true})})
    .filter({hasText:/Scheduled for|Carried from/});
  assert.equal(await reminder('Past reminder D').count(),1);
  await page.clock.setFixedTime(new Date('2027-01-03T09:00:00+05:30'));
  await page.reload();
  await priorDay.locator('.cal-day-more').click();
  assert.match(await reminder('Past reminder D').textContent(),/Scheduled for 2 Jan 2027/);
  await day('2027-01-03').locator('.cal-day-more').click();
  assert.match(await reminder('Past reminder D').textContent(),/Carried from 2 Jan 2027/);
  await reminder('Past reminder D').getByRole('button',{name:'Complete',exact:true}).click();
  await page.clock.setFixedTime(new Date('2027-01-04T09:00:00+05:30'));
  await page.reload();
  await day('2027-01-03').locator('.cal-day-more').click();
  assert.match(await reminder('Past reminder D').textContent(),/Completed 3 Jan 2027/);
  assert.equal(await page.locator('.cal-item.completed-revision').count(),1);
  await day('2027-01-04').locator('.cal-day-select').click();
  assert.equal(await reminder('Past reminder D').count(),0);
  assert.equal(await reminder('Past reminder A').count(),1);
  await tab('Notes');
  const table=review.locator('.note-review-table').first();
  assert.ok(await table.evaluate(el=>{
   el.scrollTop=120;
   return el.scrollTop>0&&el.clientHeight<=320&&getComputedStyle(el.querySelector('thead th')).position==='sticky';
  }));
  console.log('PASS Calendar reminders survive rollover and reload, More opens the full list, and late completion retains both dates');
  assert.deepEqual(errors,[]);
  console.log('PASS collapsed Notes, rich titles, configured dates, past and future history, quota rollback, deduplication and lossless export');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
