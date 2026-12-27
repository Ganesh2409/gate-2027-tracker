const {chromium}=require('playwright-core');
const assert=require('node:assert/strict');
const url=require('node:url').pathToFileURL(require('node:path').resolve('gate2027.html')).href;
(async()=>{
 const b=await chromium.launch({channel:'chrome'});
 try{
  const p=await b.newPage();p.setDefaultTimeout(8000);
  await p.route(/^https?:/,r=>r.abort());
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  p.on('dialog',d=>d.type()==='prompt'?d.accept('https://example.org/'):d.accept());
  await p.goto(url);
  await p.getByRole('button',{name:'Notes',exact:true}).click();
  const body=p.locator('.ProseMirror');
  const tool=label=>p.locator('.rich-toolbar').getByLabel(label,{exact:true});
  const click=label=>tool(label).click();
  const menu=(label,value)=>tool(label).selectOption(value);
  const select=async value=>{
    await body.evaluate((el,text)=>{
      el.focus();
      const it=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      let node;
      while(node=it.nextNode()){
        const i=node.data.indexOf(text);
        if(i<0)continue;
        const range=new Range();
        range.setStart(node,i);range.setEnd(node,i+text.length);
        getSelection().removeAllRanges();getSelection().addRange(range);return;
      }
      throw Error('Missing '+text);
    },value);
    await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  };
  const paste=html=>body.evaluate((el,html)=>{
    el.focus();
    const data=new DataTransfer();data.setData('text/html',html);
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
  },html);
  await p.locator('.note-title-inp').fill('Formatted');
  await paste('<h1>Concept</h1><p>First Second Third Fourth Fifth</p><p>Bullets</p><p>Numbers</p><p>Tasks</p><p>Link</p><p><b>Paste</b><img src=x onerror="window.bad=1"><a href="javascript:alert(1)">unsafe</a></p>');
  for(const [i,v] of ['Yellow','Green','Blue','Pink','Orange'].entries()){
    const word=['First','Second','Third','Fourth','Fifth'][i];
    await select(word);await click('Highlight '+v);
  }
  await select('First');
  for(const key of ['b','i','u'])await p.keyboard.press('Control+'+key);
  await click('Strikethrough');
  await menu('Font','Georgia');await menu('Size','24px');
  await tool('Text color').evaluate(input=>{input.value='#af2030';input.dispatchEvent(new Event('input',{bubbles:true}))});
  await click('Align center');await click('Indent');await menu('Spacing','2');
  for(const [word,cmd] of [['Bullets','Bullets'],['Numbers','Numbered list'],['Tasks','Checklist'],['Link','Link (Ctrl+K)']]){
    await select(word);await click(cmd);
  }
  await body.locator('input[type=checkbox]').check();
  await select('Paste');await p.keyboard.press('End');await click('Insert divider');
  await click('Undo (Ctrl+Z)');await click('Redo (Ctrl+Y)');
  const saved=await p.evaluate(()=>NOTE_CONTENT);
  const check=async parent=>{
    for(const css of ['h1','strong em','u','s','span[style*="Georgia"]','span[style*="24px"]','span[style*="175, 32, 48"]','p[style*="center"][style*="line-height: 2"][data-indent="1"]','ul:not([data-type])','ol','li[data-checked="true"]','a[href="https://example.org/"]','hr']){
      assert.ok(await parent.locator(css).count(),css+' missing');
    }
    assert.equal(await parent.locator('mark').count(),5);
    assert.equal(await parent.locator('img,script,[onerror],a[href^=javascript]').count(),0);
  };
  await check(body);
  await p.locator('.note-save-btn').first().click();
  await p.locator('.note-card').waitFor();
  await p.reload();await p.locator('.note-card').waitFor();
  await check(p.locator('.note-card-body'));
  const read=()=>p.evaluate(()=>noteStore.read().cards);
  assert.deepEqual((await read())[0].content,saved);
  await p.locator('.note-card .note-edit').click();
  await check(body);
  await body.focus();await p.keyboard.press('Control+End');await p.keyboard.type('added');
  await p.locator('.note-save-btn').first().click();
  await p.getByText('Save Note',{exact:true}).waitFor();
  await p.reload();await p.locator('.note-card').waitFor();
  assert.equal((await read()).length,1);
  await check(p.locator('.note-card-body'));
  assert.match(await p.locator('.note-card-body').innerText(),/added/);
  assert.deepEqual(errors,[]);
  console.log('PASS structured styles, paste safety, checklist, lists, links, divider, undo/redo, exact reload and update');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
