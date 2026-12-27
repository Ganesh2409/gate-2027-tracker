// Simulated quota failures and concurrent saves in a temporary context only.
const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(require('node:path').resolve('gate2027.html')).href;

(async()=>{
 const browser=await chromium.launch({channel:'chrome'});
 try{
  const c=await browser.newContext();
  await c.route(/^https?:/,r=>r.abort());
  const errors=[];
  c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  const a=await c.newPage();
  await a.goto(url);
  const day=await a.evaluate(()=>todayKey());
  const total='g27_total_'+day;
  const raw=()=>a.evaluate(()=>trackerBackup.snapshot());
  for(const mode of ['free','pom']){
   await a.evaluate(({mode,total})=>{
    ls('g27_tab','today');
    ls('g27_timer_mode',mode);
    localStorage.setItem(total,'  120  ');
    localStorage.setItem('g27_studied',' { "custom": [true, null, 42] } ');
    localStorage.setItem('g27_unknown','\u0000\ud800raw');
    ls('g27_sta',null);
    ls('g27_pst',null);
    ls('g27_free_paused',mode==='free');
    ls('g27_pom_paused',mode==='pom');
    ls('g27_acc',mode==='free'?60.5:0);
    ls('g27_ptot',pomLength('pom')-60);
   },{mode,total});
   await a.reload();
   const original=await raw();
   const reset=mode==='free'?'g27_acc':'g27_ptot';
   for(const fail of [total,'g27_studied',reset]){
    await a.evaluate(key=>{
     const write=Storage.prototype.setItem;
     window.attempts=[];
     Storage.prototype.setItem=function(k,v){
      attempts.push(k);
      if(k===key)throw new DOMException('Synthetic quota','QuotaExceededError');
      return write.call(this,k,v);
     };
    },fail);
    const warning=a.waitForEvent('dialog');
    a.once('dialog',d=>d.dismiss());
    await a.locator(fail===reset?'.float-btn.save':'.btns .btn-r').click();
    assert.match((await warning).message(),/not saved/);
    await a.waitForFunction(()=>!SAVED&&timerPaused());
    assert.deepEqual(await raw(),original);
    assert.equal(await a.locator('.saved-msg').count(),0);
    if(fail===total)assert.deepEqual(await a.evaluate(()=>attempts),[total]);
    await a.reload();
    assert.deepEqual(await raw(),original);
   }
   const b=await c.newPage();
   await b.goto(url);
   await Promise.all([a,b].map(p=>p.evaluate(()=>saveStudy())));
   assert.equal(await a.evaluate(k=>lg(k),total),180);
   assert.equal(await a.evaluate(()=>timerRunning()||timerPaused()),false);
   assert.equal(await a.evaluate(()=>localStorage.g27_unknown),'\u0000\ud800raw');
   await b.close();
   console.log('PASS',mode,'total, study flag and reset failure, reload and two-tab retry credited once');
  }
  await a.evaluate(day=>{
   ls('g27_win_'+day,{lecture:true});
   ls('g27_custom_'+day,[{id:'test',label:'Keep after failed reset'}]);
   ls('g27_studied',{[day]:true,legacy:true});
   ls('g27_pom_paused',true);
   const write=Storage.prototype.setItem;
   Storage.prototype.setItem=function(key,value){
    if(key==='g27_custom_'+day&&value==='[]')throw new DOMException('Synthetic quota','QuotaExceededError');
    return write.call(this,key,value);
   };
  },day);
  const beforeReset=await raw();
  const resetToday=()=>a.evaluate(()=>{
   window.confirm=()=>true;
   let warning;
   window.alert=message=>{warning=message};
   resetTodayData();
   return warning;
  });
  assert.match(await resetToday(),/not saved/);
  assert.deepEqual(await raw(),beforeReset);
  await a.reload();
  assert.equal(await resetToday(),undefined);
  assert.equal(await a.evaluate(k=>lg(k),total),0);
  assert.equal(await a.evaluate(()=>timerRunning()||timerPaused()),false);
  assert.deepEqual(await a.evaluate(()=>lg('g27_studied')),{legacy:true});
  console.log('PASS Reset Today rolls back a failed write and clears the active timer on success');
  assert.deepEqual(errors,[]);
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
