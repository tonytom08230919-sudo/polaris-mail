// Build a portable, offline HTML file from the exact same assets as the skin.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../demo');
const file = name => fs.readFileSync(path.resolve(root,name),'utf8');
const image = name => 'data:image/svg+xml;base64,' +
  fs.readFileSync(path.resolve(root,'../skins/polaris/images',name)).toString('base64');
for (const [input,output] of [['index.html','北极星-交互体验.html'],['accounts.html','多邮箱-交互体验.html']]) {
  const html = file(input)
  .replace('type="application/json">[]',()=> 'type="application/json">'+file('accounts-fixture.json').replaceAll('<','\\u003c'))
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_,url)=>'<style>\n' + file(url) + '\n</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_,url)=>'<script>\n' + file(url).replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace(/(?:\.\.\/skins\/polaris|\.\.)\/images\/(polaris\.svg|horizon\.svg)/g, (_,name)=>image(name));
if (/src="(?!data:)|href="(?!data:)/.test(html)) throw Error('External resource in the demo');
  fs.writeFileSync(path.resolve(root,'..',output),html);
}
