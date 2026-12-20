// Build a portable, offline HTML file from the exact same assets as the skin.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname,'../demo');
const file = name => fs.readFileSync(path.resolve(root,name),'utf8');
const image = name => 'data:image/svg+xml;base64,' +
  fs.readFileSync(path.resolve(root,'../skins/polaris/images',name)).toString('base64');

// Source pages link to the repository notices. Portable copies carry their
// credits locally and display source addresses as text so visiting them is optional.
function notices(accounts) {
  const plugin = accounts ? `
      <p><strong>多邮箱插件</strong>　Polaris-VI 的 polaris_accounts 前端按 GPL-3.0-or-later 分发，不提供担保。示例邮箱和来信均为虚构数据。</p>
      <details>
        <summary style="cursor:pointer;color:var(--pv-verm)">阅读 GNU GPL v3 全文</summary>
        <pre style="white-space:pre-wrap;font:12px/1.6 var(--pv-mono)">${file('../docs/LICENSE.md').replaceAll('&','&amp;').replaceAll('<','&lt;')}</pre>
      </details>` : '';
  return `
  <template id="demo-credits">
    <section class="pv-sheet" style="overflow-wrap:anywhere">
      <div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; CREDITS</div>
      <h2>许可与来源</h2>
      <p><strong>北极星主题</strong>　Polaris-VI 改编自 Aleksander Machniak 和 Roundcube Webmail Team 的 Elastic 主题，重新设计了配色、布局和交互。主题按 CC BY-SA 3.0 分发，组织标识除外。</p>
      <p><code>github.com/roundcube/roundcubemail/tree/1.7.7/skins/elastic</code><br><code>https://creativecommons.org/licenses/by-sa/3.0/</code></p>
      <p><strong>图形与数据</strong>　视觉参考 Bryant-Xue 的 CCCP 主题。地图轮廓简化自 Natural Earth 公有领域数据，昼夜分界参考 NOAA 太阳位置公式。</p>
      <p><strong>组织标识</strong>　品牌与徽标归 Polaris-VI 所有。使用原徽标或重绘版均不代表获得官方背书或代表本组织的授权。</p>${plugin}
      <p><strong>项目源码与署名</strong>　可复制地址查看源码和 THIRD_PARTY_NOTICES.md。<br>
        <code style="user-select:all">https://github.com/tonytom08230919-sudo/roundcubemail-polaris</code></p>
    </section>
  </template>
  <script>
    document.getElementById('demo-notices').onclick = () => {
      const content = document.getElementById('demo-credits').content.firstElementChild.cloneNode(true);
      window.PolarisUI.modal('demo-notices', '许可与来源', content);
    };
  </script>`;
}

for (const [input,output] of [['index.html','北极星-交互体验.html'],['accounts.html','多邮箱-交互体验.html']]) {
  const html = file(input)
  .replace(/<a id="demo-notices" href="\.\.\/THIRD_PARTY_NOTICES\.md"[^>]*>([^<]+)<\/a>/,
    '<button id="demo-notices" type="button" aria-haspopup="dialog">$1</button>')
  .replace('type="application/json">[]',()=> 'type="application/json">'+file('accounts-fixture.json').replaceAll('<','\\u003c'))
  .replace(/<link rel="stylesheet" href="([^"]+)">/g, (_,url)=>'<style>\n' + file(url) + '\n</style>')
  .replace(/<script src="([^"]+)"><\/script>/g, (_,url)=>'<script>\n' + file(url).replace(/<\/script/gi, '<\\/script') + '\n</script>')
  .replace(/(?:\.\.\/skins\/polaris|\.\.)\/images\/(favicon\.svg|polaris\.svg|horizon\.svg)/g, (_,name)=>image(name))
  .replace('</body>',()=>notices(input==='accounts.html')+'\n</body>');
  if (!html.includes('<button id="demo-notices"') || !html.includes('<template id="demo-credits">')) throw Error('Missing demo notices');
  if (/src="(?!data:)|href="(?!data:)/.test(html)) throw Error('External resource in the demo');
  fs.writeFileSync(path.resolve(root,'..',output),html);
}
