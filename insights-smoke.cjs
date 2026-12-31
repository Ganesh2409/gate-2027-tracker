const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const url=require('node:url').pathToFileURL(require('node:path').resolve('gate2027.html')).href;
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const p=await browser.newPage();
  p.setDefaultTimeout(10000);
  await p.route(/^https?:/,r=>r.abort());
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.accept());
  await p.goto(url);
  await p.locator('.tabs').waitFor();
  await p.evaluate(()=>{
    const today=todayKey(),ago=n=>studyDatePlus(today,-n);
    ls('g27_total_'+ago(6),5400);ls('g27_total_'+ago(7),7200);
    ls(masterKey,{subjects:{},Daily:[
      {subject:'cp',date:today,attempt:10,correct:4},
      {subject:'cd',date:today,attempt:6},
      {subject:'cd',date:ago(7),attempt:20,correct:20}],
      Mocks:[{date:today,title:'Mock 1',weak:'Trees',breakdown:'OS: 2/8, Networks: 8/9'}]});
    ls('g27_rev_manual',{
      'cp::Ordinary':{learnedOn:ago(9),done:{3:true}},
      'cp::Difficult':{learnedOn:ago(8),done:{3:true},results:{3:{completedOn:ago(1),confidence:1}}}
    });
    ls('g27_resources_v1',[{name:'Unsafe fixture',url:'javascript:alert(1)'}]);
    render();
  });
  const week=await p.locator('.weekly-overview').textContent();
  for(const value of ['1h 30m','16Daily PYQs','40%','1Revisions','Trees','OS · 2/8','10 scored'])assert.ok(week.includes(value),week);
  assert.ok(!week.includes('Networks'));
  assert.equal(await p.evaluate(()=>getRevisionActions()[0].plan.topic),'Difficult');
  const find=async text=>{
    await p.keyboard.press('Control+k');
    await p.locator('.quick-dialog input').fill(text);
  };
  const result=p.locator('.find-row').first();
  await find('Unsafe fixture');
  assert.ok(await result.isDisabled());
  await p.keyboard.press('Escape');
  await find('Difficult');await result.click();
  assert.match(await p.locator('.find-results').textContent(),/D7/);
  await p.keyboard.press('Escape');
  await p.locator('.tabs').getByText('Notes',{exact:true}).click();
  const title=p.locator('.note-title-inp'),body=p.locator('.ProseMirror');
  await title.fill('Draft example');
  await body.fill('unique sentence');await p.keyboard.press('Control+a');await p.keyboard.press('Control+b');
  await p.locator('#draft-status').filter({hasText:'saved in this tab'}).waitFor();
  assert.equal(await p.evaluate(()=>noteStore.read().cards.length),0);
  await p.reload();await body.waitFor();
  assert.equal(await title.inputValue(),'Draft example');
  assert.equal(await body.locator('strong').textContent(),'unique sentence');
  await p.locator('.note-save-btn').click();
  await p.waitForFunction(()=>!noteSaving&&noteStore.read().cards.length===1);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem(draftKey)),null);
  await find('UNIQUE sentence');await result.click();
  await p.locator('.note-reader').getByText('Edit',{exact:true}).click();
  await title.fill('Revised');await p.reload();
  await p.getByText('Save changes',{exact:true}).click();
  await p.waitForFunction(()=>!noteSaving&&noteStore.read().cards[0].title==='Revised');
  assert.equal(await p.evaluate(()=>noteStore.read().cards.length),1);
  await find('Revised');await result.click();
  await p.locator('.note-reader').getByText('Edit',{exact:true}).click();
  await title.fill('Unpublished');
  await p.evaluate(async()=>{
    const source=noteStore.read();
    await noteStore.save(source,[{...source.cards[0],title:'Other device'}]);
  });
  await p.reload();
  await p.getByText('Save as new note',{exact:true}).waitFor();
  assert.equal(await p.evaluate(()=>noteStore.read().cards[0].title),'Other device');
  await p.getByText('Discard draft',{exact:true}).click();
  assert.equal(await p.evaluate(()=>sessionStorage.getItem(draftKey)),null);
  assert.deepEqual(errors,[]);
  console.log('PASS weekly boundaries, weak signals, priority, search, rich draft recovery, update and stale draft isolation');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
