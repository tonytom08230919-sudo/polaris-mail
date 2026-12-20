/* Shared controls for the skin and the offline tour. No message data in storage. */
(() => {
  'use strict';
  const lang = window.rcmail?.env.locale || window.rcmail?.env.language || document.documentElement.lang || 'zh_CN';
  const zh = /^zh\b|^zh_/i.test(lang);
  const t = (cn, en) => zh ? cn : en;
  const paths = {
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-8 14-8 14 0M15 5a3.5 3.5 0 0 1 0 6.8M17 14q5 1 5 6"/>',
    pause: '<path d="M8 5v14m8-14v14" stroke-width="3"/>',
    play: '<path d="M6 4l13 8-13 8Z" fill="currentColor"/>',
    reset: '<path d="M3 4v6h6M3 10a9 9 0 1 1 2 8"/>',
    orbit: '<path d="M4 15 9 4l10 5-3 11L4 15Z M9 4l7 16"/><g fill="currentColor"><circle cx="4" cy="15" r="1.5"/><circle cx="9" cy="4" r="1.5"/><circle cx="19" cy="9" r="1.5"/><circle cx="16" cy="20" r="1.5"/></g>',
    pace: '<path d="M3 5h18M3 19h18M3 10h8M3 14h6"/><path fill="currentColor" d="m15 9 5 3-5 3z"/>',
    stamp: '<path d="M3 3h4q2 3 4 0h2q2 3 4 0h4v4q-3 2 0 4v2q-3 2 0 4v4h-4q-2-3-4 0h-2q-2-3-4 0H3v-4q3-2 0-4v-2q3-2 0-4Z"/><path d="M8 15l3-4 2 2 2-3 2 5Z"/>',
    globe: '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4.25" ry="9"/><path d="M3 12h18M5 6.5q7 3 14 0M5 17.5q7-3 14 0"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
    calendar: '<path d="M3 5h18v16H3zM7 3v5m10-5v5M3 11h18M7 15h2m2 0h2m2 0h2"/>',
    copy: '<path d="M8 8h12v13H8zM15 5V3H4v13h1"/>',
    close: '<path d="M5 5l14 14M19 5 5 19"/>',
    arrow: '<path d="M3 12h17M13 4l8 8-8 8"/>',
    check: '<path d="m4 12 5 5L20 6"/>',
    list: '<path d="M9 6h12M9 12h12M9 18h12M3 5l1.2 1.2L6 4M3 11l1.2 1.2L6 10m-3 7 1.2 1.2L6 16"/>',
    letter: '<path d="M4 2h11l5 5v15H4zM14 2v6h6M8 12h8M8 16h6"/>',
    focus: '<path d="M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6M8 10h8m-8 4h6"/>',
    exit: '<path d="M9 3v6H3m18 0h-6V3m0 18v-6h6M3 15h6v6"/>',
    down: '<path d="m6 9 6 6 6-6"/>',
    star: '<path d="m12 2 2 8 8 2-8 2-2 8-2-8-8-2 8-2z" fill="currentColor"/>',
    sun: '<circle cx="12" cy="12" r="4.25"/><path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3m0-16-3 3M7 17l-3 3"/>',
    moon: '<path d="M20.7 15a9.2 9.2 0 0 1-11.8-12A9.2 9.2 0 1 0 20.7 15Z" fill="currentColor"/>',
    clip: '<path d="m11 16 8-8a3.5 3.5 0 0 0-5-5l-10 10a5.5 5.5 0 0 0 8 8l9-9m-5-6-9 9a1.7 1.7 0 0 0 2.5 2.5L17 10"/>',
    flag: '<path d="M5 22V3m0 1c5-4 10 4 15 0v10c-5 4-10-4-15 0Z" fill="currentColor"/>'
  };
  const icon = key => '<svg class="pv-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + paths[key] + '</svg>';
  const element = (tag, name, content) => {
    const node = document.createElement(tag);
    node.className = name;
    if (content) node.innerHTML = content; // static, skin-authored markup only
    return node;
  };
  const button = (name, content, click) => {
    const node = element('button', 'pv-button ' + name, content);
    node.type = 'button';
    if (click) node.addEventListener('click', click);
    return node;
  };
  function preference(key, value) {
    try {
      const k = 'polaris.v2.' + key;
      if (value === undefined) return JSON.parse(localStorage.getItem(k));
      localStorage.setItem(k, JSON.stringify(value));
    } catch (_) { /* The controls also work with storage disabled. */ }
  }

  function modal(name, title, content, onClose) {
    // A second sheet can open while the first is finishing its exit transition.
    document.querySelectorAll('dialog.pv-dialog[inert]:not([open])').forEach(old=>old.remove());
    const d = element('dialog', 'pv-dialog ' + name);
    if (typeof d.showModal !== 'function') return null;
    d.setAttribute('aria-label', title);
    const close = button('pv-close', icon('close'), () => d.close());
    close.setAttribute('aria-label', t('关闭', 'Close'));
    d.append(close, content);
    // Keep global mailbox shortcuts away from the dialog. Native Esc still works.
    for (const type of ['keydown', 'keypress', 'keyup']) {
      d.addEventListener(type, event => event.stopPropagation());
    }
    d.addEventListener('click', e => {
      if (e.target !== d) return;
      const rect = d.getBoundingClientRect();
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) d.close();
    });
    d.addEventListener('close', () => {
      d.inert = true;
      if (onClose) onClose();
      // Focus and cleanup are immediate. Keep only an outgoing, non-interactive sheet.
      const fade = d.contains(content) && d.getAnimations?.().find(a => a.transitionProperty === 'opacity');
      const remove = () => d.remove();
      if (fade && !document.hidden) fade.finished.then(remove, remove);
      else remove();
    }, {once: true});
    document.body.append(d);
    d.showModal();
    return d;
  }
  window.PolarisUI = {zh, t, icon, element, button, preference, modal};
})();
