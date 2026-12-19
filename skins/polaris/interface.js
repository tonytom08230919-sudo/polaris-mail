/* Complete missing Simplified Chinese UI labels without touching mail or editor content. */
(() => {
  'use strict';
  if (!window.rcmail) return;
  const lang = rcmail.env.locale || rcmail.env.language || document.documentElement.lang;
  if (!/^zh[-_](cn|hans)/i.test(lang)) return;
  rcmail.add_label({
    darkmode: '夜间模式', lightmode: '日间模式', details: '详情', summary: '摘要',
    showunread: '仅显示未读邮件', browse: '浏览', choosefile: '选择文件', choosefiles: '选择文件'
  });
  const labels = {
    '#taskmenu a.compose > .inner': '写信',
    '#taskmenu a.theme.dark > span': '夜间模式',
    '#taskmenu a.theme.light > span': '日间模式',
    '#compose-options label[for="compose-keep-formatting"]': '保留格式',
    'body.task-settings label[for="rcmfd_displaynext"]': '删除或移动后显示下一项',
    '#messagetoolbar .responses > .inner': '回复模板',
    '#login-form label[for="rcmloginuser"]': '邮箱账号',
    '#messagelist-header a.options > .inner': '选项'
  };
  for (const [selector, text] of Object.entries(labels)) {
    const element = document.querySelector(selector);
    if (element && !element.childElementCount) element.textContent = text;
  }
  const addressBooks = new Map([
    ['Collected Recipients', '已收集的收件人'], ['Trusted Senders', '受信任的发件人']
  ]);
  for (const link of document.querySelectorAll('#directorylist > li > a')) {
    for (const part of link.childNodes) {
      if (part.nodeType === Node.TEXT_NODE && addressBooks.has(part.data.trim()))
        part.data = addressBooks.get(part.data.trim());
    }
  }
})();
