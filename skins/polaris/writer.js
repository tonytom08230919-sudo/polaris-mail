/* Compose tools. No send hook, no background draft inspection or storage. */
(() => {
  'use strict';
  const {t, icon, element, button, modal} = window.PolarisUI;
  const templates = [
    [
      t('工作通知', 'Notice'),
      t('各位同事：\n\n〔事项〕将于〔日期〕开展。请各组提前完成〔准备工作〕。\n\n请于〔截止时间〕前回复〔所需信息〕。如有调整，请及时告知。\n\n〔署名〕',
        'Dear colleagues,\n\n〔Activity〕 will begin on 〔date〕. Please complete 〔preparations〕 in advance.\n\nPlease reply by 〔deadline〕 with 〔details〕.\n\n〔Name〕')
    ],
    [
      t('会议邀请', 'Meeting'),
      t('各位同事：\n\n诚邀各位参加〔会议名称〕。\n\n时间　〔会议时间〕\n地点　〔地点或会议链接〕\n议题　〔讨论事项〕\n\n请回复能否出席。如有补充议题，也请一并告知。\n\n〔署名〕',
        'Dear colleagues,\n\nPlease join us for 〔meeting〕.\n\nWhen   〔time〕\nWhere   〔place or link〕\nAgenda   〔topics〕\n\nPlease confirm availability and share any additional items.\n\n〔Name〕')
    ],
    [
      t('值班交接', 'Handover'),
      t('〔接班人〕，你好：\n\n交接时间　〔时间〕\n当班人员　〔姓名〕\n\n一、已完成\n〔本班进展〕\n\n二、待跟进\n〔事项、负责人及期限〕\n\n三、特别提醒\n〔异常情况或注意事项〕\n\n请在核对后回复确认。',
        'Hello 〔colleague〕,\n\nShift   〔time〕\nOn duty   〔name〕\n\n1. Completed\n〔Progress〕\n\n2. Pending\n〔Tasks, owners and deadlines〕\n\n3. Notes\n〔Exceptions and reminders〕\n\nPlease confirm after review.')
    ],
    [
      t('确认回执', 'Receipt'),
      t('〔收件人〕，你好：\n\n已收到关于〔事项〕的来信，现确认如下。\n\n〔确认内容〕\n\n我将于〔时间〕前完成〔后续安排〕。如有变化，会及时与你联系。\n\n〔署名〕',
        'Hello 〔colleague〕,\n\nI confirm receipt of 〔subject〕.\n\n〔Confirmation〕\n\nI will complete 〔next steps〕 by 〔time〕 and let you know of any changes.\n\n〔Name〕')
    ]
  ];
  const token = /〔[^〔〕\r\n]{1,80}〕/g;
  function attach(field, app) {
    const host = field.closest('#composebodycontainer');
    if (!host || host.parentElement.querySelector('.pv-writing')) return;
    const form = host.closest('form') || host.parentElement;
    const subject = form.querySelector('#compose-subject');
    const getRich = () => app?.editor?.editor || null;
    const usable = () => !app?.mailvelope_editor && !field.disabled && !field.readOnly &&
      (getRich()?.getContainer?.().getClientRects().length || field.getClientRects().length);
    const tools = element('div', 'pv-writing');
    const status = element('span', 'pv-writing-status');
    status.setAttribute('role', 'status');
    const unavailable = t('当前编辑器不支持此操作。', 'Editor not available.');
    let undo;
    const clearUndo = () => {
      if (undo) { undo.remove(); undo = null; }
    };
    // Keep only the inserted range until the next edit. No draft snapshot.
    field.addEventListener('input', clearUndo);
    field.addEventListener('change', clearUndo);
    function plainInsert(text, pos) {
      field.setRangeText(text, pos, pos, 'end');
      field.dispatchEvent(new Event('input', {bubbles:true}));
      field.dispatchEvent(new Event('change', {bubbles:true}));
      undo = button('pv-undo', t('撤销插入', 'Undo insert'), () => {
        clearUndo();
        if (!usable() || getRich() || field.value.slice(pos,pos + text.length) !== text) return;
        field.setRangeText('', pos, pos + text.length, 'start');
        field.dispatchEvent(new Event('input', {bubbles:true}));
        field.dispatchEvent(new Event('change', {bubbles:true}));
        field.focus();
      });
      tools.querySelector('.pv-check').before(undo);
      requestAnimationFrame(() => field.focus());
    }
    if (app?.addEventListener) app.addEventListener('beforetoggle-editor', clearUndo);
    const warning = () => {
      status.textContent = unavailable;
      setTimeout(() => { status.textContent = ''; }, 4000);
    };

    // Collapse at the end of a selection: inserting a time or a note must never
    // replace a draft, quoted text or a signature. TinyMCE receives escaped text.
    function insertion() {
      if (!usable()) return null;
      const rich = getRich();
      const pos = rich ? rich.selection.getBookmark(2, true) : field.selectionEnd;
      return text => {
        if (!text || !usable() || getRich() !== rich) return false;
        if (rich) {
          const node = document.createElement('div');
          node.textContent = text;
          rich.undoManager.transact(() => {
            rich.selection.moveToBookmark(pos);
            rich.selection.collapse(false);
            rich.insertContent(node.innerHTML.replace(/\r?\n/g, '<br>'));
          });
          rich.nodeChanged();
          rich.fire('input');
          requestAnimationFrame(() => rich.focus());
        } else {
          plainInsert(text, pos);
        }
        return true;
      };
    }

    function openDesk() {
      const insert = insertion();
      if (!insert) return warning();
      const to = form.querySelector('#_to, #compose-to, #to');
      window.PolarisDesk.create({insert, addRecipients:emails=>window.PolarisCityBook.append(to,emails)}).open();
    }
    function stationery() {
      const insert = insertion();
      if (!insert) return warning();
      const title = t('任务信笺', 'Stationery');
      const card = element('section', 'pv-sheet',
        '<div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; CORRESPONDENCE</div>' +
        '<h2>' + title + '</h2><div class="pv-presets"></div>' +
        '<textarea class="pv-note" aria-label="' + t('信笺正文', 'Letter text') + '"></textarea>' +
        '<div class="pv-sheet-actions"></div><p role="status"></p>');
      const output = card.querySelector('textarea'), tabs = card.querySelector('.pv-presets');
      const drafts = templates.map(row => row[1]);
      const footer = card.querySelector('.pv-sheet-actions');
      let current = 0, dialog;
      function choose(index) {
        current = index;
        output.value = drafts[index];
        Array.from(tabs.children).forEach((b,i) => b.setAttribute('aria-pressed', String(i === current)));
        output.scrollTop = 0;
        output.setSelectionRange(0, 0);
        count();
      }
      templates.forEach(([label], i) => tabs.append(button('pv-preset', label, () => choose(i))));
      const next = button('pv-next', '', () => {
        const matches = Array.from(output.value.matchAll(token));
        const m = matches.find(m => m.index >= output.selectionEnd) || matches[0];
        if (!m) return;
        output.focus();
        output.setSelectionRange(m.index, m.index + m[0].length);
        // Bring off-screen placeholders into view in multiline stationery.
        const line = output.value.slice(0, m.index).split('\n').length - 1;
        output.scrollTop = Math.max(0, line * parseFloat(getComputedStyle(output).lineHeight) - output.clientHeight * .45);
      });
      const addTime = button('pv-addtime', icon('globe') + t('对时', 'Time'), () => {
        const start = output.selectionStart, end = output.selectionEnd;
        // A selected placeholder in the template can be filled with the chosen time.
        const replace = /^〔[^〔〕\r\n]+〕$/.test(output.value.slice(start,end));
        window.PolarisDesk.create({insert: text => {
          output.setRangeText(text, replace ? start : end, end, 'end');
          count();
          requestAnimationFrame(() => output.focus());
          return true;
        }}).open();
      });
      const commit = button('pv-main pv-commit', icon('arrow') + t('插入正文', 'Insert'), () => {
        if (insert(output.value + '\n\n')) dialog.close();
        else card.querySelector('p').textContent = unavailable;
      });
      function count() {
        drafts[current] = output.value;
        const n = (output.value.match(token) || []).length;
        next.textContent = n ? t('下一处待填', 'Next field') + ' (' + n + ')' : t('已填写', 'Complete');
        next.disabled = n === 0;
        commit.disabled = !output.value.trim();
      }
      output.oninput = count;
      footer.append(next, addTime, commit);
      card.querySelector('p').textContent = t('可直接编辑信笺。插入位置为光标或选区末尾，保留原稿。', 'Edit here, then insert at the caret or after the selection. Your draft stays intact.');
      choose(0);
      dialog = modal('pv-letter-dialog', title, card);
    }

    function check() {
      if (!usable()) return warning();
      const rich = getRich();
      const body = rich ? rich.getContent({format:'text'}) : field.value;
      const text = body.split(/\r?\n/).filter(line => !/^\s*>/.test(line)).join('\n').trim();
      const title = t('发前检查', 'Draft check');
      const sheet = element('section', 'pv-sheet',
        '<div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; CHECKLIST</div>' +
        '<h2>' + title + '</h2><div class="pv-rollup" role="status"></div><ul></ul>' +
        '<p>' + t('仅在本机检查常见遗漏。判断可能有误，请自行核对。', 'Local checks for common omissions. Review before sending.') + '</p>' +
        '<div class="pv-sheet-actions"></div>');
      const recipients = Array.from(form.querySelectorAll(
        '#compose_to, #compose_cc, #compose_bcc')).filter(el => !el.classList.contains('hidden'));
      const hasTo = recipients.some(el => el.querySelector('li.recipient') ||
        Array.from(el.querySelectorAll('textarea, input:not([type=hidden])')).some(f => f.value.trim()));
      const mention = /附件|随附|附上|附带|见附|附表|附图|\battach(?:ment|ments|ed|ing)?\b/i.test(text);
      const files = Object.values(app?.env?.attachments || {});
      const uploaded = files.some(v => typeof v === 'string' || v?.complete) ||
        !!document.querySelector('#attachment-list li:not(.uploading):not(.error):not(.loading)');
      const inProgress = files.some(v => v && typeof v === 'object' && !v.complete);
      const placeholders = ((text + '\n' + (subject?.value || '')).match(token) || []).length;
      const focusBody = () => rich ? rich.focus() : field.focus();
      const items = [
        [!hasTo, t('尚未填写收件人', 'Add a recipient'), t('已填写收件人', 'Recipient present'),
          () => recipients[0]?.querySelector('.recipient-input input, input:not([type=hidden])')?.focus()],
        [!subject?.value.trim(), t('邮件主题为空', 'Missing subject'), t('已填写主题', 'Subject present'),
          () => subject?.focus()],
        [!text, t('没有检测到正文文字', 'No body text detected'), t('正文已填写', 'Body text present'), focusBody],
        [!!placeholders, t('仍有 ' + placeholders + ' 处信笺待填', placeholders + ' unfilled fields'),
          t('未发现信笺占位符', 'No unfilled fields'), () => {
            if (/〔[^〔〕\r\n]+〕/.test(subject?.value || '')) return subject.focus();
            focusBody();
            if (!rich) {
              const match = field.value.match(/〔[^〔〕\r\n]+〕/);
              if (match) field.setSelectionRange(match.index, match.index + match[0].length);
            }
          }],
        [inProgress || (mention && !uploaded), inProgress ? t('有附件尚未上传完成', 'Attachment upload pending') :
          t('提到了附件，尚未添加文件', 'Attachment mentioned but no file added'),
          uploaded ? t('已添加附件', 'Attachment present') : t('未发现附件提示词', 'No attachment mention'),
          () => {
            const add = document.querySelector('#compose-attachments button.attach, #messagetoolbar .attach');
            if (add?.getClientRects().length) add.focus();
            else focusBody();
          }]
      ];
      let dialog;
      const issues = items.filter(row => row[0]).length;
      sheet.querySelector('.pv-rollup').textContent = issues ?
        t('有 ' + issues + ' 项需要你核对', issues + ' to review') :
        t('五项检查均未发现遗漏', 'All five checks passed');
      for (const [problem, label, pass, go] of items) {
        const row = element('li', problem ? 'pv-attention' : '', icon(problem ? 'flag' : 'check'));
        row.append(document.createTextNode(problem ? label : pass));
        if (problem) {
          const jump = button('', icon('arrow'), () => {
            dialog.close();
            requestAnimationFrame(go);
          });
          jump.setAttribute('aria-label', label);
          row.append(jump);
        }
        sheet.querySelector('ul').append(row);
      }
      sheet.querySelector('.pv-sheet-actions').append(
        button('pv-main', t('返回编辑', 'Back to draft'), () => dialog.close()));
      dialog = modal('pv-check-dialog', title, sheet);
    }

    tools.append(
      button('pv-stationery', icon('letter') + t('任务信笺', 'Stationery'), stationery),
      button('pv-time', icon('globe') + t('全球对时', 'World time'), openDesk),
      button('pv-check', icon('list') + t('发前检查', 'Check draft'), check)
    );
    let attachPostmark = app?.addPostmark;
    if (app === window.rcmail && app?.env.compose_id && app.file_upload) {
      const composeId = app.env.compose_id;
      attachPostmark = file => field.isConnected && app.env.compose_id === composeId && usable() &&
        app.file_upload([file], {_id:composeId}, {name:'_attachments[]', action:'upload'});
    }
    window.PolarisPostmark?.attach(tools, attachPostmark);
    host.before(tools);
    host.before(status);
  }
  window.PolarisWriter = {attach};
})();
