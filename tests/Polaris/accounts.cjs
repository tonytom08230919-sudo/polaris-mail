// Browser tests use an isolated Roundcube, an IMAP fixture and an in-process Guzzle handler.
// They use synthetic addresses and never contact Google or deliver mail.
'use strict';
const {site} = require('./site.cjs');
const playwright = require('playwright');
const engine = process.env.POLARIS_BROWSER || 'chrome';
const fs = require('node:fs'), path = require('node:path');
const {execFileSync} = require('node:child_process');
const assert = require('node:assert/strict');
const [version = '1.7.7', run = 'api'] = process.argv.slice(2);
const failures = [];
let browser, url, temp, fixture;
const state = () => JSON.parse(fs.readFileSync(fixture.mock,'utf8'));
const set = data => fs.writeFileSync(fixture.mock, JSON.stringify({...state(),...data}));
async function open(user = 'lin', mobile = false) {
  const context = await browser.newContext({
    viewport: mobile ? {width:390, height:844} : {width:1440,height:900},
    isMobile:mobile && engine !== 'firefox',hasTouch:mobile,locale:'zh-CN',
    timezoneId:'Asia/Shanghai',colorScheme:'light',acceptDownloads:true
  });
  context.setDefaultTimeout(8500);
  context.on('page',page=>page.on('pageerror',e=>{failures.push(e.message);console.error(e.message)}));
  const p=await context.newPage();
  await context.route('**/*',route=>{
    const r = new URL(route.request().url());
    if (r.origin !== new URL(url).origin || r.searchParams.get('_action') === 'send') {
      failures.push('unexpected external request or native send ' + r.pathname);
      return route.abort();
    }
    return route.continue();
  });
  await p.goto(url);
  await p.fill('#rcmloginuser',user+'@polaris.example');
  await p.fill('#rcmloginpwd','demo');
  await p.click('#rcmloginsubmit');
  await p.waitForSelector('#messagelist tbody tr');
  return p;
}
async function env(p) {
  const result = await p.evaluate(()=>({...rcmail.env.polaris_accounts, token:rcmail.env.request_token}));
  assert(result.api && result.token,'missing plugin env');
  return Object.fromEntries(Object.entries(result).map(([k,v])=>[k,k==='token'?v:new URL(v,p.url()).href]));
}
async function post(p, op, fields = {}, file) {
  const e = await env(p);
  const form = {_token:e.token,op, ...fields};
  const send = file ? {multipart:{...form, 'files[]':file}} : {form};
  const res = await p.request.post(e.api,{...send,maxRedirects:0});
  if (op === 'download' && res.status() === 200) return res;
  const raw = await res.text();
  if (!raw.trim().startsWith('{')) throw Error('Invalid reply ' + res.status() + ' ' + op + ': ' + raw.slice(0,150));
  assert.doesNotMatch(raw,/test-(access|refresh)-|client_secret|test-only/);
  const data = JSON.parse(raw);
  return data.ok ? data.data : {problem:data.error,status:res.status()};
}
async function begin(p,id='') {
  const e = await env(p);
  const auth = await p.request.post(e.authorize,{form:{_token:e.token,account:id},maxRedirects:0});
  assert.equal(auth.status(),303,'authorize');
  const google = new URL(auth.headers().location, url);
  assert.equal(google.origin,'https://accounts.google.com');
  assert.equal(google.searchParams.get('code_challenge_method'),'S256');
  assert(google.searchParams.get('scope').includes('gmail.modify'));
  assert.equal(google.searchParams.get('access_type'),'offline');
  assert.equal(google.searchParams.get('redirect_uri'),url+'?_task=polaris&_action=callback');
  return google.searchParams;
}
async function finish(p, params, who) {
  const callback = new URL(params.get('redirect_uri'));
  callback.searchParams.set('state',params.get('state'));
  if (who) callback.searchParams.set('code',who);
  else callback.searchParams.set('error','access_denied');
  let r = await p.request.get(callback.href,{maxRedirects:0});
  let dest = new URL(r.headers().location || '',url);
  if (dest.searchParams.get('_action')==='callback') {
    r = await p.request.get(dest.href,{maxRedirects:0});
    dest = new URL(r.headers().location || '',url);
  }
  assert.equal(r.status(),303,'callback');
  assert.equal(dest.searchParams.get('_action'),'index');
  assert.equal(dest.searchParams.has('code'),false);
  assert.equal(dest.searchParams.has('state'),false);
  return dest.hash.slice(1);
}
async function link(p, who, id='') {
  const params = await begin(p,id);
  const result = await finish(p,params,who);
  assert.match(result,/^[a-f0-9]{32}$/);
  assert.equal(state().pkce,params.get('code_challenge'));
  return result;
}
async function notice(p) {
  const e = await env(p);
  await p.goto(e.center);
  return p.evaluate(()=>rcmail.env.pa_notice);
}
async function testContacts(p, other) {
  execFileSync(fixture.php,[...fixture.args,path.join(__dirname,'contacts.php'),fixture.db,'api'],{windowsHide:true});
  const e = await env(p);
  const denied = await p.request.post(e.api,{form:{_token:'bad',op:'contacts',city:'CGO'},maxRedirects:0});
  assert.doesNotMatch(await denied.text(),/zheng@/);
  const first = await p.request.post(e.api,{form:{_token:e.token,op:'contacts',city:'CGO',limit:1}});
  assert.match(first.headers()['cache-control'],/no-store/);
  const data = (await first.json()).data;
  assert.deepEqual(data.contacts,[{name:'郑晓星',email:'zheng@polaris.example'}]);
  assert(data.nextCursor);
  const page = {city:'CGO',limit:1,cursor:data.nextCursor};
  assert.deepEqual((await post(p,'contacts',page)).contacts,[{name:'陈航',email:'chen@polaris.example'}]);
  assert.equal((await post(p,'contacts',{...page,city:'NYC'})).problem,'bad_cursor');
  assert.equal((await post(other,'contacts',page)).problem,'bad_cursor');
  assert.deepEqual((await post(other,'contacts',{city:'CGO'})).contacts,[]);
  assert.equal((await post(p,'contacts',{city:'private note'})).problem,'bad_request');
  for (const [city,local] of Object.entries({SHA:'lin.hai',WUH:'zhou',NYC:'alex',DAC:'nadia',LAX:'sam'})) {
    const result = await post(p,'contacts',{city});
    assert.deepEqual(result.contacts.map(c=>c.email),[local+'@polaris.example']);
  }
  const london = await post(p,'contacts',{city:'LON',limit:1});
  assert.equal(london.contacts[0].email,'one@polaris.example');
  const second = await post(p,'contacts',{city:'LON',limit:1,cursor:london.nextCursor});
  assert.equal(second.contacts[0].email,'two@polaris.example');
  const paris = await post(p,'contacts',{city:'PAR'});
  assert.deepEqual(paris.contacts,[]);
  assert(paris.nextCursor);
  const last = await post(p,'contacts',{city:'PAR',cursor:paris.nextCursor});
  assert.deepEqual(last,{city:'PAR',contacts:[{name:'Lily',email:'lily@polaris.example'}],nextCursor:null});
  console.log('City lookup, owner isolation, address fields and bounded cursor scans OK');
}
async function api() {
  const p = await open();
  const e = await env(p);
  const a = await post(p,'accounts');
  assert.equal(a.error,null);
  assert.equal(a.accounts.length,1);
  assert.equal(a.accounts[0].id,'primary');
  assert.equal(a.accounts[0].email,'lin@polaris.example');
  const unauthorized = await p.request.post(e.api,{form:{_token:'bad',op:'accounts'}, maxRedirects:0});
  assert(unauthorized.status()>=400 || !(await unauthorized.text()).includes('lin@polaris.example'));
  const owner = await post(p,'inbox',{account:'primary',limit:2});
  assert.equal(owner.messages?.length,2,JSON.stringify(owner).slice(0,180));
  assert(owner.messages[0].key.startsWith('imap:primary:INBOX:1:'));
  const more = await post(p,'inbox',{account:'primary',cursor:owner.nextCursor,limit:2});
  assert.notEqual(owner.messages[0].id,more.messages[0].id);
  console.log('Primary IMAP page + CSRF OK');
  const bad = await begin(p);
  assert.equal(await finish(p,bad,''),'');
  assert.equal(await notice(p),'cancelled');
  assert.equal(await finish(p,bad,'north'),'');
  assert.equal(await notice(p),'bad_state');
  for (const [who,reason] of [['scope','permission'],['unverified','identity'],['mismatch','identity'],['missing','missing_refresh']]) {
    assert.equal(await finish(p,await begin(p),who),'');
    assert.equal(await notice(p),reason);
  }
  const north = await link(p,'north');
  const south = await link(p,'south');
  assert.equal(await link(p,'north'),north);
  assert.equal(await finish(p,await begin(p,north),'south'),'');
  assert.equal(await notice(p),'wrong_account');
  assert.equal((await post(p,'accounts')).accounts.length,3);
  console.log('PKCE, consent, scope, identity, replay, relinking OK');
  const alex = await open('alex');
  await testContacts(p,alex);
  assert.equal((await post(alex,'inbox',{account:'primary',cursor:owner.nextCursor,limit:2})).problem,'bad_cursor');
  assert.equal((await post(alex,'accounts')).accounts.length,1);
  assert.equal((await post(alex,'inbox',{account:north})).problem,'account_missing');
  assert.equal((await post(alex,'unlink',{account:north})).problem,'account_missing');
  const other = await begin(p);
  assert.equal(await finish(alex,other,'north'),'');
  assert.equal(await notice(alex),'bad_state');
  assert.equal(await finish(p,other,'north'),north);
  const dbdump = execFileSync(fixture.php,[...fixture.args,'-r',
    '$d = new PDO("sqlite:" . $argv[1]); echo json_encode($d->query("SELECT * FROM polaris_accounts")->fetchAll());',fixture.db],{encoding:'utf8',windowsHide:true});
  assert.doesNotMatch(dbdump,/@gmail|test-access|test-refresh|subject-north|lin.field/);
  // Copied ciphertext must not authenticate for a different row, even within the same owner.
  const swap=()=>execFileSync(fixture.php,[...fixture.args,'-r',
    '$d=new PDO("sqlite:".$argv[1]);$rows=$d->query("SELECT account_id,payload FROM polaris_accounts ORDER BY account_id")->fetchAll(PDO::FETCH_NUM);' +
    '$write=$d->prepare("UPDATE polaris_accounts SET payload=? WHERE account_id=?");foreach([0,1] as $i)$write->execute([$rows[1-$i][1],$rows[$i][0]]);',
    fixture.db],{windowsHide:true});
  swap();
  assert.equal((await post(p,'accounts')).error,'locked');
  swap();
  const one = await post(p,'inbox',{account:north,limit:3}), two = await post(p,'inbox',{account:south,limit:3});
  assert.equal(one.messages?.length,3,JSON.stringify(one).slice(0,150));
  assert.equal(one.messages[0].id,two.messages[0].id);
  assert.notEqual(one.messages[0].key,two.messages[0].key);
  assert.equal((await post(p,'inbox',{account:south,limit:3,cursor:one.nextCursor})).problem,'bad_cursor');
  assert.equal((await post(p,'inbox',{account:north,limit:3,cursor:one.nextCursor})).messages[0].id,'letter4');
  const msg = {account:north,message:'letter1'};
  const read = await post(p,'read',msg);
  assert(read.text?.includes('云层'),JSON.stringify(read).slice(0,160));
  assert.equal(read.replyTo,'jy.lin@field.example');
  assert.equal(read.files[0].name,'观测站清单.csv');
  const attachment = await post(p,'download',{...msg,index:'0'});
  assert.equal(attachment.headers()['content-type'],'application/octet-stream');
  assert((await attachment.text()).includes('P01,64.1'));
  const html = await post(p,'read',{...msg,message:'letter17'});
  assert(html.text?.includes('安全的纯文本'),JSON.stringify(html).slice(0,180));
  assert(!html.text.includes('<script'));
  assert.equal((await post(p,'change',{...msg,action:'delete'})).problem,'bad_action');
  for (const action of ['read','unstar','archive','inbox','star','trash','untrash']) {
    assert.equal((await post(p,'change',{...msg,action})).action,action);
  }
  assert.equal((await post(p,'read',msg)).unread,false);
  assert.equal((await post(p,'read',{...msg,account:south})).unread,true);
  assert.equal((await post(p,'list',{account:north,folder:'INBOX',q:'has:attachment'})).messages.length,1);
  console.log('Isolation, cursors, labels, body and attachment OK');
  const send = {...msg,from:'lin.field@gmail.example',to:'reader@example.org',cc:'cc@example.org',bcc:'bcc@example.org',
    subject:'Re: 北纬 64° 的第一批观测记录',text:'收到，谢谢。',replyId:'letter1',fileCount:'1',sendKey:'a'.repeat(32)};
  const file = {name:'说明.txt',mimeType:'text/plain',buffer:Buffer.from('附件样例')};
  assert.equal((await post(p,'send',{...send,account:south},file)).problem,'changed');
  assert.equal((await post(p,'send',{...send,to:'bad@example.org\r\nCc: x@example.org'},file)).problem,'bad_address');
  assert.equal((await post(p,'send',send)).problem,'upload');
  const sent = await post(p,'send',send,file);
  assert.equal(sent.id,'sent1',JSON.stringify(sent));
  assert.equal((await post(p,'send',send,file)).problem,'duplicate');
  const sentItem = state().sent[0];
  assert.equal(sentItem.who,'north');
  assert.equal(sentItem.thread,'thread-letter1');
  const raw = Buffer.from(sentItem.raw,'base64url').toString();
  for (const s of ['From: '+send.from,'To: '+send.to,'Cc: '+send.cc,'Bcc: '+send.bcc,'In-Reply-To: <letter1@field.example>',
       file.buffer.toString('base64'),Buffer.from(send.text).toString('base64')]) assert(raw.includes(s),'MIME missing '+s);
  set({failSend:true});
  const timed = {...send,sendKey:'b'.repeat(32)};
  assert.equal((await post(p,'send',timed,file)).problem,'upstream');
  assert.equal((await post(p,'send',timed,file)).problem,'duplicate');
  assert.equal(state().sent.length,2);
  set({failSend:false,challenge:'north'});
  assert.equal((await post(p,'read',msg)).accountId,north);
  assert(state().refreshes.includes('north'));
  const short = await link(p,'short');
  assert.equal((await post(p,'read',{...msg,account:short})).accountId,short);
  assert(state().refreshes.includes('short'));
  set({invalid:'north',challenge:'north'});
  assert.equal((await post(p,'read',msg)).problem,'reauth');
  assert.equal((await post(p,'accounts')).accounts.find(x=>x.id===north).status,'reauth');
  set({invalid:null});
  assert.equal(await link(p,'north',north),north);
  const shared = await link(alex,'north');
  assert.equal((await post(alex,'unlink',{account:shared})).result,'local');
  assert.equal((await post(p,'unlink',{account:north})).result,'revoked');
  assert.equal((await post(p,'read',msg)).problem,'account_missing');
  set({failRevoke:true});
  assert.equal((await post(p,'unlink',{account:south})).result,'manual');
  assert(!state().unsafe && !state().unexpected);
  console.log('MIME, sender, replay prevention, refresh, disconnect OK');
}
async function main(address,version,folder,info) {
  url=address; temp=folder; fixture=info;
  const chromium = ['chrome','msedge'].includes(engine);
  browser=await (chromium ? playwright.chromium : playwright[engine]).launch({headless:true,
    ...(chromium ? {channel:engine,args:['--no-proxy-server','--disable-background-networking']} : {})});
  try {
    if (run==='api' || run==='upgrade') await api();
    else await ui();
    assert.deepEqual(failures,[]);
    console.log('PASS',version,run,engine);
  } catch (err) {
    const page=browser.contexts().flatMap(c=>c.pages()).at(-1);
    if (page) await page.screenshot({path:path.join(temp,'pa-error-'+engine+'.png')}).catch(()=>{});
    throw err;
  } finally { await browser.close(); }
}
site(version,main,{accounts:true,disabled:run==='disabled',secure:run==='secure',elastic:run==='elastic',prefix:run==='prefix',upgrade:run==='upgrade'})
  .catch(e=>{console.error(e);process.exitCode=1});
