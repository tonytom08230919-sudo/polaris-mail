/* A short-lived reading view. Only visible text from this open letter is used. */
(() => {
  'use strict';
  const {t, icon, button, element, modal} = window.PolarisUI;
  const title = t('逐段速读', 'Paced reading');

  // Prefer a sentence break, then a word or clause boundary. Split unbroken
  // strings by grapheme so emoji and combining marks stay with their base.
  function parts(text) {
    const result = [];
    const iterator = Intl.Segmenter ? new Intl.Segmenter(undefined, {granularity:'grapheme'}) : null;
    for (let line of text.split(/\r?\n/)) {
      line = line.trim();
      while (line.length) {
        const sample = line.slice(0, 256);
        let end = 0, soft = 0, width = 0;
        for (const item of iterator ? iterator.segment(sample) : sample) {
          const c = iterator ? item.segment : item;
          end += c.length;
          width += c.codePointAt(0) > 0x2ff ? 2 : 1;
          const punctuation = /[。！？!?]/.test(c) || (c === '.' && (!line[end] || /\s/.test(line[end])));
          if (width >= 48 && punctuation) {
            while (/[”’」』】)"']/u.test(line.charAt(end))) end++;
            break;
          }
          if (/[\s,，、；;：:]/.test(c)) soft = end;
          if (width >= 110) {
            if (soft > end / 2 && end < line.length) end = soft;
            break;
          }
        }
        if (end) result.push(line.slice(0, end).trim());
        line = line.slice(end).trimStart();
      }
    }
    return result;
  }

  function selected(body) {
    const range = window.getSelection();
    return range?.rangeCount === 1 && !range.isCollapsed &&
      body.contains(range.getRangeAt(0).commonAncestorContainer) ? range : null;
  }

  function read(body) {
    const excerpt = selected(body)?.toString().trim();
    const text = excerpt || body.innerText.trim();
    const heading = excerpt ? title + t(' · 选区',' · Selection') : title;
    const sheet = element('section', 'pv-instrument pv-pace-panel',
      '<div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; READER</div><h2>' + heading + '</h2>');
    if (!text || text.length > 250000) {
      const notice = element('p','');
      notice.textContent = !text ? t('这封信没有可速读的文字。','No visible text in this letter.') :
        t('超过 25 万字符，请在原文中选中一部分再速读。','Over 250,000 characters. Select a shorter excerpt to read.');
      sheet.append(notice);
      return modal('pv-pace-dialog', heading, sheet);
    }
    const chunks = parts(text);
    const stage = element('div', 'pv-pace-stage');
    const counter = element('span', 'pv-ordinal');
    const phrase = element('div', 'pv-phrase');
    phrase.dir = 'auto';
    phrase.setAttribute('aria-live', 'polite');
    const meter = element('div', 'pv-pace-meter');
    const ahead = element('div', 'pv-ahead');
    const preview = element('bdi', '');
    ahead.append(element('span','',t('下段','Next')), preview);
    stage.append(counter, phrase, meter);
    const seek = element('input', 'pv-pace-seek');
    seek.type = 'range';
    seek.min = 1;
    seek.max = chunks.length;
    seek.disabled = chunks.length === 1;
    seek.setAttribute('aria-label', t('跳至段落','Go to passage'));
    const actions = element('div', 'pv-instrument-actions');
    const speed = element('select', 'pv-speed');
    speed.setAttribute('aria-label',t('速读速度','Reading speed'));
    for (const [value, label] of [[200,t('舒缓','Slow')],[360,t('标准','Normal')],[550,t('快速','Fast')]]) {
      speed.add(new Option(label + ' · ' + value + t(' 字/分',' chars/min'), value));
    }
    speed.value = 360;
    let index = 0, timer = null;
    const prev = button('pv-prev', icon('arrow'), () => jump(index - 1));
    const next = button('pv-next', icon('arrow'), () => jump(index + 1));
    prev.title = t('上一段 (←)','Previous passage (←)');
    next.title = t('下一段 (→)','Next passage (→)');
    const play = button('pv-main pv-play', '', () => {
      if (timer) pause();
      else {
        if (index === chunks.length - 1) jump(0);
        schedule();
      }
    });
    actions.append(prev, next, play, speed);
    sheet.append(stage, ahead, seek, actions);
    const dialog = modal('pv-pace-dialog', heading, sheet, () => {
      pause();
      document.removeEventListener('visibilitychange', visibility);
    });
    if (!dialog) return;
    function visibility() { if (document.hidden) pause(); }
    function pause() {
      clearTimeout(timer);
      timer = null;
      meter.style.transition = 'none';
      meter.style.transform = 'scaleX(0)';
      play.textContent = index === chunks.length - 1 ? t('从头读','Replay') : t('自动推进','Play');
      play.setAttribute('aria-pressed','false');
    }
    function jump(n) {
      index = Math.max(0, Math.min(chunks.length - 1, n));
      pause();
      phrase.textContent = chunks[index];
      phrase.scrollTop = 0;
      preview.textContent = chunks[index+1] || t('已到信末','End of letter');
      seek.value = index + 1;
      seek.setAttribute('aria-valuetext', (index+1) + ' / ' + chunks.length);
      counter.textContent = String(index + 1).padStart(2,'0') + ' / ' + String(chunks.length).padStart(2,'0');
      prev.disabled = !index;
      next.disabled = index === chunks.length - 1;
      play.disabled = speed.disabled = chunks.length === 1;
    }
    function schedule() {
      if (document.hidden || !dialog.open || !body.isConnected || index === chunks.length - 1) return;
      const length = Array.from(chunks[index].replace(/\s/g,'')).length;
      const ms = Math.max(1600, Math.round(length * 60000 / Number(speed.value)));
      play.textContent = t('暂停','Pause');
      play.setAttribute('aria-pressed','true');
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        meter.getBoundingClientRect();
        meter.style.transition = 'transform ' + ms + 'ms linear';
        meter.style.transform = 'scaleX(1)';
      }
      timer = setTimeout(() => {jump(index + 1); schedule();}, ms);
    }
    speed.addEventListener('change', () => { if (timer) { pause(); schedule(); } });
    seek.addEventListener('input', () => jump(Number(seek.value) - 1));
    dialog.addEventListener('keydown', event => {
      if ([seek, speed].includes(event.target) || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        jump(index + (event.key === 'ArrowLeft' ? -1 : 1));
      }
    });
    document.addEventListener('visibilitychange', visibility);
    jump(0);
    if (!play.disabled) play.focus({preventScroll:true});
    return dialog;
  }

  function attach(bar, body) {
    if (!window.HTMLDialogElement) return;
    let dialog;
    const start = button('pv-pace', icon('pace') + title, () => {
      dialog = read(body);
      dialog?.addEventListener('close', event => {
        if (event.target === dialog) dialog = null;
      }, {once:true});
    });
    start.setAttribute('aria-haspopup','dialog');
    start.title = t('可先选中一段正文，只读选区','Select part of the letter to read just that excerpt');
    // Keep a selection inside this message until the click handler reads it.
    start.addEventListener('pointerdown', e => {
      if (e.button === 0 && selected(body)) e.preventDefault();
    });
    bar.append(start);
    return () => dialog?.close();
  }
  window.PolarisPace = {attach};
})();
