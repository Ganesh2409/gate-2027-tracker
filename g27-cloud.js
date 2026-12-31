// Public deployment settings only. Leave blank for fully local operation.
const gateCloud = (() => {
  const projectRef = 'rfnzwvetwtdoclsxrvhy';
  const publishableKey = 'sb_publishable_Jy5_6CPqWl9kdYtXZldsnQ_WHySBB7u';
  const configured = window.top===window.self && window.isSecureContext && /^[a-z0-9]{20}$/.test(projectRef) && /^sb_publishable_[A-Za-z0-9_-]+$/.test(publishableKey);
  const origin = 'https://' + projectRef + '.supabase.co';
  const active = 'gate-sync-active'; // deliberately outside the backup namespace
  const lock = 'gate-tracker-sync';
  let database,arrival=false;
  async function store(key,value) {
    if (!database) database = await new Promise((resolve,reject)=>{
      const r=indexedDB.open('gate-sync-'+projectRef,1);
      r.onupgradeneeded=()=>r.result.createObjectStore('state');
      r.onsuccess=()=>resolve(r.result);
      r.onerror=()=>reject(Error('Device storage unavailable.'));
    });
    return new Promise((resolve,reject)=>{
      const tx=database.transaction('state',value===undefined?'readonly':'readwrite');
      const table=tx.objectStore('state');
      const r=value===undefined?table.get(key):value===null?table.delete(key):table.put(value,key);
      tx.oncomplete=()=>resolve(r.result);
      tx.onabort=()=>reject(Error('Device storage failed. Check available space.'));
    });
  }

  async function request(path,body,token) {
    if (!configured) throw Error('Cloud sync is not configured.');
    const headers={'Content-Type':'application/json',apikey:publishableKey};
    if(token) headers.Authorization='Bearer '+token;
    let r;
    try {
      r=await fetch(origin+path,{method:'POST',headers,body:JSON.stringify(body),
        credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',
        signal:AbortSignal.timeout(25000)});
    } catch {throw Error('Network unavailable. Local edits retained.');}
    if(!r.ok) {
      // Only show a bounded database code and known messages, never raw response data.
      let diagnostic='';
      if(r.status===400 && path==='/rest/v1/rpc/g27_exchange') {
        const operation=body.p_changes.length?'write':'read';
        diagnostic=' '+operation;
        try {
          const {code,message}=await r.json();
          if(typeof code==='string' && /^(?:[A-Z0-9]{5}|PGRST[0-9]{3})$/.test(code)) diagnostic+=' '+code;
          if(['Invalid request','Invalid tracker entry','Duplicate or ambiguous key'].includes(message)) diagnostic+=' '+message;
        } catch {}
      }
      const error=Error(r.status===429?'Rate limited. Wait before retrying.':
        r.status===401||r.status===403?'Session expired or access denied. Sign in again.':
        r.status===402?'Project usage restricted. Check the Free plan quota.':
        'Cloud request failed ('+r.status+diagnostic+'). Local edits retained.');
      error.status=r.status;
      throw error;
    }
    return r.status===204?null:r.json();
  }
  async function authorize(grant,body) {
    const data=await request('/auth/v1/token?grant_type='+grant,body);
    if(!data?.user?.id||!data.access_token||!data.refresh_token||!data.expires_in)
      throw Error('Invalid sign-in response.');
    return {owner:data.user.id,access:data.access_token,refresh:data.refresh_token,
      expires:Date.now()+data.expires_in*1000};
  }
  const quoted = value => JSON.stringify(value);
  const raw = value => {
    const decoded=JSON.parse(value);
    if(typeof decoded!=='string'||quoted(decoded)!==value)throw Error('Invalid cloud encoding.');
    return decoded;
  };
  async function exchange(session,since=0,writes=[]) {
    const data=await request('/rest/v1/rpc/g27_exchange',{
      p_since:since,p_expected:writes.length?since:null,
      p_changes:writes.map(([key,value])=>[quoted(key),quoted(value)])
    },session.access);
    return unpack(data,since,writes);
  }
  function unpack(data,since=0,writes=[]){
    if(data?.conflict)throw Error('Conflict. Cloud changed. Review both versions.');
    const revision=data?.revision;
    if(!Number.isSafeInteger(revision)||revision<since||!Array.isArray(data.records)||
       (writes.length&&revision!==since+1))throw Error('Unexpected cloud revision. Review both versions.');
    const values=new Map();
    for(const [k,v,version] of data.records){
      const name=raw(k);
      if(!name.startsWith('g27_')||values.has(name)||!Number.isSafeInteger(version)||version<=since||version>revision)
        throw Error('Invalid cloud record.');
      values.set(name,raw(v));
    }
    if((revision>since)!==!!values.size||writes.some(([k,v])=>values.get(k)!==v))
      throw Error('Cloud verification failed. Review both versions.');
    return {revision,values};
  }

  // This device's navigation, running clocks, notification delivery and window position
  // are archived on first upload, then kept independent of other devices.
  const deviceKey=k=>/^g27_(tab|last_active_day|float_timer_pos|float_timer_opacity|timer_mode|sta|pst|acc|ptot|pom_paused|free_paused|nk_.*)$/.test(k);
  const local=()=>new Map(trackerBackup.snapshot());
  const same=(a,b)=>a.size===b.size&&[...a].every(([k,v])=>b.get(k)===v);
  const changes=(from,to)=>[...to].filter(([k,v])=>from.get(k)!==v);
  const assertCurrent=expected=>{
    if(!same(expected,local()))throw Error('Local data changed. Review again.');
  };
  const id=s=>projectRef+':'+s.owner;
  let memory=null,view=null,preview=null,busy=false,timeout,failures=0;
  const freeBytes=500000000;
  let usage=null,readingUsage=false,usageError=false;
  function drawUsage(){
    const box=document.getElementById('db-usage');
    const warning=document.getElementById('db-warning');
    const percent=memory&&usage?usage.bytes/freeBytes*100:null;
    if(warning){
      warning.hidden=percent===null||percent<80;
      warning.textContent=warning.hidden?'':'Database about '+percent.toFixed(1)+'% full · See Settings';
    }
    if(!box)return;
    box.hidden=!memory;
    const refresh=box.querySelector('button');
    const circle=box.querySelector('.usage-ring');
    const amount=box.querySelector('.usage-amount');
    const error=box.querySelector('.usage-error');
    refresh.disabled=readingUsage;
    refresh.textContent=readingUsage?'Refreshing…':'Refresh';
    circle.textContent=percent===null?'—':percent.toFixed(1)+'%';
    circle.style.setProperty('--used',Math.min(100,percent||0)+'%');
    circle.style.setProperty('--tone',percent>=90?'#e44946':percent>=80?'#ee8921':percent>=60?'#d4ad12':'#239966');
    amount.textContent=percent===null?'— / 500 MB':(usage.bytes/1e6).toFixed(1)+' / 500 MB';
    error.textContent=usageError&&!readingUsage?'Refresh failed':'';
  }
  async function loadUsage(force=false){
    if(!memory||readingUsage||(!force&&usage&&Date.now()-usage.at<300000))return;
    const sessionAtStart=memory;
    readingUsage=true;drawUsage();
    try{
      const bytes=await request('/rest/v1/rpc/g27_storage_bytes',{},sessionAtStart.access);
      if(!Number.isSafeInteger(bytes)||bytes<0)throw Error('Invalid size');
      if(memory?.owner===sessionAtStart.owner)usage={bytes,at:Date.now()};
      usageError=false;
    }catch{usageError=true}
    finally{readingUsage=false;drawUsage()}
  }
  let state='Offline',message='Sign in to compare this device with your private database.';
  function status(next,detail){
    state=next;message=detail;
    if(!memory){usage=null;usageError=false}
    drawUsage();
    if(!busy&&memory&&!usageError&&['dashboard','settings'].includes(TAB))loadUsage();
    const badge=document.querySelector('#sync-badge');
    if(badge)paintBadge(badge);
    if(view){
      view.status.textContent=state+' · '+message;
      view.login.hidden=!!memory;
      view.actions.hidden=!memory;
      view.check.disabled=busy;
      view.compare.disabled=busy;
      view.signout.disabled=busy;
      view.submit.disabled=busy;
      if(!preview)view.review.replaceChildren();
    }
  }
  const enrolled=s=>localStorage.getItem(active)===id(s);
  async function session(){
    const saved=await store('session');
    const current=memory?.temporary?memory:saved;
    if(!current){memory=null;return null;}
    if(current.expires<=Date.now()+60000){
      const updated=await authorize('refresh_token',{refresh_token:current.refresh});
      if(updated.owner!==current.owner)throw Error('Owner changed. Disconnect this device.');
      Object.assign(current,updated);
      if(!current.temporary)await store('session',current);
    }
    memory=current;
    return current;
  }

  function schedule(ms=60000) {
    clearTimeout(timeout);
    timeout=setTimeout(()=>run(sync),ms);
  }
  async function run(task){
    if(busy||!configured)return;
    busy=true;clearTimeout(timeout);status(state,message);
    try{
      if(!navigator.locks||!window.indexedDB)throw Error('This browser needs Web Locks and IndexedDB for sync.');
      await navigator.locks.request(lock,task);
      failures=0;
    }catch(e){
      preview=null;
      if([401,403].includes(e.status)||e.status===400&&task===sync){
        memory=null;
        await store('session',null).catch(()=>{});
      }
      status(e.message.startsWith('Conflict')?'Conflict':'Error',e.message);
      failures++;
    }finally{
      busy=false;status(state,message);
      if(memory&&enrolled(memory)&&!preview&&state!=='Conflict')
        schedule(state==='Pending'&&navigator.onLine?1800:Math.min(600000,60000*2**Math.min(4,failures)));
    }
  }

  // Keep only fingerprints in the sync baseline. The latest values live in the
  // device stores. An unchanged remote key needs no second copy for comparison.
  // Compare exact raw strings, including changes made by other tabs.
  let scanCache=new Map();
  async function fingerprints(entries,localScan=false){
    const next=localScan?new Map():null;
    const result=new Map();
    const encoder=new TextEncoder();
    for(const [key,value] of entries){
      const hit=localScan&&scanCache.get(key);
      if(hit&&hit.value===value){
        result.set(key,hit.hash);
        next.set(key,hit);
        continue;
      }
      const bytes=encoder.encode(JSON.stringify(value));
      const digest=await crypto.subtle.digest('SHA-256',bytes);
      result.set(key,Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''));
      if(next)next.set(key,{value,hash:result.get(key)});
    }
    if(next)scanCache=next;
    return result;
  }
  async function baseline(revision,entries){
    return {revision,hashes:await fingerprints(entries)};
  }
  // Local values plus a durable last-verified base form a coalescing offline queue.
  // Re-read after a lost response. Never blindly replay an unacknowledged write.
  async function sync(){
    if(preview||document.hidden)return;
    if(!navigator.onLine){status('Pending','Offline. Edits stay on this device.');return;}
    const s=await session();
    if(!s){status('Offline','Sign in to enable sync.');return;}
    const key=id(s),base=await store(key);
    if(!enrolled(s)||!base){status('Pending','Compare and approve this device first.');return;}
    const delta=await exchange(s,base.revision);
    const now=local();
    const oldHashes=base.hashes||await fingerprints(base.values);
    const changedHashes=await fingerprints(delta.values);
    const cloud=new Map([...oldHashes,...changedHashes]);
    const current=await fingerprints(now,true);
    const intent=base.pendingHashes||await fingerprints(base.intent||[]);
    // If a lost acknowledgement matches the server, use that value as the
    // ancestor so a subsequent offline edit is not mistaken for a remote edit.
    for(const [k,v] of intent)if(cloud.get(k)===v)oldHashes.set(k,v);
    const target=new Map(now),writes=[];
    for(const [k,remote] of cloud){
      if(deviceKey(k))continue;
      const old=oldHashes.get(k),here=current.get(k);
      if(here===remote)continue;
      if(here===old&&delta.values.has(k))target.set(k,delta.values.get(k));
      else if(remote===old&&now.has(k))writes.push([k,now.get(k)]);
      else {status('Conflict','Review local and cloud versions of '+k+'. Neither was replaced.');return;}
    }
    for(const [k,v] of now)if(!cloud.has(k)&&!deviceKey(k))writes.push([k,v]);
    let revision=delta.revision;
    if(writes.length){
      await store(key,{revision:base.revision,hashes:oldHashes,pendingHashes:await fingerprints(writes)});
      assertCurrent(now);
      if(!enrolled(s))return;
      const ack=await exchange(s,revision,writes);
      revision=ack.revision;
      for(const [k,v] of await fingerprints(ack.values))cloud.set(k,v);
    }
    const incoming=!same(now,target);
    if(incoming){

      assertCurrent(now);
      if(!enrolled(s))return;
      await noteStore.replace([...now],[...target]);
      showPreferenceChange();
      arrival=true;
    }
    if(!enrolled(s))return;
    if(revision!==base.revision||base.intent||base.pendingHashes||!base.hashes)
      await store(key,{revision,hashes:cloud});
    if(!same(local(),target))status('Pending','More edits are waiting.');
    else status('Synced','Revision '+revision+'.'+(arrival?
      ' Cloud updates saved locally. Reload to refresh open forms.':''));
  }

  async function compare(first){
    preview=null;
    const s=await session();
    if(!s)throw Error('Sign in first.');
    const remote=first||await exchange(s);
    const here=local();
    const safety=await trackerBackup.encode([...here]);
    preview={here,remote,safety,owner:id(s)};
    drawPreview(preview);
    status('Review','Check all changes. Automatic sync is paused in this tab.');
  }

  async function approve(plan){
    if(plan!==preview||!plan.downloaded||!plan.verified.checked)return;
    const s=await session();
    if(!s||id(s)!==plan.owner)throw Error('Sign in and compare again.');
    const {here,remote}=plan;
    const proposed=new Map(remote.values),target=new Map(here);
    for(const [k,v] of here)if(!proposed.has(k))proposed.set(k,v);
    for(const [k,v] of remote.values){
      if(deviceKey(k))continue;
      if(!here.has(k)){target.set(k,v);continue;}
      if(here.get(k)===v)continue;
      const choice=plan.choices.get(k).value;
      if(!choice)throw Error('Choose a version for every difference.');
      if(choice==='local')proposed.set(k,here.get(k));else target.set(k,v);
    }
    if(!confirm('Close other tracker tabs before enabling sync. Approval can upload all local tracker records, including legacy data. Cloud changes can update this device. Continue?'))return;
    assertCurrent(here);
    const writes=changes(remote.values,proposed);
    if(writes.length)await exchange(s,remote.revision,writes);
    const verified=await exchange(s);
    if(verified.revision!==remote.revision+Number(!!writes.length)||!same(verified.values,proposed))
      throw Error('Conflict. Cloud verification failed. Review again.');
    assertCurrent(here);
    // A deliberate re-import supersedes the old baseline, even if the final
    // IndexedDB write fails. Never let the old baseline resume automatically.
    localStorage.removeItem(active);
    if(!same(here,target)){await noteStore.replace([...here],[...target]);showPreferenceChange();}
    await store(id(s),await baseline(verified.revision,verified.values));
    arrival=!same(here,target);
    localStorage.setItem(active,id(s));
    preview=null;
    status('Synced','Verified revision '+verified.revision+'. Reload to refresh open forms.');
  }

  function action(label,handler){
    const b=document.createElement('button');
    b.type='button';b.textContent=label;b.onclick=handler;
    return b;
  }
  function drawPreview(plan){
    plan.downloaded=false;
    const box=view.review;
    box.replaceChildren();
    const {here,remote}=plan;
    plan.choices=new Map();
    box.append(el('p','',['Cloud revision '+remote.revision+'. Review differences below. Sync keeps device settings and live timers local after the first upload.']));
    for(const key of new Set([...here.keys(),...remote.values.keys()])){
      const a=here.get(key),b=remote.values.get(key);
      if(a===b)continue;
      const both=a!==undefined&&b!==undefined&&!deviceKey(key);
      const direction=b===undefined?'Upload':deviceKey(key)?'Device only':a===undefined?'Add here':'Choose';
      const detail=el('details','',[el('summary','',[direction+' · '+key])]);
      for(const [label,value] of [['This device',a],['Cloud',b]]){
        if(value!==undefined)detail.append(el('b','',[label]),el('pre','',[value],
          {style:'white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto'}));
      }
      box.append(detail);
      if(both){
        const choice=el('select','',[],{'aria-label':'Choose '+key});
        choice.add(new Option('Choose a version',''));
        choice.add(new Option('Use this device','local'));
        choice.add(new Option('Use cloud','cloud'));
        box.append(choice);plan.choices.set(key,choice);
      }
    }
    const verified=el('input','',[],{type:'checkbox'});
    plan.verified=verified;
    const apply=action('Apply choices and enable sync',()=>run(()=>approve(plan)));
    apply.disabled=true;
    const refresh=()=>apply.disabled=!plan.downloaded||!verified.checked||
      [...plan.choices.values()].some(c=>!c.value);
    box.onchange=refresh;
    const safety=action('Download local safety copy',()=>{
      if(preview!==plan)return;
      try{assertCurrent(here);}catch(e){preview=null;status('Error',e.message);return;}
      trackerBackup.download(plan.safety,'pre-sync');
      plan.downloaded=true;refresh();
    });
    if(remote.values.size)box.append(action('Download cloud copy',async()=>{
      // Seal the revision from the preview rather than a fresh network read.
      try{trackerBackup.download(await trackerBackup.archive([...remote.values]),'cloud-'+remote.revision);}
      catch{status('Error','Could not prepare the cloud file.');}
    }));
    box.append(safety,el('label','',[verified,' I verified the backup and approve automatic sync.']),
      apply,action('Cancel review',()=>{preview=null;status('Pending','Review cancelled.');if(memory&&enrolled(memory))schedule();}));
  }

  async function disconnect(){
    scanCache.clear();
    const s=memory;
    localStorage.removeItem(active);
    preview=null;memory=null;
    await store('session',null);
    status('Offline','Disconnected. Local tracker records remain.');
    if(s)try{await request('/auth/v1/logout?scope=local',{},s.access);}
    catch{status('Offline','Signed out here. Remote revocation was not confirmed. Revoke via Supabase.');}
  }
  function panel(){
    const card=el('section','card',[el('h3','',['Private device sync'])],{id:'gate-cloud'});
    if(!configured){
      card.append(el('p','',['Local only. Cloud sync is unconfigured.']));
      return card;
    }
    const login=div('');
    const email=el('input','',[],{type:'email',autocomplete:'username'});
    const password=el('input','',[],{type:'password',autocomplete:'current-password'});
    const remember=el('input','',[],{type:'checkbox'});
    const submit=action('Sign in',()=>run(async()=>{
      const body={email:email.value.trim(),password:password.value};
      password.value='';
      if(!body.email||!body.password)throw Error('Enter the owner email and password.');
      const s=await authorize('password',body);
      const first=await exchange(s,0);
      s.temporary=!remember.checked;
      await store('session',s.temporary?null:s);
      memory=s;
      if(enrolled(s))await sync();else await compare(first);
    }));
    login.append(el('label','',['Owner email',email]),el('label','',['Password',password]),
      el('label','',[remember,' Remember on this trusted device']),submit);
    const compareButton=action('Compare versions',()=>run(()=>compare()));
    const check=action('Sync now',()=>run(sync));
    const signout=action('Disconnect',()=>run(disconnect));
    const actions=div('',[compareButton,check,signout]);
    const review=div('');
    view={status:el('p','',[],{role:'status'}),login,submit,actions,compare:compareButton,check,signout,review};
    const controls=div('sync-controls',[card.firstElementChild,view.status,login,actions]);
    const refreshUsage=action('Refresh',()=>loadUsage(true));
    refreshUsage.setAttribute('aria-label','Refresh database usage');
    const usagePanel=div('db-usage',[
      div('usage-ring',[],{'aria-hidden':'true'}),
      div('usage-details',[
        div('usage-amount',[],{role:'status'}),
        refreshUsage,
        div('usage-error',[],{role:'status'})
      ])
    ],{id:'db-usage',hidden:''});
    card.append(div('sync-overview',[controls,usagePanel]),review);
    status(state,message);
    if(preview)drawPreview(preview);
    return card;
  }
  function writeFailed(){
    if(!configured)return;
    localStorage.removeItem(active);
    preview=null;clearTimeout(timeout);
    status('Error','Local write failed. Sync paused. Check storage and compare both copies.');
  }
  function changed(k){
    if(!configured||!memory||!enrolled(memory)||preview||state==='Conflict'||deviceKey(k))return;
    status('Pending','Local changes queued.');
    if(!busy&&!failures)schedule(1800);
  }
  function start(){
    if(!configured)return;
    window.addEventListener('gate-notes-updated',()=>changed('g27_note_cards'));
    const wake=()=>{if(!document.hidden&&!preview&&state!=='Conflict')run(sync);};
    document.addEventListener('visibilitychange',wake);
    window.addEventListener('online',wake);
    window.addEventListener('storage',e=>{
      if(e.key===active||e.key===null){preview=null;status('Pending','Checking device authorization.');wake();}
      else if(e.key.startsWith('g27_'))changed(e.key);
    });
    wake();
  }
  function paintBadge(node){
    node.textContent=state+(arrival?' · New data, reload':'');
    node.title=message;
    node.dataset.signal=['Error','Conflict'].includes(state)?'red':state==='Synced'&&!arrival?'green':'amber';
  }
  function badge(){
    const node=el('span','',[],{id:'sync-badge',role:'status'});
    paintBadge(node);
    return node;
  }
  function showUsage(){
    drawUsage();
    if(configured&&memory&&!usageError)loadUsage();
  }
  return {panel,changed,start,badge,writeFailed,showUsage};
})();
