// Exercise the portable tour without a Roundcube or Google connection.
'use strict';
const pw=require('playwright');
const assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const path=require('node:path');
const engine=process.env.POLARIS_BROWSER||'chrome';
const html=pathToFileURL(path.resolve(__dirname,'../../多邮箱-交互体验.html')).href;
const errors=[];
(async()=>{
  const channel=['chrome','msedge'].includes(engine);
  const browser=await (channel?pw.chromium:pw[engine]).launch({headless:true,...(channel?{channel:engine,args:['--no-proxy-server','--disable-background-networking']}:{})});
  try{
    for(const width of [1440,390,320]){
      const p=await browser.newPage({viewport:{width,height:width>500?900:800},locale:'zh-CN',hasTouch:width<500});
      p.setDefaultTimeout(5500);
      p.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
      p.on('request',req=>{if(/^https?:/.test(req.url()))errors.push('External request');});
      await p.goto(html);
      await p.waitForSelector('.pa-entry');
      assert.equal(await p.locator('.pa-entry').count(),3);
      await p.click('.pa-connect');
      await p.click('.demo-option button:first-of-type');
      await p.waitForSelector('.pa-letter');
      await p.click('.pa-switch');
      assert.equal(await p.locator('.pa-pick').count(),4);
      await p.click('.pa-pick[data-account="sample-1"]');
      await p.click('[data-message=letter1] .pa-letter');
      await p.waitForSelector('.pa-file');
      await p.click('.pa-reply');
      await p.fill('.pa-body','收到了，周四见。');
      await p.click('.pa-send');
      await p.click('.pa-choices .pa-primary');
      await p.waitForSelector('.pa-alert');
      if(await p.locator('.pa-nav-toggle').isVisible())await p.click('.pa-nav-toggle');
      await p.click('[data-folder=SENT]');
      await p.click('.pa-letter');
      assert.equal(await p.locator('.pa-text').innerText(),'收到了，周四见。');
      await p.click('.pa-switch');
      await p.click('.pa-pick[data-account=primary]');
      await p.waitForSelector('.pa-letter');
      await p.click('.pa-center-link');
      await p.click('.pa-entry[data-account="sample-3"] .pa-unlink');
      await p.click('.pa-danger');
      await p.waitForFunction(()=>document.querySelectorAll('.pa-entry').length===3);
      await p.click(width<500?'#demo-mobile':'#demo-theme');
      assert(!await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth));
      assert(!await p.evaluate(()=>Object.values(localStorage).some(v=>v.includes('@gmail.example'))));
      console.log('Offline demo OK',engine,width);
      await p.close();
    }
    assert.deepEqual(errors,[]);
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
