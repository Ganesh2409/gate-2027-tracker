const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const context=await browser.newContext();
  await context.route(/^https?:/,route=>route.abort());
  const page=await context.newPage(),errors=[],messages=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('dialog',d=>{messages.push(d.message());return d.accept()});
  await page.goto(pathToFileURL(path.resolve('gate2027.html')).href);
  await page.locator('.tabs').waitFor();
  assert.equal(await page.evaluate(()=>typeof window.richNotes),'undefined');
  await page.evaluate(()=>{TAB='master';masterView='Daily';render()});
  const form=page.locator('.master form.entry');
  await form.locator('[name=subject]').selectOption('cd');
  for(const n of [20,1]){
   await form.locator('[name=lectures]').fill(String(n));
   await form.evaluate(f=>f.requestSubmit());
   if(n===20){
    assert.match(messages.pop(),/exceed/);
    assert.equal(await page.evaluate(()=>lg(masterKey)),null);
   }
  }
  await page.reload();
  await page.locator('.tabs').waitFor();
  assert.equal(await page.evaluate(()=>masterSubjects(readMaster()).find(s=>s.id==='cd').pending),18);
  await page.evaluate(()=>{
   const db=readMaster();
   db.subjects.cd={total:1,opening:0,finished:todayKey()};
   db.Errors=[{topic:'Legacy',extra:42}];
   ls(masterKey,db);
   TAB='master';masterView='Daily';editorIndex=0;render();
  });
  await form.locator('[name=subject]').selectOption('cp');
  await form.evaluate(f=>f.requestSubmit());
  assert.match(messages.pop(),/original subject completion/);
  await form.locator('[name=subject]').selectOption('cd');
  await form.locator('[name=remarks]').fill('Checked');
  await form.evaluate(f=>f.requestSubmit());
  assert.equal(await page.evaluate(()=>lg(masterKey).Daily[0].remarks),'Checked');
  assert.deepEqual(await page.evaluate(()=>lg(masterKey).Errors),[{topic:'Legacy',extra:42}]);
  await page.evaluate(()=>{
   ls('g27_notifs',[null]);
   TAB='revision';render();
  });
  assert.ok(await page.locator('.rev-subj-hdr').count());
  assert.deepEqual(await page.evaluate(()=>lg('g27_notifs')),[null]);
  assert.deepEqual(await page.evaluate(()=>{
   const db=readMaster();
   db.Daily[0].lectures=20;
   const s=masterSubjects(db).find(s=>s.id==='cd');
   return [s.overTotal,s.pending,s.done];
  }),[true,null,20]);
  await page.evaluate(()=>{TAB='settings';render();TAB='notes';render()});
  const result=await page.evaluate(async()=>{
   const before=trackerBackup.snapshot(),after=new Map(before);
   const a={id:'a',title:'A',content:'first',extra:1},b={id:'b',title:'B',content:'second'};
   for(const note of [a,b])after.set('g27_card_v2_legacy_id_'+note.id,JSON.stringify({order:0,note}));
   after.set('g27_note_cards',JSON.stringify([a,{...b,title:'older'}]));
   await noteStore.replace(before,[...after]);
   const src=noteStore.read();
   await noteStore.save(src,src.cards.map(c=>c.id==='a'?{...c,title:'edited'}:c));
   return noteStore.read().cards.map(c=>[c.title,c.extra||0]).sort();
  });
  assert.match(messages.pop(),/separate notes/);
  assert.deepEqual(result,[['B',0],['edited',1],['older',0]]);
  await page.reload();
  await page.locator('.tabs').waitFor();
  assert.equal(await page.evaluate(()=>noteStore.read().cards.length),3);
  await page.evaluate(async()=>{
   const before=trackerBackup.snapshot(),after=new Map(before);
   for(let i=0;i<1000;i++)after.set('g27_card_v2_'+crypto.randomUUID(),JSON.stringify({
    order:i,note:{id:'n'+i,title:'sample '+i,content:i===123?'A line of the note.\n'.repeat(70):'text',category:'good',date:todayKey()}
   }));
   await noteStore.replace(before,[...after]);
   TAB='notes';render();
  });
  const search=page.locator('#g27-note-search');
  await search.waitFor();
  const elapsed=await search.evaluate(el=>{
   const start=performance.now();
   el.value='sample';el.dispatchEvent(new Event('input'));
   return performance.now()-start;
  });
  assert.equal(await page.locator('.note-card').count(),30);
  assert.equal(await page.locator('.note-card-body').count(),0);
  await page.getByText('Show more',{exact:true}).click();
  assert.equal(await page.locator('.note-card').count(),60);
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:680});
   const pinned=await page.evaluate(()=>{
    window.scrollTo(0,document.documentElement.scrollHeight);
    const nav=document.querySelector('.nav').getBoundingClientRect();
    const tabs=document.querySelector('.tabs');
    const row=tabs.getBoundingClientRect();
    return scrollY>0&&Math.abs(nav.top)<1&&Math.abs(row.top-nav.bottom)<1&&
      row.bottom<innerHeight&&(innerWidth>600||tabs.scrollWidth>tabs.clientWidth);
   });
   assert.ok(pinned,'Tabs stay below the sticky header at '+width+' px');
   assert.equal(await page.locator('.note-tile-grid').evaluate(grid=>getComputedStyle(grid).gridTemplateColumns.split(' ').length),1);
  }
  await search.fill('sample 123');
  assert.deepEqual(await page.locator('.note-card-title').allTextContents(),['sample 123']);
  const tile=page.locator('.note-card').filter({hasText:'sample 123'});
  const reader=page.getByRole('dialog');
  for(const width of [1280,390]){
   await page.setViewportSize({width,height:680});
   await tile.click();
   const centered=await reader.evaluate(dialog=>{
    const rect=dialog.getBoundingClientRect();
    const {clientWidth,clientHeight}=document.documentElement;
    return Math.abs(rect.left+rect.width/2-clientWidth/2)<1&&
      Math.abs(rect.top+rect.height/2-clientHeight/2)<1&&
      Math.abs(rect.width-Math.min(520,clientWidth-28))<1;
   });
   assert.ok(centered,'Compact reader centered at '+width+' px');
   assert.ok(await reader.getByRole('region',{name:'Note content'}).evaluate(content=>{
    const pageTop=scrollY;
    content.scrollTop=200;
    return content.scrollTop>0&&pageTop===scrollY;
   }));
   await page.keyboard.press('Escape');
   assert.ok(await tile.evaluate(button=>button===document.activeElement));
  }
  await tile.click();
  await page.getByRole('button',{name:'Delete note',exact:true}).click();
  await page.getByText('No matching notes',{exact:true}).waitFor();
  assert.match(messages.pop(),/Delete this note/);
  assert.deepEqual(errors,[]);
  assert.deepEqual(messages,[]);
  console.log('PASS first Daily entry, lecture limit, quota retry, overlapping notes, lazy editor and 1000 matches in',elapsed,'ms');
 }finally{await browser.close()}
})();
