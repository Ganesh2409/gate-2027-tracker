// Disposable PostgreSQL single-user backend. No listening sockets, accounts or network.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const bin=process.env.PGBIN||'C:/Program Files/PostgreSQL/17/bin';
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'gate-test-sql-'));
const owner='00000000-0000-0000-0000-000000000001';
const session='00000000-0000-0000-0000-000000000002';
const stranger='00000000-0000-0000-0000-000000000003';
function pg(tool,args,input){
  const exe=path.join(bin,tool+(process.platform==='win32'?'.exe':''));
  const p=spawnSync(exe,args,{input,encoding:'utf8',windowsHide:true,maxBuffer:32*1024*1024});
  if(p.error)throw p.error;
  if(p.status||/ERROR:|FATAL:|PANIC:/.test(p.stderr))throw Error(p.stderr.slice(0,400));
  return p.stdout;
}
const sql=source=>pg('postgres',['--single','-D',temp,'-j','postgres'],source.trim()+'\n\n');
function rpc(input,user=owner,role='authenticated'){
  const hex=Buffer.from(JSON.stringify(input.p_changes)).toString('hex');
  const result=sql("set role "+role+"; set request.uid='"+user+"'; "+
    "select encode(convert_to(public.g27_exchange("+input.p_since+','+input.p_expected+
    ",convert_from(decode('"+hex+"','hex'),'UTF8')::jsonb)::text,'UTF8'),'hex') as result;");
  const m=result.match(/result = "([a-f0-9]+)"/);
  assert.ok(m,'No RPC response');
  return JSON.parse(Buffer.from(m[1],'hex'));
}
function history(rev=null,user=owner,role='authenticated'){
  if(rev!==null)assert.ok(Number.isSafeInteger(rev));
  const out=sql("set role "+role+"; set request.uid='"+user+"'; "+
    "select encode(convert_to(coalesce(public.g27_history("+rev+")::text,'null'),'UTF8'),'hex') as result;");
  return JSON.parse(Buffer.from(out.match(/result = "([a-f0-9]+)"/)[1],'hex'));
}
function setup(){
  pg('initdb',['-D',temp,'-U','postgres','--locale=C','-E','UTF8','--auth=reject','--no-sync']);
  sql("create role anon; create role authenticated; create schema auth;"+
    "create table auth.users(id uuid primary key); insert into auth.users values ('"+owner+"');"+
    "create table auth.sessions(id uuid,user_id uuid,not_after timestamptz);"+
    "insert into auth.sessions values ('"+session+"','"+owner+"',null);"+
    "create function auth.uid() returns uuid language sql as $$select current_setting('request.uid')::uuid$$;"+
    "create function auth.jwt() returns jsonb language sql as $$select jsonb_build_object('session_id','"+session+"')$$;");
  sql(fs.readFileSync('supabase/tracker.sql','utf8').replaceAll('OWNER_UUID',owner).replace(/\r?\n\s*\r?\n/g,'\n'));
  const read={p_since:0,p_expected:null,p_changes:[]};
  sql(fs.readFileSync('supabase/storage-usage.sql','utf8'));
  assert.throws(()=>sql('set role anon; select public.g27_storage_bytes();'),/permission denied/);
  assert.throws(()=>sql("set role authenticated; set request.uid='"+stranger+"'; select public.g27_storage_bytes();"),/Owner session/);
  assert.match(sql("set role authenticated; set request.uid='"+owner+"'; select public.g27_storage_bytes() as bytes;"),/bytes = "[1-9]/);
  assert.throws(()=>rpc(read,owner,'anon'),/permission denied/);
  assert.throws(()=>rpc(read,stranger),/Owner session/);
  assert.throws(()=>history(null,owner,'anon'),/permission denied/);
  assert.throws(()=>history(1,stranger),/Owner session/);
  assert.throws(()=>sql('set role authenticated; select * from tracker_private.history;'),/permission denied/);
  assert.deepEqual(history(),[]);
  assert.throws(()=>sql('set role authenticated; select * from tracker_private.records;'),/permission denied/);
  assert.throws(()=>rpc({...read,p_expected:0,p_changes:[['"other"','"x"']]}),/Invalid tracker/);
  const duplicate=['"g27_duplicate"','"new"'];
  assert.throws(()=>rpc({...read,p_expected:0,p_changes:[duplicate,duplicate]}),/cannot affect row a second time/);
  assert.deepEqual(rpc(read),{revision:0,records:[]});
  console.log('PASS PostgreSQL owner boundary, denied anonymous/direct access and invalid writes');
}

(async()=>{
 let browser;
 try{
  setup();
  browser=await chromium.launch({channel:'chrome'});
  await scenarios(browser);
 }finally{
  if(browser)await browser.close();
  fs.rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:200});
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
async function scenarios(browser){
 // Only the HTTP/auth boundary is simulated. RPC requests run the migration above.
 const origin='https://tracker.test/';
 const provider='https://abcdefghijklmnopqrst.supabase.co';
 let lose=false,refreshes=0,blocked=false,expiring=false,calls=0,limit=false;
 const all=()=>rpc({p_since:0,p_expected:null,p_changes:[]});
 const cloud=()=>new Map(all().records.map(([k,v])=>[JSON.parse(k),JSON.parse(v)]));
 const body=JSON.stringify({subjects:{},Daily:[],Mocks:[],Errors:[],extension:'z'.repeat(180000)});
 const errors=[];
 async function device(configure=true){
  const c=await browser.newContext();
  c.setDefaultTimeout(16000);
  c.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  await c.route('**/*',async r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin+'/'===origin){
    const file=u.pathname.slice(1)||'gate2027.html';
    if(!/^g27-[a-z]+\.js$|^gate2027\.html$|^g27-master\.css$/.test(file))return r.abort();
    let source=fs.readFileSync(file,'utf8');
    if(file==='g27-cloud.js')source=source.replace(/projectRef = '[^']*'/,configure?"projectRef = 'abcdefghijklmnopqrst'":"projectRef = ''")
      .replace(/publishableKey = '[^']*'/,configure?"publishableKey = 'sb_publishable_fixture'":"publishableKey = ''");
    return r.fulfill({body:source,contentType:file.endsWith('.js')?'application/javascript':file.endsWith('.css')?'text/css':'text/html'});
   }
   if(u.origin!==provider)return r.abort();
   assert.ok(configure,'Unconfigured tracker attempted cloud access');
   const headers={'Access-Control-Allow-Origin':origin.slice(0,-1),'Access-Control-Allow-Headers':'*'};
   const reply=(json,status=200)=>r.fulfill({json,status,headers});
   if(req.method()==='OPTIONS')return reply({});
   assert.equal(req.headers().cookie,undefined);
   if(u.pathname==='/auth/v1/token'){
    if(u.searchParams.get('grant_type')==='refresh_token')refreshes++;
    return reply({user:{id:owner},access_token:'synthetic',refresh_token:'fixture',expires_in:expiring?30:3600});
   }
   assert.equal(req.headers().authorization,'Bearer synthetic');
   if(u.pathname==='/rest/v1/rpc/g27_storage_bytes')return reply(410000000);
   if(u.pathname==='/auth/v1/logout')return reply({});
   if(u.pathname==='/rest/v1/rpc/g27_history')return reply(history(req.postDataJSON().p_revision));
   assert.equal(u.pathname,'/rest/v1/rpc/g27_exchange');
   if(blocked)return reply({},403);
   if(limit)return reply({},429);
   const input=req.postDataJSON();
   calls++;
   const result=rpc(input);
   if(lose&&input.p_changes.length){lose=false;return r.abort();}
   return reply(result);
  });
  const p=await c.newPage();
  await p.goto(origin);
  await p.evaluate(()=>{ls('g27_tab','settings');TAB='settings';render()});
  return p;
 }
 const btn=(p,text)=>p.locator('#gate-cloud').getByRole('button',{name:text,exact:true});
 const wait=(p,text)=>p.locator('#gate-cloud [role=status]').filter({hasText:text}).waitFor();
 async function sign(p){
  await p.getByLabel('Owner email').fill('owner@example.invalid');
  await p.getByLabel('Password',{exact:true}).fill('synthetic');
  await p.getByLabel(/Remember on/).check();
  await btn(p,'Sign in').click();
  await wait(p,'Review');
 }
 async function approve(p,choice='cloud',stale=false){
  for(const select of await p.locator('#gate-cloud select').all())await select.selectOption(choice);
  const [file]=await Promise.all([p.waitForEvent('download'),btn(p,'Download local safety copy').click()]);
  const exported=JSON.parse(fs.readFileSync(await file.path(),'utf8'));
  assert.deepEqual(Object.fromEntries(exported.entries),await p.evaluate(()=>Object.fromEntries(trackerBackup.snapshot())));
  await p.getByLabel(/I verified the backup/).check();
  if(stale)await p.evaluate(()=>ls('g27_late',true));
  p.once('dialog',d=>d.accept());
  await btn(p,'Apply choices and enable sync').click();
 }
 const sync=async p=>{await btn(p,'Sync now').click();await p.waitForFunction(()=>!document.querySelector('#gate-cloud button:disabled'))};
 const offline=await device(false);
 assert.match(await offline.locator('#gate-cloud').textContent(),/Local only/);
 assert.equal(await offline.locator('#gate-cloud input').count(),0);
 assert.equal(calls,0);
 await offline.context().close();
 const a=await device();
 await a.evaluate(raw=>{
   saveRaw('g27_master_v1',raw);saveRaw('g27_odd','\u0000\ud800opaque');saveRaw('g27_empty','');
   ls('g27_note_cards',[{title:'old',category:'unsorted',extra:{x:1}}]);
 },body);
 await sign(a);
 assert.equal(all().revision,0);
 assert.ok(await btn(a,'Apply choices and enable sync').isDisabled());
 await approve(a,'cloud',true);
 await wait(a,'Local data changed');
 assert.equal(all().revision,0);
 await btn(a,'Compare versions').click();await wait(a,'Review');
 lose=true;
 await approve(a);await wait(a,'Network unavailable');
 assert.equal(await a.evaluate(()=>localStorage.getItem('gate-sync-active')),null);
 assert.equal(all().revision,1);
 await btn(a,'Compare versions').click();await wait(a,/^Review/);
 await approve(a);await wait(a,'Verified revision');
 assert.equal(all().revision,1);
 assert.equal(cloud().get('g27_master_v1'),body);
 assert.equal(cloud().get('g27_odd'),'\u0000\ud800opaque');
 assert.equal(cloud().get('g27_empty'),'');
 console.log('PASS safety download, stale preview, explicit import, verified large master and legacy strings');
 const b=await device();
 await sign(b);await approve(b);await wait(b,'Verified revision');
 assert.equal(await b.evaluate(()=>localStorage.g27_master_v1),body);
 // Drive a normal app mutation, not only the storage helper.
 await a.locator('.tabs button').filter({hasText:'Notes'}).click();
 await a.locator('.note-title-inp').fill('Across devices');
 await a.locator('.note-save-btn').first().click();
 await a.locator('.tabs button').filter({hasText:'Settings'}).click();
 await a.evaluate(()=>ls('g27_topics',{x:true}));
 await wait(a,'Synced');
 await sync(b);
 assert.deepEqual(await b.evaluate(()=>lg('g27_topics')),{x:true});
 assert.equal(await b.evaluate(()=>lg('g27_note_cards')[0].title),'Across devices');
 await b.context().setOffline(true);
 await b.evaluate(()=>ls('g27_dpps',{offline:1}));
 await wait(b,'Pending');
 await b.reload({waitUntil:'commit'}).catch(()=>{});
 await b.context().setOffline(false);
 await b.goto(origin);await wait(b,'Synced');
 assert.equal(cloud().get('g27_dpps'),'{"offline":1}');
 lose=true;
 await b.evaluate(()=>ls('g27_unknown',{lost:true}));
 await wait(b,'Network unavailable');
 const revision=all().revision;
 await sync(b);await wait(b,'Synced');
 assert.equal(all().revision,revision);
 console.log('PASS automatic edits, incoming data, offline reload, remembered session, lost response retry');
 await a.evaluate(()=>{const m=lg('g27_master_v1');m.local='A';ls('g27_master_v1',m)});
 await b.evaluate(()=>{const m=lg('g27_master_v1');m.local='B';ls('g27_master_v1',m)});
 await sync(a);await wait(a,'Synced');
 await sync(b);await wait(b,'Conflict');
 assert.equal(await b.evaluate(()=>lg('g27_master_v1').local),'B');
 assert.equal(JSON.parse(cloud().get('g27_master_v1')).local,'A');
 await btn(b,'Compare versions').click();await wait(b,/^Review/);
 assert.equal(await b.locator('#gate-cloud select').count(),1);
 const [remoteCopy]=await Promise.all([b.waitForEvent('download'),btn(b,'Download cloud copy').click()]);
 const archive=JSON.parse(fs.readFileSync(await remoteCopy.path(),'utf8'));
 assert.equal(JSON.parse(new Map(archive.entries).get('g27_master_v1')).local,'A');
 await approve(b);await wait(b,'Verified revision');
 assert.equal(await b.evaluate(()=>lg('g27_master_v1').local),'A');
 const stale=rpc({p_since:0,p_expected:0,p_changes:[['"g27_master_v1"','"stale"']]});
 assert.equal(stale.conflict,true);
 console.log('PASS divergent large master review, resolution, stale database CAS');
 const tab=await a.context().newPage();
 await tab.goto(origin);
 await wait(tab,'Synced');
 const rev=all().revision;
 await a.evaluate(()=>{ls('g27_topic_a',true);ls('g27_topic_b',true)});
 await Promise.all([sync(a),sync(tab)]);
 assert.equal(all().revision,rev+1);
 assert.equal(cloud().get('g27_topic_b'),'true');
 // A form opened after a remote pull must still compare to startup preferences.
 const prefRaw='  {"motto":"Remote title","phases":{},"legacy":{"x":null}} ';
 await b.evaluate(raw=>saveRaw('g27_preferences',raw),prefRaw);
 await sync(b);await sync(a);
 await tab.locator('.preference-warning').first().waitFor();
 for(const page of [a,tab]){
  await page.evaluate(()=>{TAB='settings';render()});
  const warned=page.waitForEvent('dialog');
  page.once('dialog',d=>d.dismiss());
  await page.locator('.settingsSave').click();
  assert.match((await warned).message(),/changed elsewhere/);
  assert.equal(await page.evaluate(()=>localStorage.g27_preferences),prefRaw);
 }
 await tab.locator('.tabs button').filter({hasText:'Phases'}).click();
 await tab.locator('.phaseEditor summary').first().click();
 const phaseWarn=tab.waitForEvent('dialog');
 tab.once('dialog',d=>d.dismiss());
 await tab.getByRole('button',{name:'Save phase',exact:true}).first().click();
 assert.match((await phaseWarn).message(),/changed elsewhere/);
 assert.equal(await tab.evaluate(()=>localStorage.g27_preferences),prefRaw);
 await tab.close();
 await a.evaluate(()=>ls('g27_tab','settings'));await a.reload();await wait(a,'Synced');
 assert.equal(await a.getByLabel('Header and footer').inputValue(),'Remote title');
 console.log('PASS stale settings after incoming sync, re-render, phase editor, second tab and reload');
 // If history cannot be persisted, the incoming change must not touch local progress.
 const localCopies=()=>b.evaluate(owner=>new Promise((resolve,reject)=>{
  const open=indexedDB.open('gate-sync-abcdefghijklmnopqrst');
  open.onerror=()=>reject(open.error);
  open.onsuccess=()=>{
   const db=open.result;
   const tx=db.transaction('state','readonly');
   const read=tx.objectStore('state').get('undo:abcdefghijklmnopqrst:'+owner);
   tx.oncomplete=()=>{db.close();resolve(read.result)};
   tx.onerror=()=>{db.close();reject(tx.error)};
  };
 }),owner);
 assert.deepEqual(await b.locator('#gate-cloud button:visible').allTextContents(),
  ['Compare versions','Sync now','Disconnect','Refresh']);
 assert.match(await b.locator('#db-usage').innerText(),/82\.0%.*90\.0 MB left/s);
 const prior=await localCopies();
 const beforeQuota=await b.evaluate(()=>trackerBackup.snapshot());
 await a.evaluate(()=>ls('g27_history_quota',true));await sync(a);
 await b.evaluate(()=>{
  const put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(value,key){
   if(typeof key==='string'&&key.startsWith('undo:')){
    IDBObjectStore.prototype.put=put;
    this.transaction.abort();
    throw new DOMException('History quota exhausted','QuotaExceededError');
   }
   return put.call(this,value,key);
  };
 });
 await sync(b);await wait(b,'Error');
 assert.deepEqual(await b.evaluate(()=>trackerBackup.snapshot()),beforeQuota);
 assert.deepEqual(await localCopies(),prior);
 await sync(b);await wait(b,'Synced');
 assert.equal(await b.evaluate(()=>lg('g27_history_quota')),true);
 console.log('PASS failed history storage preserved previous snapshot and local values, retry succeeded');
 // Trigger two incoming writes, fail the second, and check reverse rollback.
 await a.evaluate(()=>{ls('g27_test_x',1);ls('g27_test_y',2)});
 await sync(a);
 await b.evaluate(()=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(k==='g27_test_y')throw Error('quota');return write.call(this,k,v)};
 });
 await sync(b);await wait(b,'Original storage verified');
 assert.equal(await b.evaluate(()=>localStorage.getItem('g27_test_x')),null);
 await b.reload();await wait(b,'Synced');
 assert.equal(await b.evaluate(()=>lg('g27_test_y')),2);
 const earlier=JSON.parse((await localCopies())[0]);
 assert.equal(new Map(earlier.entries).has('g27_test_x'),false);
 // Retain full snapshots through rotation and restore the oldest retained revision.
 const retained=[];
 for(let i=0;i<7;i++){
  retained.unshift({rev:all().revision,values:cloud()});
  await a.evaluate(i=>ls('g27_history_fixture',i),i);
  await sync(a);await sync(b);
 }
 assert.deepEqual(history().map(x=>x.revision),retained.slice(0,5).map(x=>x.rev));
 assert.equal(history(retained[5].rev),null);
 const wanted=retained[4];
 assert.equal((await localCopies()).length,5);
 const snapshot=history(wanted.rev);
 const entries=snapshot.records.map(([k,v])=>[JSON.parse(k),JSON.parse(v)]);
 const historicBytes=Buffer.from(await b.evaluate(entries=>trackerBackup.archive(entries),entries));
 assert.deepEqual(new Map(JSON.parse(historicBytes).entries),wanted.values);
 assert.equal(wanted.values.get('g27_odd'),'\u0000\ud800opaque');
 console.log('PASS five revision retention and exact raw history');
 await b.evaluate(()=>document.body.append(trackerBackup.panel()));
 await b.locator('#tracker-backup input').setInputFiles({name:'history.json',mimeType:'application/json',buffer:historicBytes});
 const [safety]=await Promise.all([b.waitForEvent('download'),b.getByText('Save current backup',{exact:true}).click()]);
 assert.equal(new Map(JSON.parse(fs.readFileSync(await safety.path(),'utf8')).entries).get('g27_test_y'),'2');
 b.once('dialog',d=>d.accept());
 await Promise.all([b.waitForEvent('load'),b.getByText('Restore snapshot',{exact:true}).click()]);
 assert.equal(await b.evaluate(()=>localStorage.getItem('gate-sync-active')),null);
 assert.deepEqual(new Map(await b.evaluate(()=>trackerBackup.snapshot())),wanted.values);
 assert.equal(cloud().get('g27_test_y'),'2');
 console.log('PASS multi-tab single commit, failed incoming write rollback, automatic undo and restore pause');
 await a.evaluate(()=>{
  const write=Storage.prototype.setItem;
  Storage.prototype.setItem=function(k,v){if(k==='g27_quota')throw Error('quota');return write.call(this,k,v)};
  try{saveRaw('g27_quota','fail')}catch{}
 });
 await wait(a,'Local write failed');
 assert.equal(await a.evaluate(()=>localStorage.getItem('gate-sync-active')),null);
 await btn(a,'Disconnect').click();await wait(a,'Disconnected');
 expiring=true;
 await sign(a);
 assert.ok(refreshes>=1);
 await approve(a);await wait(a,'Verified revision');
 limit=true;await sync(a);await wait(a,'Rate limited');limit=false;
 blocked=true;await sync(a);await wait(a,'access denied');
 assert.equal(await btn(a,'Sign in').isVisible(),true);
 sql('delete from auth.sessions;');
 assert.throws(()=>all(),/Owner session/);
 assert.throws(()=>history(1),/Owner session/);
 assert.deepEqual(errors,[]);
 console.log('PASS local failure pause, rotated session, access denial and missing database session');
}
