/* node tests/Polaris/roundcube.cjs 1.7.7 [gate|desktop|mobile|writer|all]
 * Requires Playwright, Chrome and the isolated local fixture. No mail delivery.
 */
'use strict';
const {site} = require('./site.cjs');
const playwright = require('playwright');
const engine = process.env.POLARIS_BROWSER || 'chrome';
const path = require('node:path');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const version = process.argv[2] || '1.7.7', run = process.argv[3] || 'all';
const rows = '#messagelist tbody tr';
const art = name => '#taskmenu a.theme.' + name;
const content = '#messagecontframe';
const failures = [];
let browser, p, output;
async function shot(name) {
  await p.mouse.move(0, 0);
  if (['attachments','read','mobile-read'].includes(name)) {
    await p.locator('#messagestack .alert:visible').first().waitFor({state:'hidden', timeout:11000});
  }
  await p.waitForTimeout(260);
  await p.screenshot({path: path.join(output, name + '.png'), animations:'disabled'});
}
async function state() {
  await p.waitForFunction(() => !window.rcmail?.busy);
  await p.waitForTimeout(120);
}
async function open(url, mobile = false) {
  p = await browser.newPage({locale:'zh-CN', timezoneId:'Asia/Shanghai',
    viewport: mobile ? {width:390,height:844} : {width:1440,height:900},
    isMobile:mobile && engine !== 'firefox',hasTouch:mobile,colorScheme:'light',acceptDownloads:true});
  p.setDefaultTimeout(6000);
  p.on('pageerror',e=>{ failures.push(e.message); console.error('Script error',e.message); });
  p.on('response',r=>{ if (r.status() >= 400) failures.push('HTTP ' + r.status() + ' ' + new URL(r.url()).pathname); });
  p.on('dialog',async d=> { if (d.type()==='confirm') await d.accept(); else await d.dismiss(); });
  await p.route('**/*', route => {
    const {hostname,protocol,port} = new URL(route.request().url());
    if ((protocol === 'https:' || protocol === 'http:') && (hostname !== '127.0.0.1' || port !== new URL(url).port)) {
      failures.push('unexpected external request');
      return route.abort();
    }
    if (route.request().postData()?.includes('_action=send') || route.request().url().includes('_action=send')) {
      failures.push('unexpected delivery request');
      return route.abort();
    }
    return route.continue();
  });
  await p.goto(url);
  await p.fill('#rcmloginuser','lin@polaris.example');
  await p.fill('#rcmloginpwd','demo');
  await p.click('#rcmloginsubmit');
  await p.waitForSelector(rows);
  await p.waitForSelector('.pv-globe');
  await state();
  assert.equal(await p.locator(rows).count(),15);
}
async function expectCount(n) {
  await p.waitForFunction(([s,n]) => document.querySelectorAll(s).length === n && !window.rcmail.busy,[rows,n]);
}
async function setTime(date='2027-01-01', time='02:15') {
  await p.click('[data-panel=adjust]');
  await p.fill('.pv-detail input[type=date]',date);
  await p.fill('.pv-detail input[type=time]',time);
  await p.click('.pv-apply');
  await p.waitForSelector('.pv-planning');
}
async function desktop(url) {
  await open(url);
  await p.waitForSelector('.pv-surface canvas');
  await shot('inbox');
  await p.click(art('dark'));
  await p.waitForSelector('html.dark-mode .pv-surface canvas');
  await shot('inbox-dark');
  await p.click(art('light'));
  await p.waitForSelector('html:not(.dark-mode) .pv-desk');
  await p.click('.pv-globe');
  assert.equal(await p.locator('.pv-surface').count(),0);
  await p.click('.pv-globe');
  await setTime();
  const clocks = await p.locator('.pv-city strong').allTextContents();
  assert.deepEqual(clocks,['10:15','10:15','10:15','21:15','08:15','18:15']);
  assert.match(await p.locator('.pv-offset').last().textContent(),/12\/31/);
  await p.locator('.pv-city select').nth(1).selectOption('KTM');
  assert.equal(await p.locator('.pv-city strong').nth(1).textContent(),'08:00');
  await p.locator('.pv-city select').nth(1).selectOption('LON');
  await p.click('[data-panel=schedule]');
  await p.fill('.pv-detail input[type=text]', '跨站联合观测协调会');
  await p.selectOption('[data-box=schedule] select','60');
  await shot('schedule');
  const pending = p.waitForEvent('download');
  await p.click('.pv-export');
  const file = await pending;
  const ics = fs.readFileSync(await file.path(),'utf8');
  assert.match(ics,/DTSTART:20270101T021500Z\r\nDTEND:20270101T031500Z/);
  assert.match(ics,/SUMMARY:跨站联合观测协调会/);
  await p.click('[data-panel=schedule]');
  await p.click('.pv-live');
  await p.click('.pv-suggest');
  assert.match(await p.locator('.pv-notice').textContent(),/无重叠/);
  await p.click('.pv-live');
  console.log('desktop desk & calendar ok');
  for (const [index,n] of [[1,4],[2,3],[3,4],[0,15]]) {
    await p.locator('.pv-filter').nth(index).click();
    await expectCount(n);
    assert.equal(await p.locator('.pv-filter').nth(index).getAttribute('aria-pressed'),'true');
    if (index === 3) await shot('attachments');
  }
  await p.locator('.pv-filter').nth(1).click();
  await expectCount(4);
  await p.click('#mailboxlist li.sent a');
  await expectCount(0);
  assert.equal(await p.locator('.pv-filter[aria-pressed=true]').textContent(),'全部');
  await p.click('#mailboxlist li.inbox a');
  await expectCount(15);
  console.log('native filters & folder reset ok');
  await p.click('.pv-orbit');
  assert.equal(await p.locator('.pv-point').count(),15);
  assert.match(await p.locator('.pv-orbit-card').textContent(),/通知/);
  await p.click('.pv-orbit-tab[value=unread]');
  assert.equal(await p.locator('.pv-point').count(),4);
  assert.equal(await p.locator(rows+'.unread').count(),4);
  await p.click('.pv-orbit-tab[value=all]');
  await shot('orbit');
  await p.click('.pv-orbit-open');
  const frame=p.frameLocator(content);
  await frame.locator('.pv-focus').waitFor();
  await frame.locator('h2.subject').filter({hasText:'通知'}).waitFor();
  assert.equal(await p.locator('.pv-surface').count(),0);
  await shot('read');
  await p.click('.pv-globe');
  await p.waitForSelector('.pv-desk-dialog[open]');
  await p.keyboard.press('Escape');
  await p.waitForSelector('.pv-desk-dialog',{state:'detached'});
  await frame.locator('.pv-focus').click();
  await p.waitForSelector('#layout-content.pv-expanded');
  await frame.locator('.pv-more').click();
  assert.equal(await frame.locator('.pv-normal').textContent(),'125%');
  await shot('focus');
  await frame.locator('.pv-pace').click();
  await frame.locator('.pv-next').click();
  assert.equal(await frame.locator('.pv-pace-seek').inputValue(),'2');
  await shot('pace');
  await p.keyboard.press('Escape');
  await frame.locator('.pv-pace-dialog').waitFor({state:'detached'});
  assert(await frame.locator('.pv-reader').isVisible());
  await p.keyboard.press('Escape');
  assert.equal(await p.locator('.pv-expanded').count(),0);
  await p.locator(rows).last().click();
  await frame.locator('h2.subject').filter({hasText:'手册'}).waitFor();
  await frame.locator('.pv-focus').click();
  assert.equal(await frame.locator('.pv-normal').textContent(),'125%');
  await frame.locator('.frame-content').evaluate(node=>{node.scrollTop=250;});
  await p.waitForTimeout(80);
  const progress = await frame.locator('.pv-progress').evaluate(el=>el.style.transform);
  assert(!['','scaleX(0)'].includes(progress),progress);
  await frame.locator('.pv-exit').click();
  await p.click(art('dark'));
  await p.waitForSelector('html.dark-mode');
  await p.locator(rows).first().click();
  await frame.locator('h2.subject').filter({hasText:'通知'}).waitFor();
  await shot('read-dark');
  await p.click('#mailboxlist li.sent a');
  await p.waitForSelector('.pv-surface');
  assert.equal(await p.locator('#layout-menu[inert]').count(),0);
  console.log('reader, zoom, progress, Escape & restored desk ok');
  await p.close();
}
async function writer(url) {
  await open(url);
  await p.click('#taskmenu a.compose');
  await p.waitForSelector('.pv-writing');
  await state();
  await p.click('.pv-check');
  assert.equal(await p.locator('.pv-attention').count(),3);
  await p.keyboard.press('Escape');
  const cm = p.locator('#compose_to .recipient-input input:visible').first();
  await cm.fill('missions@polaris.example');
  await cm.press('Enter');
  await p.fill('#compose-subject','北岭站冬季联合观测值班安排');
  const field = p.locator('#composebody');
  const draft = '任务协调处：\n\n北岭站已确认首夜观测窗口。12 月 23 日 20 时至次日 2 时，由我和沈知远值班。\n\n我们将在开机前一小时完成天线指向校准，并与南十字站核对交接时间。\n\n林澈\n北岭观测站';
  await field.fill(draft);
  await shot('compose');
  await p.click('.pv-check');
  assert.equal(await p.locator('.pv-attention').count(),0);
  await p.keyboard.press('Escape');
  await field.fill('前文　后文');
  await field.evaluate(el=>el.setSelectionRange(0,2));
  await p.click('.pv-time');
  await setTime('2027-07-01','02:15');
  await p.click('.pv-use');
  assert.equal(await field.inputValue(),'前文2027-07-01 02:15 UTC（郑州 07-01 10:15，上海 07-01 10:15，武汉 07-01 10:15，纽约 06-30 22:15，达卡 07-01 08:15，洛杉矶 06-30 19:15）　后文');
  await p.click('.pv-undo');
  assert.equal(await field.inputValue(),'前文　后文');
  await p.click('.pv-time');
  await setTime();
  await p.click('[data-panel=schedule]');
  await p.fill('[data-box=schedule] input','联合观测通报会');
  await p.selectOption('[data-box=schedule] select','45');
  await p.click('.pv-use');
  assert.match(await field.inputValue(),/联合观测通报会\n时间　2027-01-01 02:15 UTC/);
  assert.match(await field.inputValue(),/时长　45 分钟/);
  await p.click('.pv-undo');
  assert.equal(await field.inputValue(),'前文　后文');
  await p.fill('#compose-subject','冬季联合观测协调会');
  await field.fill('林澈\n北岭观测站');
  await field.evaluate(el=>el.setSelectionRange(0,0));
  await p.click('.pv-stationery');
  await p.locator('.pv-preset').nth(1).click();
  const note = p.locator('.pv-note');
  await p.click('.pv-next');
  await p.keyboard.insertText('冬季联合观测协调会');
  await p.click('.pv-next');
  await p.click('.pv-addtime');
  await setTime('2027-01-01','02:15');
  await p.click('.pv-use');
  assert.match(await note.inputValue(),/冬季联合观测协调会/);
  assert.match(await note.inputValue(),/02:15 UTC/);
  assert.doesNotMatch(await note.inputValue(),/〔会议时间〕/);
  await p.locator('.pv-preset').last().click();
  await p.locator('.pv-preset').nth(1).click();
  assert.match(await note.inputValue(),/冬季联合观测协调会/);
  await shot('stationery');
  await p.click('.pv-commit');
  assert.match(await field.inputValue(),/冬季联合观测协调会/);
  assert.match(await field.inputValue(),/林澈\n北岭观测站$/);
  await p.fill('#compose-subject','北岭站冬季联合观测值班安排');
  await field.fill('各位同事：\n\n北岭站首夜观测值班表见附件。请于〔截止时间〕前确认。\n\n林澈');
  await p.click('.pv-check');
  assert.equal(await p.locator('.pv-attention').count(),2);
  await shot('check');
  await p.keyboard.press('Escape');
  console.log('plain insert, draft preservation, stationery & local check ok');
  const saved = await field.inputValue();
  await p.click('.pv-postmark');
  await p.locator('.pv-edition').last().click();
  await p.fill('.pv-post-date','2027-01-01');
  await shot('postmark');
  await p.click('.pv-add-post');
  await p.waitForFunction(()=>Object.values(rcmail.env.attachments||{}).some(a=>a.complete && /2027-01-01-03\.png$/.test(a.name)));
  assert.equal(await field.inputValue(),saved);
  await p.click('.pv-check');
  assert.equal(await p.locator('.pv-attention').count(),1);
  await p.keyboard.press('Escape');
  console.log('native PNG upload & draft preservation ok');
  await field.fill(draft);
  await p.click('#composebodycontainer .mce-i-html');
  const rich=p.frameLocator('#composebody_ifr').locator('body');
  await rich.waitFor();
  await p.waitForFunction(()=>window.rcmail?.editor?.editor?.initialized);
  if (version === '1.7.7') {
    const guard = await p.evaluate(() => {
      const ed = rcmail.editor.editor;
      const draft = ed.getContent();
      ed.setContent('<p><strong>mail</strong><iframe></iframe><object></object><embed></p>');
      const html = ed.getContent();
      ed.setContent(draft);
      return {html, media:!!ed.plugins.media,
        policy:ed.getDoc().querySelector('meta[http-equiv="Content-Security-Policy" i]')?.content};
    });
    assert.equal(guard.media, false);
    assert.match(guard.policy, /object-src 'none'; frame-src 'none'/);
    assert.match(guard.html, /<strong>mail<\/strong>/);
    assert.doesNotMatch(guard.html, /<(?:iframe|object|embed)\b/i);
  }
  await rich.click();
  await p.keyboard.press('Control+End');
  await p.keyboard.press('Enter');
  await p.click('.pv-time');
  await setTime();
  await p.click('.pv-use');
  await p.waitForTimeout(120);
  assert.match(await rich.innerText(),/02:15 UTC/);
  assert.match(await rich.innerText(),/天线指向校准/);
  await shot('compose-rich');
  await p.click('.pv-stationery');
  await note.fill('第一行 & <b>保留符号</b>\n第二行');
  await p.click('.pv-commit');
  assert.match(await rich.innerText(),/<b>保留符号<\/b>/);
  assert.equal(await rich.locator('b').count(),0);
  await p.click('.pv-check');
  assert.equal(await p.locator('.pv-attention').count(),0);
  await p.keyboard.press('Escape');
  console.log('TinyMCE insert & literal text ok');
  await p.close();
}
async function mobile(url) {
  await open(url,true);
  const tap = selector => p.locator(selector).first().tap();
  await shot('mobile');
  await tap('.pv-globe');
  await p.waitForSelector('.pv-desk-dialog[open]');
  await shot('mobile-desk');
  await p.locator('.pv-city select').last().selectOption('AKL');
  await setTime();
  assert.equal(await p.locator('.pv-city strong').last().textContent(),'15:15');
  await tap('.pv-close');
  await p.waitForSelector('.pv-desk-dialog',{state:'detached'});
  await tap('.pv-filter[value=FLAGGED]');
  await expectCount(3);
  await tap('.pv-filter[value=ALL]');
  await expectCount(15);
  await tap('.pv-orbit');
  await shot('mobile-orbit');
  await tap('.pv-orbit-open');
  const f=p.frameLocator(content);
  await f.locator('.pv-focus').waitFor();
  await p.waitForTimeout(300);
  await shot('mobile-read');
  await f.locator('.pv-focus').tap();
  await f.locator('.pv-more').tap();
  await shot('mobile-focus');
  await f.locator('.pv-exit').tap();
  await tap('#layout-content > .header .back-list-button');
  await p.waitForTimeout(400);
  await tap('#messagelist-header .task-menu-button');
  await p.waitForTimeout(320);
  await shot('mobile-menu');
  await tap('#taskmenu a.compose');
  await p.waitForSelector('.pv-writing');
  const mobileTo = p.locator('#compose_to .recipient-input input:visible').first();
  await mobileTo.fill('missions@polaris.example');
  await mobileTo.press('Enter');
  await p.fill('#compose-subject','北岭站夜间值班交接');
  await shot('mobile-compose');
  await tap('.pv-stationery');
  await p.locator('.pv-preset').nth(2).tap();
  await shot('mobile-paper');
  await tap('.pv-commit');
  assert.match(await p.locator('#composebody').inputValue(), /交接时间/);
  await tap('.pv-time');
  assert.equal(await p.locator('.pv-city select').last().inputValue(),'AKL');
  await tap('.pv-suggest');
  await tap('.pv-use');
  assert.match(await p.locator('#composebody').inputValue(), /奥克兰/);
  await tap('.pv-check');
  await shot('mobile-check');
  assert.equal(await p.locator('.pv-attention').count(),1);
  await tap('.pv-close');
  await p.close();
  console.log('mobile navigation, reader, stationery, check & clocks ok');
}
async function gate(url) {
  p = await browser.newPage({viewport:{width:1440,height:900},locale:'zh-CN',timezoneId:'Asia/Shanghai',colorScheme:'light'});
  p.setDefaultTimeout(8000);
  p.on('pageerror',e=>failures.push(e.message));
  await p.goto(url);
  await p.waitForSelector('.pv-clock time');
  await p.waitForSelector('.pv-reveal');
  assert.match(await p.locator('link[rel~="icon"]').first().getAttribute('href'), /\/images\/favicon\.svg(?:\?|$)/);
  await p.locator('.pv-wordmark #logo').evaluate(img => img.decode());
  assert.match(await p.locator('.pv-wordmark #logo').getAttribute('src'), /\/images\/polaris\.svg(?:\?|$)/);
  await shot('login');
  await p.click('.pv-clock');
  assert.equal(await p.locator('.pv-clock span').textContent(),'本地');
  assert.equal(await p.locator('.pv-clock time').evaluate(el=>new Date(el.dateTime).toTimeString().slice(0,8)===el.textContent),true);
  await p.click('.pv-clock');
  assert.equal(await p.locator('.pv-clock span').textContent(),'UTC');
  await p.focus('#rcmloginpwd');
  await p.evaluate(()=>{
    const field=document.getElementById('rcmloginpwd');
    const key=new KeyboardEvent('keyup',{key:'A',modifierCapsLock:true});
    // Exercise presentation without changing the physical keyboard.
    Object.defineProperty(key,'getModifierState',{value:n=>n==='CapsLock'});
    field.dispatchEvent(key);
  });
  assert.match(await p.locator('.pv-caps').textContent(), /大写锁定/);
  await p.click('.pv-reveal');
  assert.equal(await p.locator('#rcmloginpwd').getAttribute('type'),'text');
  assert.equal(await p.locator('.pv-caps').textContent(),'');
  await p.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  assert.equal(await p.locator('#rcmloginpwd').getAttribute('type'),'password');
  await p.click(art('dark'));
  await p.waitForSelector('html.dark-mode');
  await shot('login-dark');
  await p.click(art('light'));
  for (const [name,width,height] of [['login-phone',390,844],['login-tablet',820,1180]]) {
    await p.setViewportSize({width,height});
    await shot(name);
    assert.ok(await p.locator('body').evaluate(el=>el.scrollWidth<=window.innerWidth));
  }
  await p.close();
  console.log('clock switch, login layout, simulated Caps Lock & pagehide ok');
}
site(version, async (url,v,temp) => {
  output = path.join(temp, 'shots-'+v+(engine === 'chrome' ? '' : '-' + engine));
  fs.mkdirSync(output,{recursive:true});
  const system = ['chrome','msedge'].includes(engine);
  browser = await playwright[system ? 'chromium' : engine].launch(
    system ? {channel:engine,headless:true,args:['--no-proxy-server','--disable-background-networking']} : {headless:true});
  try {
    if (['all','gate'].includes(run)) await gate(url);
    if (['all','desktop'].includes(run)) await desktop(url);
    if (['all','writer'].includes(run)) await writer(url);
    if (['all','mobile'].includes(run)) await mobile(url);
    assert.deepEqual(failures,[]);
    console.log('PASS',v,engine,run);
  } catch (err) {
    if (p && !p.isClosed()) {
      await shot('error');
      console.log('State:',await p.evaluate(()=>({
        task:rcmail.env.task,action:rcmail.env.action,rows:document.querySelectorAll('#messagelist tbody tr').length,
        filter: document.getElementById('searchfilter')?.value, opened:document.querySelector('dialog[open]')?.className,
        messages:document.querySelector('#messagestack')?.innerText?.slice(0,150)
      })));
    }
    console.error('Failures',failures);
    throw err;
  } finally { await browser.close(); }
}).catch(err=>{console.error(err.stack?.slice(0,1600));process.exitCode=1;});
