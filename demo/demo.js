(() => {
  'use strict';
  const {button, icon, element, modal} = window.PolarisUI;
  const q = selector => document.querySelector(selector);
  const layout = q('#layout'), root = q('#layout-content');
  const mails = window.sampleLetters.map(([from,subject,time,flags,body],id)=>({
    id, from, subject, time, body, unread:flags.includes('U'), flagged:flags.includes('F'), file:flags.includes('A')
  }));
  const sidebar = q('#mails'), search = q('#query');
  const article = q('article'), surface = q('.pv-surface'), composer = q('#compose-content');
  function cityDraft(emails) {
    if (drafts.has(-1) && !window.confirm('将所选联系人添加到现有草稿？')) return false;
    compose();
    return window.PolarisCityBook.append(fields[0],emails);
  }
  const narrow = matchMedia('(max-width:880px)'), desk = window.PolarisDesk.create({compose:cityDraft});
  const fields = ['#to','#compose-subject','#composebody'].map(q);
  const attachments = {env:{attachments:{}}};
  const drafts = new Map();
  let filter = 'all', current = null, composing = -1, mounted = false;
  let mode = 'home';

  function setNight(night) {
    document.documentElement.classList.toggle('dark-mode', night);
    q('#theme').innerHTML = night ? icon('sun') + '日间模式' : icon('moon') + '夜间模式';
  }
  q('#theme').onclick = () => setNight(!document.documentElement.classList.contains('dark-mode'));
  setNight(matchMedia('(prefers-color-scheme: dark)').matches);
  q('#guide').onclick = () => modal('d-guide', '体验指南', q('#d-help').content.firstElementChild.cloneNode(true));

  function showDesk() {
    if (mode === 'home' && !narrow.matches) {
      q('.pv-city select').focus({preventScroll:true});
      return;
    }
    window.PolarisDesk.create({compose:cityDraft}).open();
  }
  function resize() {
    const mount = mode === 'home' && !narrow.matches;
    surface.hidden = !mount;
    if (mount !== mounted) {
      if (mount) desk.mount(surface); else desk.detach();
      mounted = mount;
    }
  }
  narrow.addEventListener('change', resize);
  const bar = q('.pv-listbar');
  const filters = [['all','全部'],['unread','未读'],['flagged','已标记'],['file','有附件']];
  const buttons = filters.map(([key,name]) => {
    const b = button('pv-filter',name, () => {
      filter = filter === key ? 'all' : key;
      home();
    });
    b.value = key;
    bar.append(b);
    return b;
  });
  const toggle = button('pv-globe',icon('globe')+'通信台',showDesk);
  window.PolarisOrbit?.attach(bar, sidebar);
  bar.append(toggle);
  q('#desk').innerHTML = icon('globe')+'通信台';
  q('#desk').onclick = showDesk;
  q('#home-desk').innerHTML = icon('globe')+'全球通信台';
  q('#home-desk').onclick = showDesk;
  function refreshList() {
    const query = search.value.toLowerCase().trim();
    const selected = mails.filter(m => (filter === 'all' || m[filter]) &&
      (m.from + m.subject + m.body).toLowerCase().includes(query));
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.value === filter)));
    sidebar.replaceChildren();
    for (const m of selected) {
      const row = element('div', 'd-row' + (m.unread ? ' unread' : ''));
      row.setAttribute('aria-current',String(mode === 'read' && current === m));
      const letter = button('d-mail', '', () => read(m));
      const line = element('span', 'd-line'), title = element('span','d-subject');
      const sender = document.createElement('b'), time = document.createElement('time');
      sender.textContent = m.from;
      time.textContent = (m.id < 5 ? '今天 ' : m.id < 9 ? '昨天 ' : '') + m.time;
      line.append(sender, time);
      if (m.file) title.innerHTML = icon('clip');
      title.append(document.createTextNode(m.subject));
      letter.append(line,title);
      const flag = button('d-flag',icon('flag'), () => {
        m.flagged = !m.flagged;
        refreshList();
        const refocus = q('[data-mail="' + m.id + '"]') || q('.pv-filter[aria-pressed=true]');
        refocus.focus({preventScroll:true});
      });
      flag.dataset.mail = m.id;
      flag.setAttribute('aria-pressed',String(m.flagged));
      flag.setAttribute('aria-label',(m.flagged?'取消标记':'标记') + '「' + m.subject + '」');
      row.append(letter,flag);
      sidebar.append(row);
    }
    const total = mails.filter(m=>m.unread).length;
    q('#count').textContent = total;
    q('#count').hidden = !total;
    q('.d-end').textContent = selected.length ? '共 ' + selected.length + ' 封示例邮件' : '没有符合条件的示例邮件';
  }

  function setMode(next) {
    if (mode === 'write') drafts.set(composing, {values:fields.map(f=>f.value),files:attachments.env.attachments});
    mode = layout.dataset.view = next;
    q('#home').setAttribute('aria-pressed',String(mode !== 'write'));
    q('#answer').hidden = mode !== 'read';
    q('#home-desk').hidden = mode === 'home';
    q('#page-name').textContent = mode === 'home' ? '个人邮件系统' : mode === 'read' ? '读信' : '写信';
    article.hidden = mode !== 'read';
    composer.hidden = mode !== 'write';
    resize();
    refreshList();
  }
  function home() {
    current = null;
    setMode('home');
  }
  function read(m) {
    current = m;
    m.unread = false;
    setMode('read');
    q('h2.subject').textContent = m.subject;
    q('.header-summary').textContent = m.from + '　·　' + m.time + '　致 林澈';
    q('#messagebody .pre').textContent = m.body;
    q('.d-attachment').hidden = !m.file;
    q('.d-attachment').innerHTML = icon('clip') + '附件示例　报告.txt';
    article.scrollTop = 0;
  }
  function updateFile(file) {
    const files = attachments.env.attachments;
    if (file) files.demo = {complete:true};
    else delete files.demo;
    q('#sample-file').innerHTML = icon('clip') + (file ? '移除示例附件　报告.txt' : '添加示例附件');
    q('#attachment-list').replaceChildren(q('#sample-file'));
    for (const [id, item] of Object.entries(files)) {
      if (id === 'demo') continue;
      const remove = button('d-post-file', icon('close'), () => {delete files[id]; updateFile(!!files.demo);});
      remove.append(item.name);
      remove.title = '移除附件';
      q('#attachment-list').append(remove);
    }
  }
  attachments.addPostmark = file => {
    if (mode !== 'write') return false;
    const files = attachments.env.attachments;
    files[file.name] = {complete:true, name:file.name};
    updateFile(!!files.demo);
    return true;
  };
  function compose(m) {
    const id = m ? m.id : -1;
    setMode('write');
    composing = id;
    const draft = drafts.get(id);
    const values = draft?.values || (m ? [
      'team' + (mails.length - m.id) + '@polaris.example',
      '回复：' + m.subject.replace(/^回复：/, ''),
      m.from + '，你好！\n\n'
    ] : ['', '', '']);
    fields.forEach((f,i) => {f.value = values[i];});
    fields[2].dispatchEvent(new Event('input'));
    attachments.env.attachments = draft?.files || {};
    updateFile(!!draft?.files.demo);
    composer.scrollTop = 0;
    const target = fields[m || values[0] ? 2 : 0];
    target.focus({preventScroll:true});
    target.setSelectionRange(target.value.length, target.value.length);
  }
  q('#new').onclick = () => compose();
  q('#home').onclick = home;
  q('.d-back').onclick = home;
  q('#answer').onclick = () => compose(current);
  q('#sample-file').onclick = () => updateFile(!attachments.env.attachments.demo);
  search.oninput = refreshList;
  window.PolarisReading.attach(root,root);
  window.PolarisWriter.attach(fields[2],attachments);
  home();
})();
