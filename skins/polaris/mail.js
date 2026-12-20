/* Roundcube adapter. All mailbox operations go through the native commands. */
(() => {
  'use strict';
  if (!window.rcmail || !window.PolarisUI) return;
  const {t, icon, button, element, preference} = window.PolarisUI;
  function listTools(list) {
    const filter = document.getElementById('searchfilter');
    const frame = document.getElementById('messagecontframe');
    const bar = element('div', 'pv-listbar');
    const controls = [];
    if (filter && rcmail.gui_objects.search_filter) {
      const values = Array.from(filter.options, o => o.value);
      // 1.6 and 1.7 have different IMAP criteria for messages with attachments.
      const options = [
        ['ALL', t('全部', 'All')], ['UNSEEN', t('未读', 'Unread')],
        ['FLAGGED', t('已标记', 'Flagged')],
        [values.find(s => /HEADER Content-Type /i.test(s)), t('有附件', 'Files')]
      ];
      function sync() {
        for (const node of controls) node.setAttribute('aria-pressed', String(filter.value === node.value));
      }
      for (const [value, label] of options) {
        if (!values.includes(value)) continue;
        const node = button('pv-filter', label, () => {
          if (rcmail.busy || filter.disabled) return;
          const prior = filter.value;
          filter.value = value === prior ? 'ALL' : value;
          if (filter.value === prior) return;
          rcmail.command('search');
          sync();
        });
        node.value = value;
        bar.append(node);
        controls.push(node);
      }
      if (controls.length) {
        window.jQuery(filter).on('change.polaris', sync);
        for (const event of ['listupdate', 'aftersearch', 'afterlist', 'afterreset-search', 'responseaftersearch', 'responseafterlist']) {
          rcmail.addEventListener(event, sync);
        }
        if (values.includes('UNSEEN')) list.parentElement.classList.add('pv-filtered');
        sync();
      }
    }
    window.PolarisOrbit?.attach(bar, list, (row, uid) => {
      const messages = rcmail.message_list;
      if (rcmail.busy || !uid || row.uid !== uid || messages?.rows[uid]?.obj !== row) return;
      messages.select(uid);
      if (!rcmail.env.contentframe) rcmail.msglist_dbl_click(messages);
    });
    if (window.PolarisDesk) {
      const desk = window.PolarisDesk.create({compose:emails=>{
        if (!rcmail.commands.compose) return false;
        rcmail.command('compose',emails.join(', '));
        return true;
      }});
      const surface = element('div', 'pv-surface');
      const narrow = window.matchMedia('(max-width: 1024px)');
      let blank = false, hidden = preference('folded') === true, dialog = false;
      const toggle = button('pv-globe', icon('globe') + t('通信台', 'Desk'), () => {
        if (blank && !narrow.matches && frame?.parentElement.clientWidth > 0) {
          hidden = !hidden;
          preference('folded', hidden);
          refresh();
        } else if (!dialog) {
          dialog = true;
          unmount();
          desk.open(() => { dialog = false; refresh(); });
        }
      });
      bar.append(toggle);
      function unmount() {
        if (!surface.isConnected) return;
        desk.detach();
        surface.remove();
        frame.parentElement.classList.remove('pv-with-desk');
      }
      function refresh() {
        const inline = blank && !hidden && !dialog && !narrow.matches;
        if (inline && !surface.isConnected) {
          frame.parentElement.classList.add('pv-with-desk');
          frame.after(surface);
          desk.mount(surface);
        } else if (!inline) unmount();
        toggle.setAttribute('aria-pressed', String(inline || dialog));
        toggle.title = inline ? t('收起通信台', 'Hide desk') : t('打开全球通信台', 'Open world desk');
      }
      function checkFrame() {
        blank = false;
        try {
          // Respect custom site watermarks. Show only in our own empty mail frame.
          blank = frame.contentDocument?.documentElement.hasAttribute('data-pv-watermark') === true;
          if (blank) frame.contentWindow.addEventListener('pagehide', () => {
            blank = false;
            refresh();
          }, {once:true});
        } catch (_) { /* A different origin is never an empty mail frame. */ }
        refresh();
      }
      if (frame) {
        frame.addEventListener('load', checkFrame);
        checkFrame();
      }
      narrow.addEventListener?.('change', refresh);
    }
    if (bar.childElementCount) list.before(bar);
  }

  function start() {
    const root = document.getElementById('layout-content');
    const list = document.getElementById('messagelist-content');
    if (list && !document.querySelector('.pv-listbar')) listTools(list);
    if (root?.querySelector('#message-header') && window.PolarisReading) {
      let host = root;
      try {
        if (window.frameElement?.id === 'messagecontframe') host = window.frameElement.closest('#layout-content') || root;
      } catch (_) {}
      window.PolarisReading.attach(root, host);
    }
    const field = document.getElementById('composebody');
    if (field && window.PolarisWriter) window.PolarisWriter.attach(field, rcmail);
  }
  // Elastic also registers an init handler and creates its toolbar there.
  rcmail.addEventListener('init', () => { setTimeout(start, 0); });
})();
