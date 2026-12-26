// Exercise real downloads and the same file origin, without a persistent browser profile.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const url=require('node:url').pathToFileURL(require('node:path').resolve('gate2027.html')).href;

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const context=await browser.newContext();
  await context.route(/^https?:/,r=>r.abort());
  const p=await context.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.type()==='confirm'?d.accept():d.dismiss());
  const button=name=>p.getByRole('button',{name,exact:true});
  const read=()=>p.evaluate(()=>({...localStorage}));
  const download=async name=>{
   const [d]=await Promise.all([p.waitForEvent('download'),button(name).click()]);
   return fs.readFileSync(await d.path());
  };
  const checkFile=(buffer,expected)=>{
   const entries=JSON.parse(buffer).entries;
   assert.equal(entries.length,Object.keys(expected).length-1);
   const {other,...tracker}=expected;
   assert.deepEqual(Object.fromEntries(entries),tracker);
  };
  const restore=async buffer=>{
   await p.locator('#tracker-backup input').setInputFiles({name:'test.json',mimeType:'application/json',buffer});
   const safety=await download('Save current backup');
   await Promise.all([p.waitForEvent('load'),button('Restore snapshot').click()]);
   assert.equal(await p.evaluate(()=>typeof render),'undefined');
   return safety;
  };
  const marker='<img src=x onerror="window.executed=1">';
  const blocked=['/browse','example.com','//example.org/path','file:///demo','mailto:demo@example.invalid',
   'data:text/html,'+marker,'java\nscript:window.executed=2','javascript:void(0)','https://example@example.invalid/','',marker];
  const allowed=['https://room.examgoal.com/','https://例え.test/पाठ?x=%2F#z',' https://example.org/a b ','http://[::1]:8080/x'];
  const library={
   other:'unrelated',
   g27_tab:'"resources"',g27_float_timer_opacity:'  0  ',
   g27_resources_v1:JSON.stringify([...blocked,...allowed].map(url=>({name:marker,url,desc:marker,
    topic:'old',kind:'Retry',extension:[null,false,42]})),null,2),
   g27_resource_links_v1:JSON.stringify([{url:'javascript:window.executed=3'},{url:allowed[0]}]),
   g27_preferences:JSON.stringify({history:marker,custom:{v:null}}),
   g27_note_cards:JSON.stringify([{title:marker,content:marker,category:'important',future:{v:2}}]),
   g27_mistakes:JSON.stringify([{mistake:marker,fix:42}]),
   g27_daily_target:'"6"',g27_acc:'-1',g27_future:'opaque\u0000value',g27_empty:'',
   ['g27_'+marker]:'  {"__proto__":{"future":true},"huge":9007199254740993}  '
  };
  const unusual={...library,g27_master_v1:'{"subjects":{},"Daily":[]}',g27_topics:'{',g27_calendar_events:'[]',g27_malformed:'\ud800',
   g27_note_cards:'[{"title":12,"category":"custom"}]',g27_mistakes:'[{"fix":{}}]',
   g27_last_active_day:'  "2020-01-01" ',g27_float_timer_opacity:'0',g27_notifs:'not JSON'};
  await p.goto(url+'#recovery');
  await p.evaluate(data=>Object.assign(localStorage,data),library);
  const original=await download('Download backup');
  checkFile(original,library);
  await p.evaluate(data=>Object.assign(localStorage,data),unusual);
  const odd=await download('Download backup');
  checkFile(odd,unusual);
  const safety=await restore(original);
  checkFile(safety,unusual);
  assert.deepEqual(await read(),library);
  await p.reload();
  assert.deepEqual(await read(),library);
  const undo=await restore(safety);
  assert.deepEqual(await read(),unusual);
  checkFile(await download('Download backup'),unusual);
  await restore(undo);
  assert.deepEqual(await read(),library);
  await Promise.all([p.waitForEvent('load'),button('Open tracker').click()]);
  const inert=p.locator('.blocked-link');
  assert.equal(await inert.count(),blocked.length+1);
  assert.equal(await inert.locator('a,script,img,[onclick]').count(),0);
  assert.deepEqual(await p.locator('.libraryRow a').evaluateAll(nodes=>nodes.map(n=>n.href)),
   [...allowed,allowed[0]].map(s=>new URL(s).href));
  const start=p.url();
  for(const item of await inert.all())await item.locator('code').click();
  assert.equal(p.url(),start);
  assert.equal(context.pages().length,1);
  for(const tab of ['Notes','Dashboard','Resources']){
   await p.locator('.tabs button').filter({hasText:tab}).click();
   assert.equal(await p.locator('img[onerror]').count(),0);
   assert.equal(await p.evaluate(()=>window.executed),undefined);
  }
  const current=await read();
  for(const [k,v] of Object.entries(library))if(k!=='g27_tab')assert.equal(current[k],v,k);
  assert.deepEqual(errors,[]);
  console.log('PASS: legacy export, safety recovery, undo, inert links, untrusted text and raw storage equality');
 }finally{await browser.close()}
})();
