/* Expand the existing reader. No mail is parsed, copied or moved between documents. */
(() => {
  'use strict';
  const {t, icon, button, element, preference} = window.PolarisUI;
  function attach(root, host) {
    const links = root.querySelector('#message-header .header-links');
    const body = root.querySelector('#messagebody');
    const scroll = root.querySelector('.frame-content');
    if (!links || !body || !scroll || links.querySelector('.pv-focus')) return;
    const owner = host.ownerDocument, parent = host.parentElement;
    const saved = Number(preference('zoom'));
    let size = [90, 100, 110, 125, 140, 160].includes(saved) ? saved : 110;
    let focused = false, siblings = [];
    const opener = button('pv-focus', icon('focus') + t('阅读模式', 'Reading mode'), () => setFocus(true));
    links.append(opener);
    const bar = element('div', 'pv-reader',
      '<div class="pv-index"><i></i>POLARIS-VI</div><div class="pv-progress"></div>');
    bar.hidden = true;
    const sizes = [90, 100, 110, 125, 140, 160];
    const less = button('pv-less', 'A−', () => adjust(-1));
    const normal = button('pv-normal', '', () => adjust(0));
    const more = button('pv-more', 'A+', () => adjust(1));
    const exit = button('pv-exit', icon('exit') + t('退出', 'Exit'), () => setFocus(false));
    less.setAttribute('aria-label', t('缩小正文', 'Zoom out'));
    more.setAttribute('aria-label', t('放大正文', 'Zoom in'));
    normal.title = t('恢复原始大小', 'Reset to 100%');
    exit.title = t('退出阅读模式 (Esc)', 'Exit reading mode (Esc)');
    bar.append(less, normal, more);
    const stopPace = window.PolarisPace?.attach(bar, body);
    bar.append(exit);
    const progress = bar.querySelector('.pv-progress');
    scroll.before(bar);

    function update() {
      const total = scroll.scrollHeight - scroll.clientHeight;
      const ratio = total > 0 ? Math.min(1, Math.max(0, scroll.scrollTop / total)) : 0;
      progress.style.transform = 'scaleX(' + ratio + ')';
    }
    function resize() {
      less.disabled = size === sizes[0];
      more.disabled = size === sizes[sizes.length - 1];
      normal.textContent = size + '%';
      root.style.setProperty('--pv-zoom', (size / 100).toFixed(2));
      update();
    }
    function adjust(step) {
      size = step ? sizes[Math.min(sizes.length - 1, Math.max(0, sizes.indexOf(size) + step))] : 100;
      preference('zoom', size);
      resize();
    }
    function escape(e) {
      if (e.key !== 'Escape' || e.defaultPrevented || !focused ||
          document.querySelector('dialog[open],.ui-dialog:not([style*="display: none"])') ||
          e.target.closest?.('input,select,textarea,[contenteditable="true"]')) return;
      e.stopPropagation();
      e.preventDefault();
      setFocus(false);
    }
    const observer = window.ResizeObserver ? new ResizeObserver(update) : null;
    function setFocus(on, leaving = false) {
      if (focused === on) return;
      focused = on;
      const fraction = scroll.scrollTop / Math.max(1, scroll.scrollHeight - scroll.clientHeight);
      bar.hidden = !on;
      root.classList.toggle('pv-reading', on);
      host.classList.toggle('pv-expanded', on);
      if (on) {
        // Prevent tabbing into the covered message list. Preserve existing inert state.
        if (parent?.id === 'layout') {
          siblings = Array.from(parent.children).filter(el =>
            el !== host && !el.inert && ['layout-menu', 'layout-list', 'layout-sidebar'].includes(el.id));
          siblings.forEach(el => { el.inert = true; });
        }
        document.addEventListener('keydown', escape, true);
        if (owner !== document) owner.addEventListener('keydown', escape, true);
        scroll.addEventListener('scroll', update, {passive:true});
        observer?.observe(body);
        observer?.observe(scroll);
        resize();
        exit.focus({preventScroll:true});
      } else {
        stopPace?.();
        siblings.forEach(el => { el.inert = false; });
        siblings = [];
        document.removeEventListener('keydown', escape, true);
        if (owner !== document) owner.removeEventListener('keydown', escape, true);
        scroll.removeEventListener('scroll', update);
        observer?.disconnect();
        if (!leaving) opener.focus({preventScroll:true});
      }
      if (!leaving) {
        scroll.scrollTop = fraction * Math.max(0, scroll.scrollHeight - scroll.clientHeight);
        update();
      }
    }
    const leave = () => setFocus(false, true);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('pagehide', leave);
      leave();
    };
  }
  window.PolarisReading = {attach};
})();
