/* Run offline. e.g. node tests/Polaris/demo.cjs chrome firefox webkit */
'use strict';
const playwright = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const {pathToFileURL} = require('node:url');
const fs = require('node:fs');
const file = path.resolve(__dirname,'../../北极星-交互体验.html');
const output = process.env.POLARIS_TEST_ROOT || path.resolve(__dirname,'../../temp/polaris-tests');
fs.mkdirSync(output,{recursive:true});
const report = (e, page, width, engine) =>
  page.screenshot({path:path.join(output,'demo-'+engine+'-'+width+'-'+e+'.png'),animations:'disabled'});

async function use(engine) {
  const system = ['chrome','msedge'].includes(engine);
  const browser = await playwright[system ? 'chromium' : engine].launch(
    system ? {channel:engine,headless:true,args:['--no-proxy-server','--disable-background-networking']} : {headless:true});
  const errors=[];
  async function review(width) {
    const p = await browser.newPage({timezoneId:'Asia/Shanghai',locale:'zh-CN',
      viewport:{width,height:width<500 ? 746 : 875}, colorScheme:'light'});
    const mobile = width<881;
    const shot = name => report(name,p,width,engine);
    p.setDefaultTimeout(engine === 'webkit' ? 13000 : 6000);
    p.on('pageerror',e=>errors.push(e.message));
    p.on('console',m=>{ if (m.type()==='error') errors.push(m.text().slice(0,180)); });
    p.on('request',r=>{if (/^https?:/.test(r.url())) errors.push('Network request');});
    // Windows WebKit's offline emulation rejects even file: navigation.
    // Abort every network request explicitly on all engines.
    await p.route(/^https?:/i, r => r.abort());
    if (engine !== 'webkit') await p.context().setOffline(true);
    await p.addInitScript(() => {
      Object.defineProperty(navigator,'clipboard',{get(){return undefined;}});
      Object.defineProperty(window,'localStorage',{get(){throw new Error('Denied');}});
    });
    const overflow = async selector => {
      const [w,total] = await p.locator(selector).first().evaluate(el=>[el.clientWidth,el.scrollWidth]);
      assert.ok(total <= w+1,selector+' overflow '+total+'/'+w);
    };
    const selectTime = async (zone,date,time) => {
      await p.selectOption('.pv-basis',zone);
      await p.fill('.pv-detail [type=date]',date);
      await p.fill('.pv-detail [type=time]',time);
      await p.click('.pv-apply');
    };
    try {
      await p.goto(pathToFileURL(file).href);
      await p.waitForSelector('.d-row');
      assert.equal(await p.locator('.d-row').count(),15);
      await p.click('#demo-notices');
      await p.waitForSelector('dialog.demo-notices[open]');
      assert.match(await p.textContent('dialog.demo-notices'), /CC BY-SA 3\.0/);
      await p.keyboard.press('Escape');
      await p.locator('dialog.demo-notices[open]').waitFor({state:'detached'});
      await overflow('.pv-listbar');
      await shot('inbox');
      await p.click('#theme');
      assert.equal(await p.locator('html.dark-mode').count(),1);
      await p.click('#theme');
      await p.click('#guide');
      await p.waitForSelector('dialog[open]');
      await p.keyboard.press('Escape');
      await p.waitForSelector('dialog',{state:'detached'});
      await p.click('.pv-globe');
      await p.waitForSelector('.pv-chart canvas');
      await overflow('.pv-desk');
      const cities = () => p.locator('.pv-city select').evaluateAll(options=>options.map(o=>o.value));
      assert.deepEqual(await cities(),['CGO','SHA','WUH','NYC','DAC','LAX']);
      await p.click('.pv-pause-map');
      assert.equal(await p.getAttribute('.pv-chart canvas','data-paused'),'true');
      await p.click('.pv-pause-map');
      await p.locator('.pv-station').nth(4).click();
      assert.match(await p.textContent('.pv-contacts'),/DAC/);
      await p.click('.pv-contacts');
      await p.waitForSelector('.pv-person');
      assert.match(await p.textContent('.pv-book-list'),/Nadia/);
      await p.locator('.pv-person').first().click();
      await p.selectOption('.pv-book select','CGO');
      await p.fill('.pv-book input[type=search]','chen');
      await p.locator('.pv-person').click();
      assert.equal(await p.locator('.pv-chosen-one').count(),2);
      await overflow('.pv-book');
      await shot('contacts');
      await p.keyboard.press('Escape');
      await p.waitForSelector('.pv-book-dialog',{state:'detached'});
      await p.click('[data-panel=group]');
      await p.locator('.pv-participant').nth(4).click();
      await p.click('.pv-use');
      assert.doesNotMatch(await p.inputValue('.pv-copy'),/达卡/);
      await p.click('.pv-all-cities');
      await p.click('[data-panel=adjust]');
      await selectTime('NYC','2027-03-14','02:30');
      assert.match(await p.locator('.pv-notice').textContent(), /跳过/);
      await selectTime('NYC','2027-11-07','01:30');
      assert.equal(await p.locator('.pv-fold').count(),2);
      await overflow('.pv-desk');
      await shot('fold');
      await p.locator('.pv-fold').last().click();
      assert.equal(await p.locator('.pv-utc b').textContent(),'06:30');
      await p.click('.pv-use');
      assert.match(await p.inputValue('.pv-copy'),/2027-11-07 06:30 UTC/);
      const slider = p.locator('.pv-tuner input');
      await slider.focus();
      await slider.press('Home');
      assert.equal(await p.locator('.pv-utc b').textContent(),'00:00');
      await slider.press('End');
      assert.equal(await p.locator('.pv-utc b').textContent(),'23:59');
      await p.click('.pv-live');
      const map=p.locator('.pv-chart canvas');
      const rect=await map.boundingBox();
      await map.click({position:{x:rect.width*(139.69+180)/360,y:rect.height*(84-35.69)/150}});
      await p.locator('.pv-switch button').first().click();
      assert.equal(await p.locator('.pv-city select').first().inputValue(),'TYO');
      await p.locator('.pv-city select').last().selectOption('TYO');
      const ids=await p.locator('.pv-city select').evaluateAll(a=>a.map(el=>el.value));
      assert.deepEqual(ids,['LAX','SHA','WUH','NYC','DAC','TYO']);
      await p.click('.pv-restore');
      assert.deepEqual(await cities(),['CGO','SHA','WUH','NYC','DAC','LAX']);
      await p.click('[data-panel=schedule]');
      await overflow('.pv-desk');
      await p.fill('[data-box=schedule] input','三地例会');
      await p.selectOption('[data-box=schedule] select','45');
      await p.click('.pv-use');
      assert.match(await p.inputValue('.pv-copy'),/三地例会\n时间　.*\n时长　45 分钟/);
      await p.click('[data-panel=schedule]');
      if (mobile) await p.click('.pv-close');
      await p.fill('#query','手册');
      assert.equal(await p.locator('.d-row').count(),1);
      await p.locator('.d-flag').click();
      await p.fill('#query','');
      await p.click('.pv-filter[value=flagged]');
      assert.equal(await p.locator('.d-row').count(),4);
      await p.locator('.d-mail').last().click();
      await p.click('.pv-focus');
      await p.click('.pv-more');
      await overflow('.pv-reader');
      await shot('focus');
      await p.keyboard.press('Escape');
      await p.waitForSelector('.pv-focus');
      await p.click('#answer');
      assert.match(await p.inputValue('#compose-subject'), /手册/);
      await p.fill('#composebody','请查看附件。');
      await p.click('.pv-check');
      assert.equal(await p.locator('.pv-attention').count(),1);
      await p.click('.pv-close');
      await p.click('#sample-file');
      await p.click('.pv-check');
      assert.equal(await p.locator('dialog[open] .pv-attention').count(),0);
      await p.keyboard.press('Escape');
      await p.click('.pv-stationery');
      await p.locator('.pv-preset').nth(1).click();
      await p.click('.pv-next');
      await p.keyboard.insertText('北岭例会');
      await p.click('.pv-next');
      await p.click('.pv-addtime');
      await p.click('[data-panel=adjust]');
      await selectTime('DAC','2027-07-01','16:00');
      await p.click('.pv-use');
      await p.waitForSelector('.pv-desk-dialog',{state:'detached'});
      assert.match(await p.inputValue('.pv-note'),/10:00 UTC/);
      await overflow('.pv-sheet');
      await p.click('.pv-commit');
      assert.match(await p.inputValue('#composebody'),/北岭例会/);
      assert.match(await p.inputValue('#composebody'),/请查看附件/);
      await shot('write');
      await p.click('.pv-undo');
      assert.equal(await p.inputValue('#composebody'),'请查看附件。');
      await p.click('.pv-time');
      await p.click('[data-panel=schedule]');
      await p.fill('[data-box=schedule] input','北岭例会');
      await p.click('.pv-use');
      assert.match(await p.inputValue('#composebody'), /北岭例会/);
      await p.click('#new');
      assert.equal(await p.inputValue('#composebody'),'');
      if (mobile) await p.click('.d-back'); else await p.click('#home');
      await p.locator('.d-mail').last().click();
      await p.click('#answer');
      assert.match(await p.inputValue('#composebody'),/北岭例会/);
      await p.reload();
      await p.click('#new');
      assert.equal(await p.inputValue('#composebody'),'');
      console.log(engine,width,'offline checks passed');
    } catch(err) {
      await shot('error');
      throw err;
    } finally { await p.close(); }
  }
  try {
    // WebKit on Windows throttles animation frames in background tabs.
    for (const width of [1440,390,320]) {
      try { await review(width); }
      catch (err) { errors.push(String(width)+' '+err.stack?.slice(0,650)); }
    }
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); }
}
(async()=>{
  for(const e of process.argv.slice(2).length ? process.argv.slice(2) : ['chrome']) await use(e);
})().catch(e=>{console.error(e.actual || e.message); process.exitCode=1;});
