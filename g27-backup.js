// The envelope is JSON. Each entry holds the original localStorage string.
const trackerBackup = (() => {
  const format = 'gate-2027/localStorage', version = 1;
  const object = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const records = v => Array.isArray(v) && v.every(object);
  const number = v => Number.isFinite(v) && v >= 0;
  const string = v => typeof v === 'string';
  const maps = 'topics dpps gaps subject_phase subj_last_touch studied revs rev_manual float_timer_pos'.split(' ');
  const lists = 'calendar_events pyq_scores notifs'.split(' ');

  function snapshot(localOnly=false) {
    const entries = [], seen = new Set();
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith('g27_')) continue;
      const raw = localStorage.getItem(key);
      if (raw === null || seen.has(key)) throw Error('Storage changed. Try again.');
      seen.add(key);
      entries.push([key, raw]);
    }
    if(!localOnly)noteStore.append(entries);
    return entries.sort(([a],[b]) => a < b ? -1 : a > b ? 1 : 0);
  }

  async function digest(data) {
    const bytes = new TextEncoder().encode(JSON.stringify(data));
    const hash = await crypto.subtle.digest('SHA-256', bytes);
    return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('');
  }

  async function archive(entries) {
    const data = {format, version, createdAt:new Date().toISOString(), entries};
    return JSON.stringify({...data, sha256:await digest(data)}, null, 2);
  }

  // A different tab can write while the checksum is being computed.
  async function encode(entries) {
    let changed = false;
    const observe = e => {
      if (e.storageArea === localStorage && (e.key === null || e.key.startsWith('g27_'))) changed = true;
    };
    window.addEventListener('storage',observe);
    try {
      const json = await archive(entries);
      if (changed || !matches(entries)) throw Error('Storage changed during backup. Close other tracker tabs and try again.');
      return json;
    } finally {
      window.removeEventListener('storage',observe);
    }
  }

  // Display hints only. A raw snapshot never depends on the current app schema.
  function validator(name) {
    if (['resources_v1','resource_links_v1'].includes(name)) return records;
    if (['note_cards','mistakes'].includes(name)) {
      const fields = name === 'note_cards' ? ['title','content','category'] : ['subject','mistake','reason','fix'];
      return v => records(v) && v.every(row => fields.every(k => row[k] == null || string(row[k])));
    }
    if (maps.includes(name) || /^(win|tile_done)_\d{4}-\d\d-\d\d$/.test(name)) return object;
    if (lists.includes(name) || /^custom_\d{4}-\d\d-\d\d$/.test(name)) return records;
    if (name === 'master_v1') return v => object(v) && object(v.subjects) &&
      Object.values(v.subjects).every(object) && ['Daily','Mocks','Errors'].every(k => records(v[k]));
    if (name === 'preferences') return v => object(v) &&
      ['weekdays','intervals','focus'].every(k => !(k in v) || Array.isArray(v[k])) &&
      ['weights','sessions','phases','lengths','tasks','gaps','extra'].every(k => !(k in v) || object(v[k])) &&
      Object.values(v.extra || {}).every(a => Array.isArray(a) && a.every(string));
    if (name === 'calendar_logs') return v => object(v) && Object.values(v).every(records);
    if (['tile_order','notif_times'].includes(name)) return Array.isArray;
    if (['sta','pst'].includes(name)) return v => v === null || number(v);
    if (['acc','ptot','daily_target','float_timer_opacity'].includes(name) || /^total_\d{4}-\d\d-\d\d$/.test(name)) return number;
    if (['dark','free_paused','pom_paused','notif_on'].includes(name) || /^nk_\d{4}-\d\d-\d\d_/.test(name)) return v => typeof v === 'boolean';
    if (['tab','timer_mode','elapsed_start','exam_session','last_active_day'].includes(name) || /^note_\d{4}-\d\d-\d\d$/.test(name)) return string;
  }

  async function decode(file) {
    let parsed;
    try {
      parsed = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
    } catch { throw Error('Cannot read this file as UTF-8 JSON.'); }
    if (!object(parsed) || parsed.format !== format || parsed.version !== version)
      throw Error('Unsupported backup format or version.');
    const {sha256, ...data} = parsed;
    if (!string(data.createdAt) || !Number.isFinite(Date.parse(data.createdAt)) ||
        !Array.isArray(data.entries) || !data.entries.length) throw Error('Empty or incomplete backup.');
    if (await digest(data) !== sha256) throw Error('Checksum mismatch. Use an intact backup.');
    const seen = new Set();
    for (const pair of data.entries) {
      if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(string) || !pair[0].startsWith('g27_'))
        throw Error('Invalid entry or unrelated storage key.');
      const [key] = pair;
      if (seen.has(key)) throw Error('Duplicate key ' + key);
      seen.add(key);
    }
    return data;
  }

  function displayWarnings(entries) {
    const warnings = [];
    for (const [key,raw] of entries) {
      const valid = validator(key.slice(4));
      if (!valid) continue;
      try { if (valid(JSON.parse(raw))) continue; } catch {}
      warnings.push(key);
    }
    return warnings;
  }

  function diff(before, after) {
    const old = new Map(before), next = new Map(after);
    const groups = {Added:[], Replaced:[], Removed:[], Unchanged:[]};
    for (const key of new Set([...old.keys(), ...next.keys()])) {
      const kind = !next.has(key) ? 'Removed' : !old.has(key) ? 'Added' :
        old.get(key) === next.get(key) ? 'Unchanged' : 'Replaced';
      groups[kind].push(key);
    }
    return groups;
  }

  function matches(entries,localOnly=false) {
    const values = new Map(snapshot(localOnly));
    return entries.length === values.size && entries.every(([key,raw]) => values.get(key) === raw);
  }

  function replace(before, after, first=[],localOnly=false) {
    const changes = diff(before, after);
    if (!matches(before,localOnly)) throw Error('Storage changed since preview. Select the file again.');
    const next = new Map(after), old = new Map(before), written = [];
    // Free space first. Undo in reverse order if a write or verification fails.
    const updates = [...changes.Replaced, ...changes.Added];
    const growth = key => next.get(key).length - (old.get(key)?.length || 0);
    // Timer commits must persist the study credit before touching clock state.
    const priority = k => first.includes(k) ? first.indexOf(k) : first.length;
    updates.sort((a,b) => priority(a) - priority(b) || growth(a) - growth(b));
    try {
      for (const key of [...changes.Removed, ...updates]) {
        if (localStorage.getItem(key) !== (old.get(key) ?? null)) throw Error();
        if (next.has(key)) localStorage.setItem(key,next.get(key));
        else localStorage.removeItem(key);
        written.push(key);
        if (localStorage.getItem(key) !== (next.get(key) ?? null)) throw Error();
      }
      if (!matches(after,localOnly)) throw Error();
    } catch {
      try {
        for (const key of written.reverse()) {
          if (localStorage.getItem(key) !== (next.get(key) ?? null)) continue;
          if (old.has(key)) localStorage.setItem(key,old.get(key));
          else localStorage.removeItem(key);
        }
        if (!matches(before,localOnly)) throw Error();
      } catch { throw Error('Rollback incomplete. Check other tabs and recover from the pre-restore file.'); }
      throw Error('Restore failed. Original storage verified. Check available space.');
    }
  }

  function download(json, label) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([json],{type:'application/json'}));
    a.download = 'GATE-2027-' + label + '-' + new Date().toISOString().replace(/:/g,'-') + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function panel() {
    const card = document.createElement('section');
    card.className = 'card';
    card.id = 'tracker-backup';
    card.innerHTML = `
      <h3>Local backup &amp; restore</h3>
      <p>Backups are unencrypted. Restore only files you trust.</p>
      <button type="button">Download backup</button>
      <label>Preview restore <input type="file" accept=".json,application/json"></label>
      <p role="status"></p>
      <details hidden><summary>Review storage keys</summary><pre style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details>
      <button type="button" hidden>Save current backup</button>
      <button type="button" class="primary" hidden>Restore snapshot</button>`;
    const [save, safety, restore] = card.querySelectorAll('button');
    const input = card.querySelector('input'), status = card.querySelector('[role=status]');
    const details = card.querySelector('details');
    let pending, generation = 0;
    function reset(message) {
      generation++;
      pending = null;
      details.hidden = safety.hidden = restore.hidden = true;
      status.textContent = message;
    }
    save.onclick = async () => {
      reset('Preparing backup…');
      const id = generation;
      try {
        const entries = snapshot();
        if (!entries.length) throw Error('No saved tracker records to export.');
        const json = await encode(entries);
        if (id !== generation) return;
        download(json,'backup');
        status.textContent = entries.length + ' keys exported. Check your downloads.';
      } catch (e) { if (id === generation) reset(e.message); }
    };
    input.onchange = async () => {
      const file = input.files[0];
      input.value = '';
      reset(file ? 'Validating…' : '');
      if (!file) return;
      const id = generation;
      try {
        const data = await decode(file);
        if (id !== generation) return;
        const before = snapshot(), groups = diff(before,data.entries);
        const rows = Object.entries(groups);
        status.textContent = 'Version ' + version + ' • ' + data.createdAt + ' • ' +
          rows.map(([name,keys]) => name + ' ' + keys.length).join(' · ') +
          '. Restore replaces all tracker data, including timers, and removes keys missing from the file.';
        details.querySelector('pre').textContent = rows.map(([name,keys]) => name + '\n' + keys.join('\n')).join('\n\n');
        details.hidden = false;
        if (data.entries.some(([key,raw]) => ['g27_sta','g27_pst'].includes(key) && Number(raw)>0))
          status.textContent += ' This file contains a running timer. Elapsed time includes time since its saved start.';
        if (!groups.Added.length && !groups.Removed.length && !groups.Replaced.length) return;
        const warnings = displayWarnings(data.entries);
        if (warnings.length) status.textContent += ' These keys will be preserved but may not display correctly: ' + warnings.join(', ');
        const backup = await encode(before);
        if (id !== generation) return;
        pending = {before, after:data.entries, backup};
        safety.hidden = !before.length;
        restore.hidden = !!before.length;
      } catch (e) { if (id === generation) reset(e.message); }
    };
    safety.onclick = () => {
      if (!pending || safety.hidden) return;
      try {
        if (!matches(pending.before)) throw Error('Storage changed since preview. Select the file again.');
        download(pending.backup,'pre-restore');
      } catch (e) { reset(e.message); return; }
      status.textContent += ' Verify the pre-restore download before continuing.';
      safety.hidden = true;
      restore.hidden = false;
    };
    restore.onclick = async () => {
      if (!pending || restore.hidden || !confirm('Close other tracker tabs and stop timers before restoring. Restore replaces this browser’s tracker records and reloads the page. Unsaved edits will be lost. Continue?')) return;
      try {
        const plan=pending;
        const apply=()=>{
          if(pending!==plan)throw Error('Preview changed. Select the file again.');
          // Disable enrollment before replacing records, including in recovery mode.
          localStorage.removeItem('gate-sync-active');
          return noteStore.replace(plan.before,plan.after);
        };
        if(navigator.locks&&localStorage.getItem('gate-sync-active'))
          await navigator.locks.request('gate-tracker-sync',apply);
        else await apply();
        // Keep the same file URL/storage area. Do not let startup write to the snapshot.
        location.hash = 'recovery';
        location.reload();
      } catch (e) { reset(e.message); }
    };
    return card;
  }
  function recovery() {
    const root = document.getElementById('root');
    root.className = 'main';
    const heading = document.createElement('h2');
    heading.textContent = 'Tracker recovery';
    const info = document.createElement('p');
    info.textContent = 'Tracker startup is paused. Download a copy here or restore your pre-restore file to undo. Opening the tracker resumes normal date and timer updates.';
    const open = document.createElement('button');
    open.textContent = 'Open tracker';
    open.onclick = () => { location.hash = ''; location.reload(); };
    root.append(heading,info,panel(),open);
    try {
      const warnings = displayWarnings(snapshot());
      if (warnings.length) {
        const warning = document.createElement('p');
        warning.textContent = 'Unrecognized values may prevent normal use. Keep a copy before opening. Affected keys: ' + warnings.join(', ');
        root.insertBefore(warning,open);
      }
    } catch (e) { info.textContent = e.message; }
  }
  return {panel,recovery,snapshot,encode,archive,download,replace,replaceLocal:(a,b)=>replace(a,b,[],true)};
})();
