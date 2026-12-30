// Node 22+ and installed Chrome. The private pipe only controls our temporary profile.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawn} = require('node:child_process');
const {once} = require('node:events');
const {pathToFileURL} = require('node:url');
const wait = ms => new Promise(resolve => setTimeout(resolve,ms));

async function run() {
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(),'g27-test-'));
  const chrome = process.env.CHROME_BIN || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const child = spawn(chrome, ['--headless=new','--no-first-run','--no-default-browser-check',
    '--disable-background-networking','--disable-sync','--remote-debugging-pipe',
    '--user-data-dir='+path.join(temp,'profile'),'about:blank'],
    {stdio:['ignore','ignore','ignore','pipe','pipe'],windowsHide:true});
  const closed = once(child,'close');
  const pending = new Map(), errors = [];
  let buffer = '', id = 0, sessionId;
  function send(method,params={},session=sessionId) {
    return new Promise((resolve,reject) => {
      const n = ++id;
      const timer = setTimeout(() => reject(Error('Timeout '+method)),10000);
      pending.set(n, msg => {
        clearTimeout(timer);
        if (msg.error) reject(Error(msg.error.message));
        else resolve(msg.result);
      });
      child.stdio[3].write(JSON.stringify({id:n,sessionId:session,method,params})+'\0');
    });
  }
  child.stdio[4].setEncoding('utf8').on('data', chunk => {
    buffer += chunk;
    while (buffer.includes('\0')) {
      const end = buffer.indexOf('\0');
      const msg = JSON.parse(buffer.slice(0,end));
      buffer = buffer.slice(end+1);
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description);
      pending.get(msg.id)?.(msg);
      pending.delete(msg.id);
    }
  });
  async function js(expression) {
    const response = await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
    if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description || expression);
    return response.result.value;
  }
  async function until(check) {
    for (let i=0;i<150;i++) {
      const result = await check();
      if (result) return result;
      await wait(40);
    }
    throw Error('Timeout '+check+' '+errors.join('; '));
  }
  try {
    await send('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:temp});
    const {targetId} = await send('Target.createTarget',{url:'about:blank'});
    ({sessionId} = await send('Target.attachToTarget',{targetId,flatten:true}));
    await send('Runtime.enable');
    await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['https://*','http://*']});
    await send('Page.navigate',{url:pathToFileURL(path.join(__dirname,'gate2027.html')).href});
    await until(() => js('typeof render === "function" && noteStore.loaded && document.readyState === "complete"'));
    await js("TAB='settings'; ls('g27_tab',TAB); render();");
    await js('document.body.append(trackerBackup.panel())');
    const read = () => js('({...localStorage})');
    const fixture = {
      acc:3.25,sta:null,free_paused:true,pom_paused:false,pst:null,ptot:1500,timer_mode:'free',
      calendar_events:[],calendar_logs:{},dark:false,daily_target:6,topics:{abc:false},dpps:{},
      elapsed_start:'2026-01-03',exam_session:'CS1',float_timer_pos:{x:3,y:4},float_timer_opacity:85,
      gaps:{},master_v1:{subjects:{},Daily:[],Mocks:[],Errors:[],future:{x:null}},
      mistakes:[],note_cards:[{title:'🚀',content:'a\nb',category:'unsorted',extension:[false,1]}],
      notif_on:false,notif_times:['14:00'],notifs:[],preferences:{future:{a:1}},pyq_scores:[],
      resource_links_v1:[],resources_v1:[{name:'test',url:'https://example.invalid',extra:true}],
      rev_manual:{},revs:{},studied:{},subj_last_touch:{},subject_phase:{},tile_order:[],
      revision_history_v1:{fixture:{kind:'note',topic:'Fixture',day:3,completedOn:'2025-01-04',unknown:{keep:true}}},
      'custom_2025-01-01':[],'note_2025-01-01':'मराठी','tile_done_2025-01-01':{},
      'total_2025-01-01':900,'win_2025-01-01':{},'nk_2025-01-01_1200_1':true
    };
    await js('for(const [k,v] of Object.entries('+JSON.stringify(fixture)+')) ls("g27_"+k,v);');
    await js('localStorage.setItem("g27_future","opaque"); localStorage.setItem("g27_empty","");'+
      'localStorage.setItem("g27_topics",\' { "abc" : false } \'); localStorage.setItem("other","private")');
    const original = await read();
    const scoped = data => Object.fromEntries(Object.entries(data).filter(([k])=>k.startsWith('g27_')));
    const click = i => js('document.querySelectorAll("#tracker-backup button")['+i+'].click()');
    const status = () => js('document.querySelector("#tracker-backup [role=status]").textContent');
    const download = async label => {
      const file = await until(() => fs.readdirSync(temp).find(f=>f.startsWith('GATE-2027-'+label+'-') && f.endsWith('.json')));
      return JSON.parse(fs.readFileSync(path.join(temp,file),'utf8'));
    };
    await click(0);
    const file = await download('backup');
    assert.equal(file.version,1);
    assert.deepEqual(Object.fromEntries(file.entries),scoped(original));
    assert.deepEqual(await read(),original);
    await js('localStorage.removeItem("g27_future"); ls("g27_delete_me",1); ls("g27_topics",{});');
    const changed = await read();
    async function preview(source) {
      await js('(async()=>{const input=document.querySelector("#tracker-backup input");'+
        'const dt=new DataTransfer();dt.items.add(new File(['+JSON.stringify(source)+'],"test.json"));'+
        'input.files=dt.files;await input.onchange()})()');
      return status();
    }
    function signed(entries) {
      const {sha256,...body} = {...file,entries};
      body.sha256 = require('node:crypto').createHash('sha256').update(JSON.stringify(body)).digest('hex');
      return JSON.stringify(body);
    }
    for (const bad of ['{','null',JSON.stringify({...file,version:2}),JSON.stringify({...file,sha256:'wrong'}),
      signed([]),signed([['other','1']]),signed([file.entries[0],file.entries[0]]),signed([['g27_tab',1]]),
      signed([null]),signed([['g27_topics']]),signed([[1,'{}']]),signed([['g27_x','1','2']]),
      signed({g27_x:'1'}),JSON.stringify({...file,entries:file.entries.slice(1)})]) {
      await preview(JSON.stringify(file));
      assert.match(await preview(bad),/Cannot read|Unsupported|Checksum|incomplete|Invalid|Duplicate|Unexpected/);
      assert.ok(await js('[...document.querySelectorAll("#tracker-backup button")].slice(1).every(b=>b.hidden)'));
      assert.deepEqual(await read(),changed);
    }
    const prepare = async () => {
      assert.match(await preview(JSON.stringify(file)),/Added 1 · Replaced 1 · Removed 1/);
      assert.deepEqual(await read(),changed);
      await click(1);
    };
    await preview(JSON.stringify(file));
    await js('window.confirm=()=>true');
    await click(2); // Hidden restore control must not bypass the safety download.
    assert.deepEqual(await read(),changed);
    await js('ls("g27_race",1)');
    await click(1);
    assert.match(await status(),/changed since preview/);
    await js('localStorage.removeItem("g27_race")');
    await prepare();
    assert.deepEqual(Object.fromEntries((await download('pre-restore')).entries),scoped(changed));
    await js('window.confirm=()=>false');
    await click(2);
    assert.deepEqual(await read(),changed);
    await js('window.confirm=()=>true; ls("g27_concurrent",true)');
    await click(2);
    assert.match(await status(),/changed since preview/);
    assert.deepEqual(await read(),{...changed,g27_concurrent:'true'});
    await js('localStorage.removeItem("g27_concurrent")');
    await prepare();
    await js('window.orig=Storage.prototype.setItem; Storage.prototype.setItem=function(k,v){if(k==="g27_topics") throw Error("quota");orig.call(this,k,v)}');
    await click(2);
    assert.match(await status(),/Original storage verified/);
    assert.deepEqual(await read(),changed);
    await js('Storage.prototype.setItem=orig');
    await prepare();
    await click(2);
    await until(async()=>{try{return await js('!window.orig && !!document.querySelector("#tracker-backup")')}catch{return false}});
    assert.deepEqual(await read(),original);
    assert.deepEqual(errors,[]);
    console.log('PASS:',file.entries.length,'keys, real JSON downloads, 14 invalid files, cancel, stale preview, quota rollback, exact restore after reload');
  } finally {
    if (child.exitCode === null) child.kill();
    await closed;
    fs.rmSync(temp,{recursive:true,force:true,maxRetries:8,retryDelay:200});
  }
}
run().catch(e=>{console.error(e);process.exitCode=1});