async function shot(p,name) {
  await p.mouse.move(0,0);
  await p.waitForTimeout(240);
  await p.screenshot({path:path.join(temp,'pa-'+name+(engine==='chrome'?'':'-'+engine)+'.png'),animations:'disabled'});
}
const sidebar='#taskmenu a.polaris, #taskmenu a.button-polaris';
async function addThroughUI(p,who) {
  let challenge;
  const auth=(await env(p)).authorize;
  await p.route(auth, async route=>{
    const result=await route.fetch({maxRedirects:0});
    assert.equal(result.status(),303);
    const google=new URL(result.headers().location);
    assert.equal(google.origin,'https://accounts.google.com');
    challenge=google.searchParams.get('code_challenge');
    const target=new URL(google.searchParams.get('redirect_uri'));
    assert.equal(target.origin,new URL(url).origin);
    target.searchParams.set('state',google.searchParams.get('state'));
    target.searchParams.set('code',who);
    // WebKit cannot fulfill an intercepted 302. Click the local callback link
    // in a neutral test page instead, with an explicit same-origin check above.
    const href=target.href.replaceAll('&','&amp;').replaceAll('"','&quot;');
    await route.fulfill({status:200,contentType:'text/html',
      body:'<!doctype html><title>OAuth test</title><a id="mock-return" href="'+href+'">Local test callback</a>'});
  });
  await p.click('.pa-connect');
  await p.click('.pa-dialog .pa-primary');
  await p.click('#mock-return');
  await p.waitForSelector('.pa-letter');
  assert.equal(state().pkce,challenge);
  await p.unroute(auth);
  assert(!p.url().includes('code='));
  const id=new URL(p.url()).hash.slice(1);
  assert.match(id,/^[a-f0-9]{32}$/);
  return id;
}
async function cityCompose(p) {
  await p.goto(url);
  execFileSync(fixture.php,[...fixture.args,path.join(__dirname,'contacts.php'),fixture.db],{windowsHide:true});
  await p.click('.pv-contacts');
  await p.locator('.pv-person').filter({hasText:'zheng@'}).click();
  await p.selectOption('.pv-book select','SHA');
  await p.locator('.pv-person').filter({hasText:'lin.hai@'}).click();
  await shot(p,'contacts');
  await p.click('.pv-address');
  await p.waitForSelector('#composebody');
  const expected = ['zheng@polaris.example','lin.hai@polaris.example'];
  for (const address of expected) assert((await p.inputValue('#_to')).includes(address));
  await p.click('.pv-time');
  await p.click('.pv-contacts');
  await p.locator('.pv-person').filter({hasText:'zheng@'}).click();
  await p.selectOption('.pv-book select','WUH');
  await p.locator('.pv-person').filter({hasText:'zhou@'}).click();
  await p.click('.pv-address');
  await p.waitForSelector('.pv-desk-dialog',{state:'detached'});
  assert.equal((await p.inputValue('#_to')).match(/zheng@/g)?.length,1);
  assert((await p.inputValue('#_to')).includes('zhou@polaris.example'));
  await shot(p,'city-draft');
}
async function ui() {
  const p=await open();
  await p.waitForSelector('.pa-user');
  await shot(p,'native');
  if (run==='ui') {
    // Keep the unsent draft independent of the account navigation and its unload prompts.
    const tab = await p.context().newPage();
    try { await cityCompose(tab); } finally { await tab.close(); }
    await p.bringToFront();
  }
  console.log('native', await p.locator('#taskmenu a').evaluateAll(xs=>xs.map(x=>x.className).join(' | ')));
  await p.locator(sidebar).first().click();
  await p.waitForSelector('.pa-connect');
  await shot(p,'empty');
  if (run==='prefix' || run==='disabled') {
    execFileSync(fixture.php,[...fixture.args,path.join(__dirname,'contacts.php'),fixture.db],{windowsHide:true});
    const {contacts} = await post(p,'contacts',{city:'CGO'});
    assert.deepEqual(contacts.map(c=>c.email),['zheng@polaris.example','chen@polaris.example']);
  }
  if(run==='disabled'){
    assert(await p.locator('.pa-connect').isDisabled());
    assert.equal((await post(p,'inbox',{account:'primary',limit:3})).messages.length,3);
    await p.click('.pa-open');await p.waitForSelector('#messagelist tbody tr');return;
  }
  const north=await addThroughUI(p,'north');
  await p.click('.pa-center-link');
  const south=await addThroughUI(p,'south');
  await p.click('.pa-center-link');
  await shot(p,'center');
  await p.click('.pa-entry[data-account="'+north+'"] .pa-open');
  await p.waitForSelector('.pa-letter');
  await shot(p,'list');
  if (run === 'ui') {
    await p.click('.pv-orbit');
    assert.equal(await p.locator('.pv-point').count(),await p.locator('.pa-row').count());
    assert((await p.locator('.pv-orbit-card').textContent()).includes(await p.locator('.pa-letter-subject').first().textContent()));
    await shot(p,'gmail-orbit');
    await p.click('.pv-orbit-open');
  } else await p.click('[data-message="letter1"] .pa-letter');
  await p.waitForSelector('.pa-text');
  await shot(p,'read');
  await p.click('.pa-reply');
  await p.waitForSelector('.pa-body');
  await shot(p,'write');
  if(run==='elastic' || run==='secure' || run==='prefix')return;
  assert.equal(await p.inputValue('#compose-to'),'jy.lin@field.example');
  await p.click('.pv-time');
  await p.click('.pv-contacts');
  await p.selectOption('.pv-book select','DAC');
  await p.locator('.pv-person').filter({hasText:'nadia@'}).click();
  await p.click('.pv-address');
  assert.equal(await p.inputValue('#compose-to'),'jy.lin@field.example, nadia@polaris.example');
  await p.fill('#compose-to','jy.lin@field.example');
  await p.fill('.pa-body','收到。附件是最新记录。');
  await p.setInputFiles('.pa-upload input',{name:'时间表.csv',mimeType:'text/csv',buffer:Buffer.from('date,01')});
  await p.click('.pv-postmark');
  await p.locator('.pv-edition').nth(1).click();
  await shot(p,'gmail-stamp');
  await p.click('.pv-add-post');
  await p.locator('.pa-files .pa-file').nth(1).waitFor();
  await p.click('.pv-check');await p.waitForSelector('.pv-rollup');
  assert((await p.locator('.pv-rollup').innerText()).includes('未发现'));
  await p.keyboard.press('Escape');
  await p.click('.pa-switch');
  await shot(p,'picker');
  await p.click('.pa-pick[data-account="'+south+'"]');
  await p.waitForSelector('.pa-letter');
  assert.equal(await p.locator('.pa-switch b').textContent(),'bei.archive@gmail.example');
  await p.click('[data-message="letter1"] .pa-letter');
  assert((await p.locator('.pa-text').innerText()).includes('第二邮箱'));
  await p.click('.pv-focus');
  await p.waitForSelector('.pa-view.pv-reading');
  await p.click('.pv-pace');
  assert((await p.locator('.pv-phrase').textContent()).length);
  await p.keyboard.press('Escape');
  await p.locator('.pv-pace-dialog').waitFor({state:'detached'});
  await p.click('.pv-more');await p.keyboard.press('Escape');
  await p.locator('.pa-view.pv-reading').waitFor({state:'detached'});
  await p.click('.pa-compose');
  assert.equal(await p.inputValue('.pa-body'),'');
  assert.equal(await p.locator('.pa-files .pa-file').count(),0);
  await p.click('.pa-switch');
  await p.click('.pa-pick[data-account="'+north+'"]');
  await p.click('.pa-draft-link');
  assert.equal(await p.inputValue('.pa-body'),'收到。附件是最新记录。');
  assert.equal(await p.locator('.pa-files .pa-file').count(),2);
  assert.match(await p.locator('.pa-files .pa-file').last().textContent(),/Polaris-VI-.*-02\.png/);
  await p.click('.pa-switch');
  await p.click('.pa-pick[data-account=primary]');
  const [main]=await Promise.all([p.context().waitForEvent('page'),p.click('.pa-choices .pa-primary')]);
  await main.waitForSelector('#messagelist tbody tr');
  await main.close();
  assert.equal(await p.inputValue('.pa-body'),'收到。附件是最新记录。');
  assert.equal(await p.locator('.pa-files .pa-file').count(),2);
  await p.click('.pa-send');
  await shot(p,'confirm');
  assert((await p.locator('.pa-check-address').textContent()).includes('lin.field@gmail.example'));
  await p.click('.pa-choices .pa-primary');
  await p.waitForFunction(()=>document.querySelector('.pa-alert').innerText.includes('已从'));
  assert.equal(state().sent.length,1);
  assert.equal(state().sent[0].who,'north');
  assert(Buffer.from(state().sent[0].raw,'base64url').toString().includes(Buffer.from('date,01').toString('base64')));
  assert(Buffer.from(state().sent[0].raw,'base64url').toString().includes('iVBORw0KGgo'));
  await p.click('.pa-alert button');
  await p.click('#taskmenu a.compose');
  await p.waitForSelector('.pa-body');
  assert.equal(await p.locator('.pa-origin .pa-email').innerText(),'lin.field@gmail.example');
  await p.click('.pa-discard');
  await p.click('.pa-next');
  await p.click('[data-message="letter17"] .pa-letter');
  await p.waitForSelector('.pa-text');
  assert.equal(await p.locator('.pa-letters img, .pa-view img, .pa-view script').count(),0);
  await p.click('.pa-prev');
  await p.waitForSelector('[data-message="letter1"]');
  await p.click('[data-filter="has:attachment"]');
  await p.waitForFunction(()=>document.querySelectorAll('.pa-letter').length===1);
  await p.click('.pa-letter');
  const [file] = await Promise.all([p.waitForEvent('download'),p.click('.pa-file')]);
  assert.equal(file.suggestedFilename(),'观测站清单.csv');
  assert(fs.readFileSync(await file.path(),'utf8').includes('P01,64.1'));
  await p.click('.pa-message-bar .pa-star');
  await p.waitForSelector('.pa-row .pa-star[aria-pressed="false"]');
  await p.click('.pa-message-bar .pa-archive');
  await p.waitForSelector('.pa-letters .pa-empty');
  await p.click('[data-folder="ALL"]');
  await p.waitForSelector('[data-message="letter1"]');
  await p.fill('.pa-query','征集');
  await p.press('.pa-query','Enter');
  await p.waitForFunction(()=>document.querySelectorAll('.pa-letter').length===1);
  await p.click('.pa-letter');
  await p.click('.pa-message-bar .pa-trash');
  await p.click('.pa-danger');
  await p.waitForSelector('.pa-letters .pa-empty');
  await p.click('[data-folder="TRASH"]');
  await p.click('.pa-letter');
  await p.click('.pa-message-bar .pa-untrash');
  await p.waitForSelector('.pa-letters .pa-empty');
  await p.click('[data-folder="Label_1"]');
  await p.waitForSelector('.pa-letter');
  console.log('Switch, local drafts, confirm send, star, archive, search, attachment, trash and labels OK');

  await p.click('.pa-switch');
  await p.click('.pa-pick[data-account="primary"]');
  await p.waitForSelector('#messagelist tbody tr');
  await p.click('.pa-user');
  await p.waitForSelector('.pa-pick');
  assert.equal(await p.locator('.pa-pick').count(),3);
  await shot(p,'quick');
  await p.click('.pa-pick[data-account="'+south+'"]');
  await p.waitForSelector('.pa-letter');
  assert.equal(await p.locator('.pa-switch b').textContent(),'bei.archive@gmail.example');
  const tab=await p.context().newPage();
  await tab.goto((await env(p)).center+'#'+north);
  await tab.waitForSelector('.pa-letter');
  assert.equal(await tab.locator('.pa-switch b').textContent(),'lin.field@gmail.example');
  await p.click('.pa-center-link');
  await p.click('.pa-entry[data-account="'+north+'"] .pa-unlink');
  await p.click('.pa-danger');
  await p.waitForFunction(()=>document.querySelectorAll('.pa-entry').length===2);
  await tab.click('.pa-refresh');
  await tab.waitForSelector('.pa-center');
  assert.equal(await tab.locator('.pa-entry').count(),2);
  await tab.close();
  await p.click('.pa-entry[data-account="'+south+'"] .pa-open');
  await p.waitForSelector('.pa-letter');
  await p.click('#taskmenu .theme.dark');
  await p.waitForSelector('html.dark-mode');
  await p.click('[data-message="letter1"] .pa-letter');
  await p.waitForSelector('.pa-text');
  await shot(p,'dark');
  await p.click('#taskmenu .theme.light');
  assert.equal(await p.evaluate(()=>Object.entries(localStorage).filter(([k,v])=>v.includes('test-access-')||v.includes('@gmail.example')).length),0);
  console.log('Native switcher, secondary tab and stale access after unlink OK');
  await p.context().close();
  const phone=await open('lin',true);
  await phone.click('.pa-mobile-switch');
  await phone.click('.pa-manage');
  await phone.waitForSelector('.pa-connect');
  await shot(phone,'mobile-center');
  await phone.click('.pa-entry[data-account="'+south+'"] .pa-open');
  await phone.waitForSelector('.pa-letter');
  await shot(phone,'mobile-list');
  const header=await phone.evaluate(()=>{
    const rgb=(sel,key)=>getComputedStyle(document.querySelector(sel))[key].match(/\d+/g).map(Number).slice(0,3);
    const lum=values=>values.map(x=>x/255).map(x=>x<.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
    const [light,dark]=[lum(rgb('.pa-header','backgroundColor')),lum(rgb('.pa-switch b','color'))].sort((a,b)=>b-a);
    return {contrast:(light+.05)/(dark+.05),layout:Array.from(document.querySelectorAll('#layout-content>*')).map(x=>[x.id||x.className,x.offsetHeight])};
  });
  console.log('Phone header', header);
  assert(header.contrast>=4.5);
  assert.equal(header.layout.find(([key])=>key==='pa-root')[1]+header.layout[0][1],844);
  await phone.click('.pa-nav-toggle');
  await phone.click('[data-folder=INBOX]');
  await phone.click('[data-message="letter1"] .pa-letter');
  await phone.waitForSelector('.pa-text');
  await shot(phone,'mobile-read');
  await phone.click('.pa-reply');
  await phone.waitForSelector('.pa-body');
  await shot(phone,'mobile-compose');
  await phone.click('.pa-switch');await shot(phone,'mobile-switch');
  await phone.locator('.pa-dialog .pa-quiet').click();
  for (const width of [320,360,414,768,820,1024,1120,1280]) {
    await phone.setViewportSize({width,height:800});
    await phone.waitForTimeout(130);
    const overflow=await phone.evaluate(()=>['#pa-root','.pa-work','.pa-message-bar','.pa-view','.pa-edit-sheet','.pa-header'].filter(sel=>{
      const n=document.querySelector(sel); return n && n.scrollWidth>n.clientWidth+2;
    }));
    assert.deepEqual(overflow,[],width+'px overflow: '+overflow.join(','));
  }
  console.log('Re-login, mobile switcher, editor and 320–1280 px widths OK');
}
