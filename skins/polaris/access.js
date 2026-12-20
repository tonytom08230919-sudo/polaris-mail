/* Only enhances presentation. All form controls and submission belong to Roundcube. */
(() => {
  'use strict';
  window.addEventListener('load', () => {
    const mode = document.querySelector('.pv-mode .theme');
    const poster = document.querySelector('.pv-poster');
    if (poster && CSS.supports('width:1cqw')) {
      const motion = matchMedia('(prefers-reduced-motion: no-preference)');
      const broadcast = () => {
        if (motion.matches && poster.clientHeight) poster.classList.add('pv-on-air');
      };
      const finish = event => {
        if (event.animationName === 'pv-beacon') poster.classList.remove('pv-on-air');
      };
      poster.addEventListener('animationend', finish);
      poster.addEventListener('animationcancel', finish);
      poster.addEventListener('pointerenter', broadcast);
      mode?.addEventListener('click', broadcast);
      broadcast();
    }
    if (mode) {
      mode.addEventListener('click', e => {
        e.preventDefault();
        if (matchMedia('(prefers-reduced-motion: no-preference)').matches) mode.classList.add('pv-change');
      });
      mode.addEventListener('animationend', e => {
        if (e.animationName === 'pv-eclipse') mode.classList.remove('pv-change');
      });
      mode.addEventListener('keydown', e => {
        if (e.key === ' ') { e.preventDefault(); mode.click(); }
      });
    }
    const account = document.getElementById('rcmloginuser');
    const password = document.getElementById('rcmloginpwd');
    const zh = /^zh[-_]?(cn|hans)?$/i.test(document.documentElement.lang) ||
      document.querySelector('label[for="rcmloginpwd"]')?.textContent.trim() === '密码';
    const clock = document.querySelector('button.pv-clock');
    if (clock) {
      let local = false, timer;
      const value = clock.querySelector('time');
      const zone = clock.querySelector('span');
      function tick() {
        clearTimeout(timer);
        if (document.hidden) return;
        const now = new Date();
        value.dateTime = now.toISOString();
        value.textContent = local ? now.toTimeString().slice(0, 8) : value.dateTime.slice(11, 19);
        timer = setTimeout(tick, 1020 - now.getMilliseconds());
      }
      function update() {
        zone.textContent = local ? (zh ? '本地' : 'LOCAL') : 'UTC';
        clock.title = local ? (zh ? '切换到 UTC' : 'Show UTC') : (zh ? '切换到本地时间' : 'Show local time');
        clock.setAttribute('aria-label', clock.title);
        tick();
      }
      clock.addEventListener('click', () => { local = !local; update(); });
      document.addEventListener('visibilitychange', tick);
      update();
    }
    if (zh) {
      if (account) account.placeholder = '请输入邮箱账号';
      if (password) password.placeholder = '请输入密码';
    }
    if (!password) return;
    const label = document.querySelector('label[for="rcmloginpwd"]');
    if (label) {
      const lock = document.createElement('span');
      lock.className = 'pv-caps';
      lock.setAttribute('role','status');
      label.after(lock);
      function caps(event) {
        lock.textContent = event.getModifierState?.('CapsLock') ? (zh ? '大写锁定已开启' : 'Caps Lock is on') : '';
      }
      password.addEventListener('keyup', caps);
      password.addEventListener('keydown', caps);
      password.addEventListener('blur', () => { lock.textContent = ''; });
    }
    if (!password.closest('.input-group') || password.parentElement.querySelector('button')) return;
    const reveal = document.createElement('button');
    reveal.type = 'button';
    reveal.className = 'pv-reveal';
    reveal.setAttribute('aria-controls', password.id);
    reveal.setAttribute('aria-label', zh ? '显示密码' : 'Show password');
    reveal.setAttribute('aria-pressed', 'false');
    reveal.innerHTML = '<svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q6 5 12 5t10 7q-4 7-10 7T2 12Z"/><circle cx="12" cy="12" r="3.2"/><path class="slash" d="m3 3 18 18"/></svg>';
    function showPassword(show) {
      password.type = show ? 'text' : 'password';
      reveal.setAttribute('aria-pressed', String(show));
    }
    reveal.addEventListener('click', () => showPassword(password.type === 'password'));
    document.addEventListener('visibilitychange', () => { if (document.hidden) showPassword(false); });
    window.addEventListener('pagehide', () => showPassword(false));
    password.after(reveal);
  });
})();
