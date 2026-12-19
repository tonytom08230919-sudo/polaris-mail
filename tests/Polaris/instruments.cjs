// Real skin controls in the self-contained tours. No IMAP, Google or external resources.
'use strict';
const pw = require('playwright');
const path = require('node:path');
const fs = require('node:fs');
const {pathToFileURL} = require('node:url');
const assert = require('node:assert/strict');
const engine = process.env.POLARIS_BROWSER || 'chrome';
const out = process.env.POLARIS_TEST_ROOT || path.resolve(__dirname,'../../temp/polaris-tests');
const html = name => pathToFileURL(path.resolve(__dirname,'../../'+name+'-交互体验.html')).href;
const errors = [];
fs.mkdirSync(out,{recursive:true});

async function check(browser,width) {
  const mobile = width < 500, touch = mobile && engine !== 'firefox';
  const page = await browser.newPage({viewport:{width,height:mobile?width===320?615:844:900},
    locale:'zh-CN',hasTouch:mobile,isMobile:touch,timezoneId:'Asia/Shanghai',acceptDownloads:true});
  const at = selector => page.locator(selector);
  const click = selector => touch ? at(selector).first().tap() : at(selector).first().click();
  const key = k => page.keyboard.press(k);
  const shot = async name => {
    await page.mouse.move(0,0);
    if(touch)await page.waitForTimeout(320);
    const suffix = (engine==='chrome'?'':'-'+engine)+(mobile?'-'+width:'');
    await page.screenshot({path:path.join(out,'pa-'+name+suffix+'.png'),animations:'disabled'});
  };
  async function fit(...selectors) {
    for(const selector of selectors) {
      const dims = await at(selector).first().evaluate(el => [el.clientWidth,el.scrollWidth]);
      assert(dims[0] && dims[0]+2 >= dims[1],selector+' overflow '+dims);
    }
  }
  page.setDefaultTimeout(engine==='webkit'?14000:8500);
  page.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('Network request');});
  page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180));});
  await page.route(/^https?:/i,r=>r.abort());
  try {
    await page.goto(html('北极星'));
    if(width===320)await page.evaluate(()=>document.documentElement.classList.add('dark-mode'));
    await fit('.pv-listbar');
    const unread = await at('.d-row.unread').count();
    if (!mobile) {
      // A larger native page can span several maps. Also simulate a background list refresh.
      await at('.d-row').first().evaluate(row=>{
        for(let i=0;i<17;i++)row.parentElement.append(row.cloneNode(true));
      });
      await click('.pv-orbit');
      await page.selectOption('.pv-map-select','1');
      await key('ArrowLeft');
      assert.equal(await at('.pv-ordinal').textContent(),'15 / 32');
      await key('ArrowRight');
      assert.equal(await at('.pv-ordinal').textContent(),'16 / 32');
      await page.selectOption('.pv-map-select','2');
      assert.equal(await at('.pv-point').count(),2);
      await at('.d-row').evaluateAll(rows=>rows.slice(15).forEach(row=>row.remove()));
      await click('.pv-orbit-open');
      assert(await at('.pv-orbit-open').isDisabled());
      await key('Escape');
      await at('.pv-orbit-dialog').waitFor({state:'detached'});
    }
    await click('.pv-orbit');
    assert.equal(await at('.pv-point').count(),15);
    await shot('orbit');
    await fit('.pv-orbit-panel','.pv-orbit-tabs','.pv-instrument-actions');
    await click('.pv-orbit-tab[value=unread]');
    assert.equal(await at('.pv-point').count(),unread);
    await click('.pv-orbit-tab[value=star]');
    assert.equal(await at('.pv-point').count(),await at('.d-flag[aria-pressed=true]').count());
    await click('.pv-orbit-tab[value=all]');
    await page.fill('.pv-orbit-search','不存在的发件人');
    assert(await at('.pv-orbit-open').isDisabled());
    await page.fill('.pv-orbit-search','沈知远');
    assert((await at('.pv-orbit-card').innerText()).includes('沈知远'));
    await page.fill('.pv-orbit-search','');
    await click('.pv-point');
    await key('ArrowRight');
    assert((await at('.pv-orbit-card').innerText()).includes('校准'));
    await key('ArrowLeft');
    assert.equal(await at('.d-row.unread').count(),unread);
    await click('.pv-orbit-open');
    assert.equal(await at('.d-row.unread').count(),unread-1);
    assert.match(await at('h2.subject').innerText(),/观测计划/);
    await click('.pv-focus');
    await fit('.pv-reader');
    await click('.pv-pace');
    const first = await at('.pv-phrase').textContent();
    await key('ArrowRight');
    assert.notEqual(await at('.pv-phrase').textContent(),first);
    await shot('pace');
    await fit('.pv-pace-panel','.pv-instrument-actions');
    await key('ArrowLeft');
    await page.selectOption('.pv-speed','550');
    await click('.pv-play');
    assert.equal(await at('.pv-play').getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>document.querySelector('.pv-pace-seek').value==='2');
    await click('.pv-play');
    assert.equal(await at('.pv-play').getAttribute('aria-pressed'),'false');
    await at('.pv-pace-seek').press('End');
    assert(await at('.pv-next').isDisabled());
    await key('Escape');
    await at('.pv-pace-dialog').waitFor({state:'detached'});
    assert(await at('.pv-reader').isVisible());
    if (!mobile) {
      await at('#messagebody .pre').evaluate(el=>{
        const range=document.createRange(), pos=el.textContent.indexOf('联合观测');
        range.setStart(el.firstChild,pos);
        range.setEnd(el.firstChild,pos+4);
        getSelection().removeAllRanges();
        getSelection().addRange(range);
      });
      await click('.pv-pace');
      assert.equal(await at('.pv-phrase').textContent(),'联合观测');
      assert(await at('.pv-play').isDisabled());
      await key('Escape');
      await at('.pv-pace-dialog').waitFor({state:'detached'});
      // Unicode and markup-like strings stay text, including unbroken lines.
      const text = '👩‍🚀'.repeat(120)+'e\u0301'.repeat(60)+'文'.repeat(242)+'<img src=x>😎';
      await at('#messagebody .pre').evaluate((el,s)=>{el.textContent=s;},text);
      await click('.pv-pace');
      const parts = await at('.pv-pace-panel').evaluate(el=>{
        const data=[el.querySelector('.pv-phrase').textContent], next=el.querySelector('.pv-next');
        while (!next.disabled && data.length<50) {next.click();data.push(el.querySelector('.pv-phrase').textContent);}
        return data;
      });
      assert.equal(parts.join(''),text);
      assert(parts.every(p=> !p.startsWith('\u0301') && !p.endsWith('\u200d')));
      assert.equal(await at('.pv-phrase img').count(),0);
      await key('Escape');
    }
    await click('.pv-exit');
    if (mobile && !(await at('#new').isVisible())) await click('.d-back');
    await click('#new');
    await page.fill('#composebody','测试已有正文');
    await click('#sample-file');
    await click('.pv-postmark');
    await page.fill('.pv-post-date','');
    assert(await at('.pv-add-post').isDisabled());
    await page.fill('.pv-post-date','2027-01-01');
    await page.selectOption('.pv-post-city','SHA');
    await page.fill('.pv-post-message','山河万里，见字如晤');
    await shot('stamp');
    await fit('.pv-post-panel','.pv-editions','.pv-post-fields','.pv-instrument-actions');
    for (let i=0;i<3;i++) {
      await at('.pv-edition').nth(i).click();
      assert.equal(await page.inputValue('.pv-post-date'),'2027-01-01');
      if(!mobile) {
        const [download]=await Promise.all([page.waitForEvent('download'),click('.pv-save-post')]);
        assert.equal(download.suggestedFilename(),'Polaris-VI-SHA-2027-01-01-0'+(i+1)+'.png');
        const png=fs.readFileSync(await download.path());
        assert.equal(png.subarray(1,4).toString(),'PNG');
        assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[1560,720]);
        fs.writeFileSync(path.join(out,'pa-art-'+(i+1)+'-'+engine+'.png'),png);
      }
    }
    await click('.pv-add-post');
    await at('.d-post-file').waitFor();
    assert.match(await at('.d-post-file').innerText(),/03.png/);
    assert.match(await at('#sample-file').innerText(),/移除/);
    assert.equal(await page.inputValue('#composebody'),'测试已有正文');
    await click('.d-post-file');
    await page.goto(html('多邮箱'));
    await click('.pa-entry[data-account=sample-1] .pa-open');
    await at('.pa-letter').first().waitFor();
    await fit('.pa-filters');
    await click('.pv-orbit');
    assert.equal(await at('.pv-point').count(),await at('.pa-letter').count());
    await click('.pv-orbit-open');
    await click('.pv-focus');
    await click('.pv-pace');
    assert((await at('.pv-phrase').innerText()).length);
    await click('.pv-close');
    await click('.pv-exit');
    await click('.pa-reply');
    await click('.pv-postmark');
    await click('.pv-add-post');
    await at('.pa-files .pa-file').waitFor();
    await click('.pa-switch');
    await click('.pa-pick[data-account=sample-2]');
    await at('.pa-letter').first().waitFor();
    await click('.pa-compose');
    assert.equal(await at('.pa-files .pa-file').count(),0);
    await click('.pa-switch');
    await click('.pa-pick[data-account=sample-1]');
    if(await at('.pa-nav-toggle').isVisible())await click('.pa-nav-toggle');
    await click('.pa-draft-link');
    assert.match(await at('.pa-files .pa-file').innerText(),/Polaris-VI/);
    if(!mobile) {
      await page.setInputFiles('.pa-upload input',Array.from({length:9},(_,i)=>({
        name:'example'+i+'.txt',mimeType:'text/plain',buffer:Buffer.from('example')
      })));
      await click('.pv-postmark');
      await click('.pv-add-post');
      await at('.pv-post-status:not(:empty)').waitFor();
      assert.equal(await at('.pa-files .pa-file').count(),10);
      await key('Escape');
    }
    assert(!await page.evaluate(()=>Object.values(localStorage).some(v=>/测试已有正文|山河万里|@gmail.example/.test(v))));
    console.log('PASS',engine,width,'chart, reader, studio & isolated drafts');
  } catch (err) {
    await shot('instruments-error');
    console.error(engine,width,await page.evaluate(()=>document.querySelector('dialog[open]')?.className));
    throw err;
  } finally {await page.close();}
}

(async()=>{
  const channel=['chrome','msedge'].includes(engine);
  const browser=await (channel?pw.chromium:pw[engine]).launch({headless:true,...(channel?{channel:engine,args:['--no-proxy-server','--disable-background-networking']}:{})});
  try {
    for(const width of [1440,390,320])await check(browser,width);
    assert.deepEqual(errors,[]);
  } finally {await browser.close();}
})().catch(e=>{console.error(e.stack?.slice(0,1600));process.exitCode=1;});
