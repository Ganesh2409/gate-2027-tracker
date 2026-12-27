// IndexedDB stores one current value per note. Deletions sync as small null markers.
const noteStore=(()=>{
  const prefix='g27_card_v2_';
  const isNote=k=>/^g27_card_v2_(?:legacy_(?:id_|row_)[a-zA-Z0-9_-]+|[0-9a-f-]{36})$/.test(k);
  const pick=entries=>new Map(entries.filter(([k])=>isNote(k)));
  const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('gate-note-updates'):null;
  let db,version=0,values=new Map(),loaded=false;
  const equal=(a,b)=>a.size===b.size&&[...a].every(([k,v])=>b.get(k)===v);
  async function fingerprint(raw){
    const bytes=new TextEncoder().encode(JSON.stringify(raw));
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).join('.');
  }
  // Clear the legacy array only after its replacements are durable. If the tab
  // closes between stores, a receipt lets the next launch finish the same move.
  async function finishMove(receipt){
    const raw=localStorage.getItem('g27_note_cards');
    if(!receipt||!raw||raw==='[]')return;
    if(await fingerprint(raw)===receipt&&localStorage.getItem('g27_note_cards')===raw)
      localStorage.setItem('g27_note_cards','[]');
  }
  function reload(){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('notes');
      const store=tx.objectStore('notes');
      const keys=store.getAllKeys(),data=store.getAll();
      tx.onabort=()=>reject(tx.error);
      tx.oncomplete=async()=>{
        const rows=new Map(keys.result.map((k,i)=>[k,data.result[i]]));
        const receipt=rows.get('moving');
        rows.delete('moving');
        try{await finishMove(receipt)}catch(e){reject(e);return}
        if(receipt)db.transaction('notes','readwrite').objectStore('notes').delete('moving');
        version=rows.get('version')||0;
        rows.delete('version');values=rows;loaded=true;resolve();
      };
    });
  }
  const ready=new Promise((resolve,reject)=>{
    const open=indexedDB.open('gate-notes-v2',1);
    open.onupgradeneeded=()=>open.result.createObjectStore('notes');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{db=open.result;resolve(reload())};
  }).catch(()=>{loaded=false});
  if(channel)channel.onmessage=async()=>{
    await ready;
    if(!db)return;
    await reload();
    window.dispatchEvent(new Event('gate-notes-updated'));
  };
  function append(entries){
    if(!loaded)throw Error('Note storage unavailable. Reload before syncing.');
    for(const [k,v] of values){
      if(localStorage.getItem(k)!==null)throw Error('Duplicate note key. Review local storage.');
      entries.push([k,v]);
    }
  }
  // Guard the version inside the write transaction, including across browser tabs.
  async function replace(before,after){
    await ready;
    const old=pick(before),next=pick(after);
    if(!loaded||!equal(values,old))throw Error('Notes changed elsewhere. Reload before saving.');
    const local=rows=>rows.filter(([k])=>!isNote(k));
    if(equal(old,next))return trackerBackup.replace(before,after);
    const expected=version;
    const oldArray=new Map(before).get('g27_note_cards');
    const moving=oldArray&&oldArray!=='[]'&&new Map(after).get('g27_note_cards')==='[]';
    const receipt=moving?await fingerprint(oldArray):null;
    const from=local(before),to=local(after);
    if(moving)to.find(([key])=>key==='g27_note_cards')[1]=oldArray;
    await new Promise((resolve,reject)=>{
      const tx=db.transaction('notes','readwrite');
      const table=tx.objectStore('notes');
      const current=table.get('version');
      let error,applied=false;
      tx.onabort=()=>{
        if(applied){
          try{trackerBackup.replaceLocal(to,from)}
          catch{return reject(Error('Storage changed during rollback. Check the saved records.'))}
        }
        reject(error||Error('Note storage write failed.'));
      };
      tx.oncomplete=()=>{
        values=next;version=expected+1;
        if(moving){
          try{
            if(localStorage.getItem('g27_note_cards')!==oldArray)throw Error('Legacy notes changed. Reload to review.');
            localStorage.setItem('g27_note_cards','[]');
            db.transaction('notes','readwrite').objectStore('notes').delete('moving');
          }catch(e){reject(e);return}
        }
        channel?.postMessage(version);resolve();
      };
      current.onsuccess=()=>{
        try{
          if((current.result||0)!==expected)throw Error('Notes changed elsewhere. Reload before saving.');
          for(const [k,v] of next)if(old.get(k)!==v)table.put(v,k);
          for(const k of old.keys())if(!next.has(k))table.delete(k);
          table.put(expected+1,'version');
          if(receipt)table.put(receipt,'moving');
          trackerBackup.replaceLocal(from,to);applied=true;
        }catch(e){error=e;tx.abort()}
      };
    });
  }
  function read(){
    const raw=localStorage.getItem('g27_note_cards');
    const original=raw===null?[]:JSON.parse(raw);
    if(!Array.isArray(original))throw Error('Unknown legacy format');
    const rows=[];
    for(const [key,value] of values){
      if(value==='null')continue;
      const item=JSON.parse(value);
      if(!item?.note||typeof item.note!=='object'||Array.isArray(item.note)||!Number.isSafeInteger(item.order))throw Error('Invalid note');
      rows.push({...item,key});
    }
    rows.sort((a,b)=>b.order-a.order||a.key.localeCompare(b.key));
    // Derive keys before filtering so positional IDs stay stable.
    const counts=new Map(),byKey=new Map(rows.map(r=>[r.key,r.note]));
    for(const card of original)counts.set(card.id,(counts.get(card.id)||0)+1);
    const legacy=[],keys=[];
    let conflicts=0;
    original.forEach((card,i)=>{
      const id=card.id;
      const token=typeof id==='string'&&/^[a-zA-Z0-9_-]+$/.test(id)&&counts.get(id)===1?'id_'+id:'row_'+i;
      const key=prefix+'legacy_'+token;
      if(byKey.has(key)&&JSON.stringify(byKey.get(key))===JSON.stringify(card))return;
      if(values.has(key))conflicts++;
      keys.push(key);
      legacy.push(card);
    });
    return {cards:[...rows.map(r=>r.note),...legacy],rows,keys,conflicts,hasLegacy:original.length>0,raw,version};
  }
  async function save(source,next){
    const operation=async()=>{
      if(source.version!==version||source.raw!==localStorage.getItem('g27_note_cards'))throw Error('Notes changed. Reload before saving.');
      const before=trackerBackup.snapshot(),target=new Map(before);
      const {cards,rows,keys,conflicts,hasLegacy}=source;
      if(conflicts&&!confirm('Older notes overlap changed or deleted notes. Keep the older versions as separate notes and continue?'))throw Error('Save cancelled. No records changed.');
      const removed=next.length<cards.length?cards.findIndex((c,i)=>c!==next[i]):-1;
      const added=next.length>cards.length;
      if(added)target.set(prefix+crypto.randomUUID(),JSON.stringify({order:Date.now(),note:next[0]}));
      for(let i=0;i<cards.length;i++){
        const existing=rows[i];
        const note=next[i+Number(added)-Number(removed>=0&&i>removed)];
        if(existing&&i!==removed&&note===cards[i])continue;
        let key=existing?.key||keys[i-rows.length];
        if(!existing&&target.has(key)){
          if(i===removed)continue;
          key=prefix+crypto.randomUUID();
        }
        target.set(key,i===removed?'null':JSON.stringify({order:existing?.order??(rows.length-i),note}));
      }
      if(hasLegacy)target.set('g27_note_cards','[]');
      await replace(before,[...target]);
      gateCloud.changed('g27_note_cards');
    };
    if(navigator.locks)return navigator.locks.request('gate-tracker-sync',operation);
    return operation();
  }
  let dates=new Set(),datesVersion=-1;
  function studied(day){
    if(version!==datesVersion){
      try{dates=new Set(read().rows.map(row=>row.note.date));datesVersion=version}catch{return false}
    }
    return dates.has(day);
  }
  return {append,replace,read,save,ready,studied,get loaded(){return loaded},get version(){return version}};
})();
