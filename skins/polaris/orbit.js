/* A local chart of the current page. Inspecting a point never selects the mailbox row. */
(() => {
  'use strict';
  const {t, icon, button, element, modal} = window.PolarisUI;
  const title = t('通信星图', 'Mail constellation');
  const pad = n => String(n).padStart(2, '0');
  const polar = (r, a) => {
    const rad = a * Math.PI / 180;
    return [Math.round(256 + r * Math.sin(rad)), Math.round(256 - r * Math.cos(rad))];
  };
  // Fixed bearings keep the same message under the pointer as the selection changes.
  const slots = [[147,32],[199,98],[82,144],[199,217],[146,279],[198,329],[82,24],
    [148,105],[198,165],[145,211],[82,263],[200,269],[144,337],[199,9],[198,57]]
    .map(([r, a]) => polar(r, a));

  function sky() {
    let art = '<svg viewBox="0 0 512 512" fill="none" aria-hidden="true">';
    for (let i = 0; i < 210; i++) {
      art += '<circle cx="' + ((i * 233 + 61) % 509) + '" cy="' + ((i * i * 13 + 27) % 503) +
        '" r="' + (.45 + i % 4 * .21) + '" fill="#fff6d6" opacity="' + (.25 + i % 5 * .12) + '"/>';
    }
    art += '<g stroke="#c1d3d7" stroke-width=".8">';
    for (const r of [48,82,115,146,174,199,230,236]) {
      art += '<circle cx="256" cy="256" r="' + r + '" opacity="' + (r === 230 ? .54 : .19) + '"/>';
    }
    for (let i = 0; i < 360; i += 3) {
      art += '<path d="M' + polar(i % 30 ? i % 15 ? 225 : 220 : 36, i) + 'L' + polar(230, i) +
        '" opacity="' + (i % 30 ? .58 : .22) + '"/>';
    }
    return art + '</g><g text-anchor="middle" font-size="11" font-family="monospace" fill="#c4cbc8">' +
      '<text x="256" y="14">N</text><text x="500" y="260">E</text><text x="256" y="506">S</text><text x="12" y="260">W</text></g>' +
      '<path class="pv-track" stroke="#f7dfad" stroke-width="1.2" stroke-dasharray="4 5" opacity=".45"/>' +
      '<path class="pv-bearing" stroke="#ff6e50" stroke-width="2"/>' +
      '<path fill="#ffe6a5" d="M256 218 261 251 285 256 261 261 256 289 251 261 227 256 251 251Z"/>' +
      '<path fill="#ff5d39" d="M256 218 261 251 256 256Z"/><circle cx="256" cy="256" r="4" fill="#fff"/></svg>';
  }

  function show(rows) {
    const panel = element('section', 'pv-orbit-panel');
    const chart = element('div', 'pv-sky', sky());
    const track = chart.querySelector('.pv-track'), bearing = chart.querySelector('.pv-bearing');
    const points = element('div', 'pv-points'), page = element('span', 'pv-sky-page');
    const labels = {all:t('全部','All'), unread:t('未读','Unread'), star:t('星标','Flagged')};
    const legend = element('div','pv-sky-key','<span><i></i>' + labels.unread +
      '</span><span>' + icon('star') + labels.star + '</span>');
    points.setAttribute('role','group');
    points.setAttribute('aria-label',t('按列表顺序排列的邮件', 'Messages in list order'));
    chart.append(points, page, legend);
    const detail = element('div', 'pv-orbit-detail',
      '<div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; ORBIT</div><h2>' + title + '</h2>');
    const search = element('input', 'pv-orbit-search');
    search.type = 'search';
    search.autocomplete = 'off';
    search.placeholder = t('在本页查找姓名或主题', 'Find name or subject on this page');
    search.setAttribute('aria-label', search.placeholder);
    const tabs = element('div', 'pv-orbit-tabs'), card = element('div', 'pv-orbit-card');
    card.setAttribute('aria-live', 'polite');
    const actions = element('div', 'pv-instrument-actions'), count = element('span', 'pv-ordinal');
    const prev = button('pv-prev', icon('arrow'), () => select(index - 1));
    const next = button('pv-next', icon('arrow'), () => select(index + 1));
    prev.title = t('上一封 (←)', 'Previous (←)');
    next.title = t('下一封 (→)', 'Next (→)');
    const open = button('pv-main pv-orbit-open', t('打开邮件', 'Open mail') + icon('arrow'), () => {
      const entry = matches[index];
      if (!entry) return;
      // Refresh, sorting or a different account can invalidate a snapshot.
      if (!entry.row.isConnected) {
        open.disabled = true;
        card.textContent = t('列表已更新，请重新打开星图。','The list changed. Reopen the chart.');
        return;
      }
      dialog.close();
      entry.open();
    });
    actions.append(prev, count, next, open);
    detail.append(search, tabs, card, actions);
    panel.append(chart, detail);
    const dialog = modal('pv-orbit-dialog', title, panel);
    if (!dialog) return;
    let filter = 'all', matches = [], index = 0, start = -1;
    for (const key of Object.keys(labels)) {
      const tab = button('pv-orbit-tab', '', () => {filter = key; update();});
      tab.value = key;
      tabs.append(tab);
    }
    function update() {
      const query = search.value.trim().toLowerCase();
      const result = rows.filter(item => (item.name + ' ' + item.subject).toLowerCase().includes(query));
      const group = key => key === 'all' ? result : result.filter(item => item[key]);
      for (const tab of tabs.children) {
        tab.setAttribute('aria-pressed', String(tab.value === filter));
        tab.textContent = labels[tab.value] + ' ' + group(tab.value).length;
      }
      matches = group(filter);
      start = -1;
      select(0);
    }
    function select(at, focus = false) {
      const total = matches.length;
      index = Math.max(0, Math.min(total - 1, at));
      const offset = index - index % slots.length;
      if (start !== offset) {
        start = offset;
        const visible = matches.slice(start, start + slots.length);
        const pages = Math.max(1, Math.ceil(total / slots.length));
        if (pages > 1) {
          const jump = element('select','pv-map-select');
          jump.setAttribute('aria-label',t('选择星图','Choose chart'));
          for (let i = 0; i < pages; i++) jump.add(new Option('MAP ' + pad(i+1) + ' / ' + pad(pages), i));
          jump.value = start / slots.length;
          jump.onchange = () => select(Number(jump.value) * slots.length, true);
          page.replaceChildren(jump);
        } else page.textContent = 'MAP 01 / 01';
        track.setAttribute('d', visible.length ? 'M' + slots.slice(0,visible.length).join('L') : '');
        points.replaceChildren();
        visible.forEach((item, i) => {
          const position = i + start;
          const p = button('pv-point', (item.star ? icon('star') : '<i></i>') + '<span>' + pad(position+1) + '</span>',
            () => select(position));
          p.classList.toggle('pv-unseen',item.unread);
          p.style.left = slots[i][0] / 5.12 + '%';
          p.style.top = slots[i][1] / 5.12 + '%';
          p.setAttribute('aria-label', [position + 1, item.unread && labels.unread, item.star && labels.star,
            item.name, item.subject].filter(Boolean).join(' · '));
          points.append(p);
        });
      }
      Array.from(points.children).forEach((p, i) => {
        const current = i === index - start;
        p.setAttribute('aria-pressed', String(current));
        p.tabIndex = current ? 0 : -1;
        if (focus && current) p.focus({preventScroll:true});
      });
      const item = matches[index];
      bearing.setAttribute('d', item ? 'M256 256L' + slots[index - start] : '');
      count.textContent = pad(total ? index + 1 : 0) + ' / ' + pad(total);
      prev.disabled = !index;
      next.disabled = index + 1 >= total;
      open.disabled = !item;
      card.replaceChildren();
      if (!item) {
        card.textContent = rows.length ? t('没有匹配的邮件，试试其他条件。','No matches. Try another filter.') :
          t('本页暂无邮件。','No messages on this page.');
        return;
      }
      const meta = element('div', 'pv-orbit-meta');
      const name = element('bdi', ''), subject = element('bdi', '');
      meta.textContent = [item.unread ? labels.unread : t('已读','Read'), item.star && '✦ ' + labels.star, item.date].filter(Boolean).join('   /   ');
      name.textContent = item.name;
      subject.textContent = item.subject || t('（无主题）', '(No subject)');
      card.append(meta, name, subject);
    }
    search.addEventListener('input', update);
    dialog.addEventListener('keydown', e => {
      if (e.target === search || page.contains(e.target) || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        select(index + (e.key === 'ArrowLeft' ? -1 : 1), true);
      } else if (e.key === 'Enter' && points.contains(e.target)) {
        e.preventDefault();
        open.click();
      }
    });
    update();
    points.querySelector('[tabindex="0"]')?.focus({preventScroll:true});
  }

  function attach(bar, list, nativeOpen) {
    if (!window.HTMLDialogElement || !list) return;
    const trigger = button('pv-orbit', icon('orbit') + '<span>' + t('星图','Chart') + '</span>', () => {
      const rows = Array.from(list.querySelectorAll('tr.message, .pa-row, .d-row')).filter(row => row.getClientRects().length);
      show(rows.map(row => {
        const text = selector => row.querySelector(selector)?.textContent.trim() || '';
        const uid = row.uid;
        return {
          row, name: text('.fromto, .from, .to, .adr, .pa-letter-who, .d-line b'),
          subject: text('.subject a, .pa-letter-subject, .d-subject') || text('.subject'),
          date: text('.date, time'), unread: row.matches('.unread,.pa-unread'),
          star: row.matches('.flagged,.pa-starred') || !!row.querySelector('.d-flag[aria-pressed=true]'),
          open: () => nativeOpen ? nativeOpen(row, uid) : row.querySelector('.pa-letter,.d-mail')?.click()
        };
      }));
    });
    trigger.title = title;
    trigger.setAttribute('aria-label', title);
    trigger.setAttribute('aria-haspopup', 'dialog');
    bar.append(trigger);
  }
  window.PolarisOrbit = {attach};
})();
