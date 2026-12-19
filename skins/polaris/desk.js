/* Clock, date planning, local map and calendar export. */
(() => {
  'use strict';
  const {t, zh, icon, element, button, modal, preference} = window.PolarisUI;
  const T = window.PolarisTime;
  const MapView = window.PolarisMap;
  const cityName = c => zh ? c.zh : c.en;
  const available = T.cities.filter(c => {
    try { T.local(0, c); return true; } catch (_) { return false; }
  });
  const days = zh ? Array.from('日一二三四五六', s => '周' + s) : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const liveLabel = t('实时', 'Live'), resetLabel = t('回到现在', 'Now');
  const defaultTitle = t('北极星联络会议', 'Polaris-VI meeting');
  const workingHours = t('按三地周一至周五 09:00–18:00，寻找未来七天内的 30 分钟。', 'Find 30 minutes in the next week, Mon–Fri 09:00–18:00 in all three cities.');
  const stored = preference('cities');
  const valid = Array.isArray(stored) && stored.length === 3 && new Set(stored).size === 3 &&
    stored.every(id => available.includes(T.places.get(id)));
  const stations = (valid ? stored : ['SHA', 'LON', 'NYC']).map(id => T.places.get(id));
  const panel = (key, title, glyph) => '<button type="button" class="pv-button" data-panel="' + key +
    '" aria-expanded="false">' + icon(glyph) + title + '</button>';

  function create({insert} = {}) {
    const desk = element('section', 'pv-desk');
    desk.setAttribute('aria-label', t('全球通信台', 'World desk'));
    desk.innerHTML =
      '<div class="pv-deskbody">' +
        '<div class="pv-deskhead">' +
          '<div><div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; WORLD TIME</div>' +
          '<h2>' + t('全球通信台', 'World desk') + '</h2></div>' +
          '<div class="pv-utc"><div><b></b><small></small><strong>UTC</strong></div>' +
          '<span></span><button type="button" class="pv-live"></button></div>' +
        '</div>' +
        '<div class="pv-chart"><canvas role="img" aria-label="' + t('三地位置与昼夜示意图，浅色为白昼', 'World daylight map with three cities. Light areas are in daylight.') +
        '"></canvas><div class="pv-tip" hidden></div></div>' +
        '<div class="pv-cities"></div>' +
        '<div class="pv-tuner"><div class="pv-track"></div><input type="range" min="0" max="1439" step="1" aria-label="' +
          t('调整 UTC 时刻，方向键按分钟微调', 'Choose UTC time. Use arrow keys for minutes.') + '">' +
          '<div class="pv-ticks" aria-hidden="true"><span>00</span><span>03</span><span>06</span><span>09</span><span>12</span><span>15</span><span>18</span><span>21</span><span>24</span></div></div>' +
        '<div class="pv-actions">' +
          panel('adjust', t('对时', 'Time'), 'clock') +
          '<button type="button" class="pv-button pv-suggest">' + icon('star') + t('建议时段', 'Find time') + '</button>' +
          panel('schedule', t('日程', 'Event'), 'calendar') +
          '<button type="button" class="pv-button pv-main pv-use">' +
            (insert ? icon('arrow') + t('插入正文', 'Insert') : icon('copy') + t('复制时间', 'Copy time')) + '</button>' +
        '</div>' +
        '<div class="pv-detail" data-box="adjust" hidden>' +
          '<label>' + t('以此地为准', 'Time zone') + '<select class="pv-basis"></select></label>' +
          '<label>' + t('日期', 'Date') + '<input type="date" placeholder="YYYY-MM-DD" min="1970-01-01" max="2099-12-31" required></label>' +
          '<label>' + t('时间', 'Time') + '<input type="time" placeholder="HH:MM" required></label>' +
          '<button type="button" class="pv-button pv-main pv-apply">' + t('确定', 'Set') + '</button>' +
        '</div>' +
        '<div class="pv-detail" data-box="schedule" hidden>' +
          '<label>' + t('日程名称', 'Event name') + '<input type="text" maxlength="100" placeholder="' + defaultTitle + '"></label>' +
          '<label>' + t('时长', 'Duration') + '<select>' + [15,30,45,60,90,120].map(n =>
            '<option value="' + n + '"' + (n === 30 ? ' selected' : '') + '>' + n + t(' 分钟', ' min') + '</option>').join('') +
          '</select></label><button type="button" class="pv-button pv-main pv-export">' + t('下载 .ics', 'Save .ics') + '</button>' +
        '</div>' +
        '<div class="pv-switch" hidden></div><div class="pv-notice" role="status"></div>' +
      '</div>';
    const q = s => desk.querySelector(s);
    const canvas = q('canvas'), tip = q('.pv-tip'), slider = q('input[type=range]');
    const use = q('.pv-use'), standardAction = use.innerHTML;
    const eventName = q('input[type=text]'), duration = q('[data-box=schedule] select');
    const eventTitle = () => eventName.value.trim() || defaultTitle;
    const scheduleHint = t('日程从上方时刻开始，下载文件不会发送邀请。', 'Starts at the time above. Downloading does not send invitations.');
    const date = q('input[type=date]'), time = q('input[type=time]'), reset = q('.pv-live');
    const basis = q('.pv-basis');
    const message = q('.pv-notice'), switcher = q('.pv-switch');
    const actions = Array.from(desk.querySelectorAll('[data-panel]'));
    const boxes = Array.from(desk.querySelectorAll('[data-box]'));
    const slots = [];
    let at = null, visible = false, drawn = '', timer, request, active, formOpen;
    const now = () => at ?? Date.now();
    const note = value => { message.textContent = value || ''; };
    const toMinutes = ms => ((ms % T.day + T.day) % T.day) / T.minute;

    function fillDate() {
      const city = T.places.get(basis.value);
      const ms = now() + (city ? T.local(now(), city).offset * T.minute : 0);
      date.value = T.utcDate(ms);
      time.value = T.utcTime(ms);
      note('');
    }
    basis.onchange = fillDate;
    date.oninput = time.oninput = () => note('');
    function panelState(key) {
      switcher.hidden = true;
      formOpen = key;
      use.innerHTML = key === 'schedule'
        ? (insert ? icon('arrow') + t('插入日程', 'Insert event') : icon('copy') + t('复制日程', 'Copy event'))
        : standardAction;
      for (const b of boxes) b.hidden = b.dataset.box !== key;
      for (const b of actions) b.setAttribute('aria-expanded', String(b.dataset.panel === key));
      note('');
      if (key === 'adjust') {
        const last = basis.value;
        basis.replaceChildren(new Option('UTC', 'UTC'));
        for (const c of stations) basis.add(new Option(cityName(c), c.id));
        if (stations.some(c => c.id === last)) basis.value = last;
        fillDate();
        basis.focus({preventScroll:true});
      }
      if (key === 'schedule') {
        // Freeze the minute while the event title is being edited, so text
        // copied just after a minute boundary agrees with the exported file.
        if (at === null) {
          at = T.floor(now());
          update();
          tick();
        }
        note(scheduleHint);
        eventName.focus({preventScroll: true});
      }
      if (key) q('[data-box="' + key + '"]').scrollIntoView({block: 'nearest'});
    }

    function changeCity(i, city) {
      if (!available.includes(city)) return;
      const prior = stations.indexOf(city);
      if (prior >= 0) stations[prior] = stations[i];
      stations[i] = city;
      preference('cities', stations.map(c => c.id));
      panelState(null);
      update();
      slots[i].select.focus({preventScroll:true});
    }
    for (let i = 0; i < stations.length; i++) {
      const slot = element('div', 'pv-city',
        '<div class="pv-place"><span></span><b></b>' + icon('down') + '<select></select></div>' +
        '<strong></strong><div class="pv-offset"><span></span><span></span></div>');
      const select = slot.querySelector('select');
      select.setAttribute('aria-label', t('选择城市 ', 'Choose city ') + (i + 1));
      for (const city of available) select.add(new Option(cityName(city) + ' · ' + city.id, city.id));
      select.onchange = () => changeCity(i, T.places.get(select.value));
      q('.pv-cities').append(slot);
      slots.push({
        select, icon: slot.querySelector('.pv-place span'), name: slot.querySelector('b'),
        clock: slot.querySelector('strong'), day: slot.querySelector('.pv-offset span'),
        offset: slot.querySelector('.pv-offset span:last-child')
      });
    }
    function paint(ms) {
      const dark = document.documentElement.classList.contains('dark-mode');
      const key = [T.floor(ms), canvas.clientWidth, canvas.clientHeight, dark, ...stations.map(c => c.id)].join('/');
      if (key === drawn || !canvas.clientWidth) return;
      const sun = T.sun(ms);
      slots.forEach((slot, i) => {
        const c = stations[i], clock = T.local(ms, c);
        const day = Math.tan(c.lat * Math.PI / 180) * Math.tan(sun.dec) +
          Math.cos((c.lon - sun.lon) * Math.PI / 180) > 0;
        slot.icon.innerHTML = icon(day ? 'sun' : 'moon');
        slot.icon.title = day ? t('白昼', 'Day') : t('夜间', 'Night');
        slot.name.textContent = cityName(c);
        slot.select.value = c.id;
        slot.clock.textContent = clock.time;
        slot.day.textContent = clock.date.slice(5).replace('-', '/') + ' ' + days[clock.weekday];
        slot.offset.textContent = clock.gmt;
      });
      try { MapView.draw(canvas, sun, stations, dark); } catch (_) { canvas.parentElement.hidden = true; }
      drawn = key;
    }
    function update() {
      const ms = now(), live = at === null;
      desk.classList.toggle('pv-planning', !live);
      const stamp = new Date(ms).toISOString();
      q('.pv-utc b').textContent = stamp.slice(11, 16);
      q('.pv-utc small').textContent = live ? stamp.slice(16, 19) : '';
      q('.pv-utc span').textContent = stamp.slice(0, 10).replaceAll('-', '.');
      reset.textContent = live ? liveLabel : resetLabel;
      reset.disabled = live;
      slider.value = Math.floor(toMinutes(ms));
      slider.setAttribute('aria-valuetext', T.utcTime(ms) + ' UTC');
      desk.style.setProperty('--pv-time', (+slider.value / 1439 * 100) + '%');
      paint(ms);
    }

    function plan(ms, explanation) {
      at = ms === null ? null : T.floor(ms);
      if (formOpen !== 'schedule' || at === null) panelState(null);
      note(explanation || (formOpen === 'schedule' ? scheduleHint : ''));
      update();
      tick();
      if (explanation) message.scrollIntoView({block:'nearest'});
    }
    reset.onclick = () => plan(null);
    slider.oninput = () => plan(Math.floor(now() / T.day) * T.day + slider.valueAsNumber * T.minute);
    slider.addEventListener('keydown', e => {
      if (/^Arrow|^Home$|^End$|^Page/.test(e.key)) e.stopPropagation();
    });
    actions.forEach(b => b.onclick = () => panelState(b.dataset.panel === formOpen ? null : b.dataset.panel));
    q('.pv-apply').onclick = () => {
      if (!date.reportValidity() || !time.reportValidity()) return;
      const city = T.places.get(basis.value);
      const wall = T.wallTime(date.value, time.value);
      if (wall === null) {
        note(t('请输入有效日期和 24 小时时间，例如 2027-05-01 14:30。', 'Enter a valid date and 24-hour time, e.g. 2027-05-01 14:30.'));
        message.scrollIntoView({block:'nearest'});
        return;
      }
      const choices = T.candidates(wall, city);
      const choose = ms => {
        plan(ms);
        actions[0].focus({preventScroll:true});
      };
      if (choices.length === 1) return choose(choices[0]);
      if (!choices.length) note(t('当地在这一天跳过了该时刻，请换一个时间。', 'This local time was skipped. Choose another time.'));
      else {
        note(t('当天有两次这个时刻，请选择时差。', 'This local time occurs twice. Choose the offset.'));
        for (const ms of choices) message.append(button('pv-fold', T.local(ms, city).gmt + ' · ' + T.utcTime(ms) + ' UTC', () => choose(ms)));
      }
      message.scrollIntoView({block:'nearest'});
    };
    const suggest = q('.pv-suggest');
    suggest.title = workingHours;
    suggest.onclick = () => {
      const when = T.suggest(Math.max(now(), Date.now()), stations);
      plan(when.ms, when.overlap ?
        t('三地均在工作日 09:00–18:00 内，可安排 30 分钟。', 'All three have 30 minutes within Mon–Fri 09:00–18:00.') :
        t('三地工作日 09:00–18:00 无重叠的半小时，已显示折中时段。', 'No shared weekday slot within 09:00–18:00. Showing a 30-minute compromise.'));
    };

    canvas.onpointermove = e => {
      if (e.pointerType === 'touch') return;
      const city = MapView.nearest(canvas, e, available);
      tip.hidden = !city;
      canvas.style.cursor = city ? 'pointer' : '';
      if (!city) return;
      tip.textContent = cityName(city) + '  ' + T.local(now(), city).time;
      tip.style.left = Math.max(2, Math.min(canvas.clientWidth - tip.offsetWidth - 2,
        MapView.x(city.lon) * canvas.clientWidth - tip.offsetWidth / 2)) + 'px';
      tip.style.top = Math.max(2, MapView.y(city.lat) * canvas.clientHeight - 41) + 'px';
    };
    canvas.onpointerleave = () => { tip.hidden = true; };
    canvas.onclick = e => {
      const city = MapView.nearest(canvas, e, available);
      tip.hidden = true;
      panelState(null);
      if (!city) return;
      if (stations.includes(city)) return slots[stations.indexOf(city)].select.focus();
      switcher.replaceChildren(document.createTextNode(cityName(city) + ' ' + T.local(now(), city).time + t('　替换', ' · Replace')));
      stations.forEach((c, i) => switcher.append(button('', cityName(c), () => changeCity(i, city))));
      const cancel = button('', icon('close'), () => { switcher.hidden = true; });
      cancel.setAttribute('aria-label', t('取消', 'Cancel'));
      switcher.append(cancel);
      switcher.hidden = false;
      switcher.scrollIntoView({block:'nearest'});
    };

    eventName.oninput = duration.onchange = () => note(scheduleHint);
    q('.pv-export').onclick = () => {
      const ms = now(), link = document.createElement('a');
      const id = Array.from(crypto.getRandomValues(new Uint32Array(4)), v => v.toString(16).padStart(8, '0')).join('');
      const ics = T.calendar(ms, eventTitle(), +duration.value, id + '@polaris.invalid');
      link.href = URL.createObjectURL(new Blob([ics], {type:'text/calendar;charset=utf-8'}));
      link.download = 'polaris-' + T.utcDate(ms) + '-' + T.utcTime(ms).replace(':', '') + 'Z.ics';
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    };
    use.onclick = async () => {
      let text = T.summary(now(), stations, zh);
      if (formOpen === 'schedule') {
        text = eventTitle() + '\n' + t('时间　', 'When  ') + text
          + '\n' + t('时长　', 'Duration  ') + duration.value + t(' 分钟', ' min');
      }
      if (insert) {
        if (insert(text)) active?.close();
        else note(t('当前编辑器暂不支持插入。', 'This editor is not available.'));
        return;
      }
      try {
        await navigator.clipboard.writeText(text);
        note(t('已复制　', 'Copied · ') + text);
      } catch (_) {
        // Clipboard may be blocked on HTTP, file URLs, or managed devices.
        note(t('请手动复制', 'Copy the selected text'));
        const field = element('textarea', 'pv-copy');
        field.value = text;
        field.readOnly = true;
        field.setAttribute('aria-label', t('待复制时间', 'Time to copy'));
        message.append(field);
        field.focus();
        field.select();
      }
    };
    function tick() {
      clearTimeout(timer);
      if (!visible || document.hidden || at !== null) return;
      update();
      timer = setTimeout(tick, 1050 - (Date.now() % 1000));
    }
    const onResize = () => {
      cancelAnimationFrame(request);
      if (visible) request = requestAnimationFrame(() => update());
    };
    const size = window.ResizeObserver ? new ResizeObserver(onResize) : null;
    const theme = new MutationObserver(onResize);
    function show() {
      visible = true;
      size?.observe(desk);
      theme.observe(document.documentElement, {attributes:true, attributeFilter:['class']});
      document.addEventListener('visibilitychange', tick);
      window.addEventListener('resize', onResize);
      update();
      tick();
    }
    function detach() {
      visible = false;
      clearTimeout(timer);
      cancelAnimationFrame(request);
      size?.disconnect();
      theme.disconnect();
      document.removeEventListener('visibilitychange', tick);
      window.removeEventListener('resize', onResize);
      desk.remove();
    }
    return {
      node: desk,
      mount(root) { root.append(desk); show(); },
      detach,
      open(after) {
        if (active) return;
        active = modal('pv-desk-dialog', desk.getAttribute('aria-label'), desk, () => {
          detach(); active = null;
          if (after) after();
        });
        if (active) show();
      }
    };
  }
  window.PolarisDesk = {create};
})();
