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
  p.on('dialog',d=>d.type()==='prompt'?
    d.accept(d.message().startsWith('Fraction ')?d.defaultValue():'https://example.org/'):d.accept());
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
  await paste('<h1>Concept</h1><p>First Second</p><p>Bullets</p><p>Numbers</p><p>Tasks</p><p>Link</p><p>S = n(n+1)(2n+1)/6</p><p><b>Paste</b><img src=x onerror="window.bad=1"><a href="javascript:alert(1)">unsafe</a></p>');
  assert.equal(await p.locator('.rich-toolbar .marker').count(),2);
  for(const [word,v] of [['First','Green'],['Second','Pink']]){
    await select(word);await click('Highlight '+v);
  }
  await select('n(n+1)(2n+1)/6');
  await click('Insert or edit fraction');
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
  await select('Paste');
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  await paste('<h2>Counting Squares</h2><ul><li>S = <span class="katex"><span class="katex-mathml"><math><semantics><mfrac><mrow><mi>n</mi><mo>+</mo><mn>1</mn></mrow><mn>6</mn></mfrac><annotation encoding="application/x-tex">duplicate tex</annotation></semantics></math></span><span class="katex-html">duplicate visual</span></span></li></ul>');
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  await body.evaluate(el=>{
    const data=new DataTransfer();
    const slash=String.fromCharCode(92);
    data.setData('text/plain','## Counting Triangles\n\n- **Upward**: '+slash+'(U='+slash+'frac{n(n+1)(n+2)}{6}'+slash+')');
    el.dispatchEvent(new ClipboardEvent('paste',{bubbles:true,cancelable:true,clipboardData:data}));
  });
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  await paste(String.raw`<h2>Copied Writing card</h2><ul>
    <li><p><strong>n × n grid:</strong><br>[<br>S=\frac{n(n+1)(2n+1)}{6}<br>]</p></li>
    <li><p><strong>m × n grid:</strong></p><p>[</p><p>S=mn+(m-1)(n-1)+\cdots</p><p>]</p><p>Continue until one factor becomes zero.</p></li>
    <li><p>[<br>R_{\text{non-square}}=R-S<br>]</p></li>
    <li><p>[<br>A,H,I,M,O,T,U,V,W,X,Y<br>]</p></li>
    <li><p>[<br>\text{Mirror Time}=11:60-\text{Actual Time}<br>]</p></li>
  </ul><p>[<br>ordinary bracketed text<br>]</p>`);
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  await paste(String.raw`<pre><code>## Algebraic Identities

- **Square of sum:**
  $$
  (a+b)^2=a^2+2ab+b^2
  $$

**1. Counting Squares**

- n × n grid: \\(S=\frac{n(n+1)(2n+1)}6\\)

**2. Counting Rectangles**

- \\(R=\frac{m(m+1)n(n+1)}4\\)
- \(P(A\cup B)=P(A)+P(B)-P(A\cap B)\)
- \(\binom{n}{r}\)
</code></pre>`);
  await select('Paste');await p.keyboard.press('End');await click('Insert divider');
  await click('Undo (Ctrl+Z)');await click('Redo (Ctrl+Y)');
  const saved=await p.evaluate(()=>NOTE_CONTENT);
  const check=async parent=>{
    for(const css of ['h1','strong em','u','s','span[style*="Georgia"]','span[style*="24px"]','span[style*="175, 32, 48"]','p[style*="center"][style*="line-height: 2"][data-indent="1"]','ul:not([data-type])','ol','li[data-checked="true"]','a[href="https://example.org/"]','hr']){
      assert.ok(await parent.locator(css).count(),css+' missing');
    }
    assert.equal(await parent.locator('mark[data-color="#e0f5e5"],mark[data-color="#fbe2ed"]').count(),2);
    const colors=dark=>parent.locator('mark').evaluateAll((marks,dark)=>{
      const previous=document.body.classList.contains('dk');
      document.body.classList.toggle('dk',dark);
      try{
        return marks.map(mark=>[getComputedStyle(mark).backgroundColor,getComputedStyle(mark).color]);
      }finally{document.body.classList.toggle('dk',previous)}
    },dark);
    assert.deepEqual(await colors(true),[
      ['rgb(40, 87, 66)','rgb(255, 255, 255)'],['rgb(105, 58, 83)','rgb(255, 255, 255)']
    ]);
    assert.deepEqual(await colors(false),[
      ['rgb(224, 245, 229)','rgb(32, 37, 43)'],['rgb(251, 226, 237)','rgb(32, 37, 43)']
    ]);
    assert.deepEqual(await parent.locator('.note-fraction > span').allTextContents(),['n(n+1)(2n+1)','6']);
    assert.equal(await parent.locator('math mfrac').count(),6);
    assert.deepEqual((await parent.locator('math mtext').allTextContents()).map(text=>text.replace(/\u00a0/g,' ')),
      ['non-square','A, H, I, M, O, T, U, V, W, X, Y','Mirror Time','Actual Time']);
    assert.equal(await parent.locator('math msub').count(),1);
    assert.ok((await parent.locator('math mn').allTextContents()).includes('60'));
    assert.deepEqual(await parent.locator('h2').allTextContents(),['Counting Squares','Counting Triangles','Copied Writing card','Algebraic Identities']);
    assert.equal(await parent.locator('pre').count(),0);
    assert.ok((await parent.locator('math mo').allTextContents()).includes('∪'));
    assert.equal(await parent.locator('math mfrac[linethickness="0px"],math mfrac[linethickness="0"]').count(),1);
    assert.equal(await parent.getByText('1. Counting Squares',{exact:true}).locator('xpath=self::strong').count(),1);
    const writing=parent.locator('li').filter({hasText:'m × n grid:'});
    assert.equal(await writing.locator('math').count(),1);
    assert.match(await writing.innerText(),/Continue until one factor becomes zero/);
    assert.match(await parent.innerText(),/ordinary bracketed text/);
    assert.doesNotMatch(await parent.innerText(),/\\(?:frac|cdots|text)/);
    assert.doesNotMatch(await parent.innerText(),/duplicate tex|duplicate visual/);
    assert.equal(await parent.locator('img:not(.ProseMirror-separator),script,[onerror],a[href^=javascript]').count(),0);
  };
  await check(body);
  await p.locator('.note-save-btn').first().click();
  await p.locator('.note-group summary').filter({hasText:'General'}).waitFor();
  const general=p.locator('.note-group summary').filter({hasText:'General'});
  await p.reload();await general.click();
  assert.equal(await p.locator('.note-card-body').count(),0);
  const tile=p.locator('.note-card').filter({hasText:'Formatted'});
  await tile.click();
  await check(p.locator('.note-card-body'));
  await p.keyboard.press('Escape');
  assert.equal(await p.getByRole('dialog').count(),0);
  assert.equal(await tile.evaluate(button=>button===document.activeElement),true);
  await p.keyboard.press('Enter');
  const read=()=>p.evaluate(()=>noteStore.read().cards);
  assert.deepEqual((await read())[0].content,saved);
  await p.getByRole('dialog').getByRole('button',{name:'Edit',exact:true}).click();
  await check(body);
  await body.focus();await p.keyboard.press('Control+End');await p.keyboard.type('added');
  await p.locator('.note-save-btn').first().click();
  await p.getByText('Save Note',{exact:true}).waitFor();
  await p.reload();await general.click();
  assert.equal((await read()).length,1);
  await tile.click();
  await check(p.locator('.note-card-body'));
  assert.match(await p.locator('.note-card-body').innerText(),/added/);
  assert.deepEqual(errors,[]);
  console.log('PASS structured styles, paste safety, checklist, lists, links, divider, undo/redo, exact reload and update');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
