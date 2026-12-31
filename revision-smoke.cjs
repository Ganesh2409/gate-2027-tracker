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
   ['2027-01-02']);
  const view=name=>review.getByRole('button',{name,exact:true}).click();
  assert.equal(await row('Matching topic').count(),1);
  assert.equal(await row('Undated note').count(),0);
  await view('Completed');
  assert.equal(await row('Legacy topic').count(),2);
  assert.match(await review.textContent(),/Date unknown/);
  await view('Upcoming D8');
  assert.equal(await row('Later note').isVisible(),true);
  await view('Today');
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
  assert.equal(await row('Rich note').count(),0);
  for(const [stage,date] of [[12,'2027-01-06'],[21,'2027-01-15']]){
    await view('Upcoming D'+stage);
    assert.equal(await row('Rich note').locator('time').getAttribute('datetime'),date);
    assert.equal(await row('Matching topic').count(),1);
  }
  await view('Completed');
  assert.match(await row('Rich note').textContent(),/2 Jan 2027/);
  await page.reload();
  await review.waitFor();
  assert.equal(await row('Rich note').count(),0);
  for(const [stage,date] of [[12,'2027-01-06'],[21,'2027-01-15']]){
    await view('Upcoming D'+stage);
    assert.equal(await row('Rich note').locator('time').getAttribute('datetime'),date);
    assert.equal(await row('Matching topic').count(),1);
  }
  await view('Completed');
  assert.match(await row('Rich note').textContent(),/2 Jan 2027/);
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
  assert.equal(await page.locator('.cal-item.completed-revision').count(),0);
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
    for(const title of ['Past reminder A','Past reminder B','Past reminder C','Past reminder D',...Array.from({length:12},(_,i)=>'Extra '+i)])
      data['cd::'+title]={learnedOn:'2026-12-25',done:{}};
    ls('g27_rev_manual',data);
    render();
  });
  const priorDay=day('2027-01-02');
  await priorDay.locator('.cal-day-more').click();
  const reminders=page.locator('#calendar-revision-reminders');
  assert.ok(await reminders.evaluate(el=>el===document.activeElement));
  const reminder=name=>page.locator('.cal-item').filter({has:page.getByText('Compiler Design · '+name,{exact:true})})
    .filter({hasText:/D8/});
  assert.equal(await reminder('Past reminder D').count(),1);
  await page.clock.setFixedTime(new Date('2027-01-03T09:00:00+05:30'));
  await page.reload();
  await priorDay.locator('.cal-day-more').click();
  assert.equal(await reminder('Past reminder D').count(),0);
  assert.equal(await page.locator('.cal-item.completed-revision').count(),3);
  await day('2027-01-03').locator('.cal-day-more').click();
  assert.doesNotMatch(await reminder('Past reminder D').textContent(),/Carried|Recall/);
  await reminder('Past reminder D').getByRole('button',{name:'Complete',exact:true}).click();
  await page.clock.setFixedTime(new Date('2027-01-04T09:00:00+05:30'));
  await page.reload();
  await day('2027-01-03').locator('.cal-day-more').click();
  assert.match(await reminder('Past reminder D').textContent(),/3 Jan 2027/);
  assert.equal(await page.locator('.cal-item.completed-revision').count(),1);
  await day('2027-01-04').locator('.cal-day-select').click();
  assert.equal(await reminder('Past reminder D').count(),0);
  assert.equal(await reminder('Past reminder A').count(),1);
  await tab('Notes');
  await view('Today');
  await view('Next');
  await review.getByRole('searchbox').fill('past REMINDER');
  assert.equal(await review.locator('tbody tr').count(),3);
  await review.getByRole('searchbox').fill('');

  const table=review.locator('.note-review-table').first();
  assert.ok(await table.evaluate(el=>{
   el.scrollTop=120;
   return el.scrollTop>0&&el.clientHeight<=320&&getComputedStyle(el.querySelector('thead th')).position==='sticky';
  }));
  console.log('PASS Calendar reminders survive rollover and reload, More opens the full list, and late completion retains both dates');
  await tab('Dashboard');
  assert.equal(await page.locator('.reviewPanel').count(),0);
  await page.evaluate(()=>{
    ls('g27_notifs',[{id:'test',title:'Practice arrays',time:'09:01',extra:true}]);
    ls('g27_notif_on',true);
  });
  await tab('Revision');
  for(const [label,v] of [['Activity (min)','2'],['Snooze (min)','5']]){
    const input=page.getByLabel(label,{exact:true});
    await input.fill(v);await input.press('Tab');
  }
  const popup=page.locator('.activity-prompts');
  const at=async time=>{
    await page.clock.setFixedTime(new Date('2027-01-'+time+':00+05:30'));
    await page.evaluate(()=>checkNotifTime());
  };
  assert.equal(await popup.count(),0);
  await at('04T09:01');
  if(process.env.PREVIEW)await popup.screenshot({path:process.env.PREVIEW+'/activity.png'});
  const action=name=>popup.getByRole('button',{name}).click();
  await action('Start');
  await page.reload();
  await popup.waitFor();
  assert.match(await popup.textContent(),/2:00/);
  await action('Stop timer');
  await action('Start');
  await at('04T09:03');
  assert.match(await popup.textContent(),/Time’s up/);
  for(const minute of ['08','13','18']){
    await action('Remind me later');
    await page.reload();
    await page.locator('.tabs').waitFor();
    assert.equal(await popup.count(),0);
    await at('04T09:'+minute);
  }
  assert.doesNotMatch(await popup.textContent(),/Remind me later/);
  await action('Done today');
  await at('04T23:59');
  assert.equal(await popup.count(),0);
  const saved=await page.evaluate(async()=>JSON.parse(await trackerBackup.encode(trackerBackup.snapshot())).entries);
  assert.equal(JSON.parse(new Map(saved).get('g27_activity_test')).done,true);
  assert.deepEqual(JSON.parse(new Map(saved).get('g27_notifs')),[{id:'test',title:'Practice arrays',time:'09:01',extra:true,durationMinutes:2,snoozeMinutes:5}]);
  await at('05T00:01');
  assert.equal(await popup.count(),0);
  await at('05T09:01');
  assert.match(await popup.textContent(),/Remind me later/);
  await page.locator('.notif-footer .tog').click();
  assert.equal(await popup.count(),0);
  await at('05T23:59');
  await page.locator('.notif-footer .tog').click();
  await action('Start');
  await at('06T00:00');
  assert.match(await popup.textContent(),/1:00/);
  await at('06T00:01');
  assert.equal(await popup.count(),0);
  await page.evaluate(()=>{
    ls('g27_preferences',{...prefs,intervals:[3,7,14]});
    ls('g27_tab','notes');
    ls('g27_rev_manual',Object.fromEntries(['Arrays','Binary search','Counting rectangles','Recursion'].map(title=>['cp::'+title,{learnedOn:'2027-01-03',done:{}}])));
  });
  await page.reload();
  await review.waitFor();
  assert.match(await review.textContent(),/Upcoming D3Upcoming D7Upcoming D14/);
  assert.equal(await row('Arrays').count(),1);
  if(process.env.PREVIEW)await review.screenshot({path:process.env.PREVIEW+'/revisions.png'});
  console.log('PASS activity duration, timer, stop, expiry, three snoozes, reload, backup, done, rollover and popup toggle');
  assert.deepEqual(errors,[]);
  console.log('PASS collapsed Notes, rich titles, configured dates, past and future history, quota rollback, deduplication and lossless export');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
