/* City picker. The current mail surface owns the draft; no contacts go into preferences. */
(() => {
  'use strict';
  const {t, zh, element, button, icon, modal} = window.PolarisUI;
  const label = city => zh ? city.zh : city.en;
  const key = email => email.trim().toLowerCase();
  const allowed = email => typeof email === 'string' && /^[^\s<>,;，；?"\\:@]+@[^\s<>,;，；?"\\:@]+$/u.test(email);

  function append(input, emails) {
    if (!input?.isConnected || input.disabled || input.readOnly) return false;
    const initial = input.value.trim();
    const known = new Set(initial.split(/[\s<>,;，；]+/).map(key));
    const extra = emails.filter(email => !known.has(key(email)));
    if (!extra.length) return true;
    const text = [initial.replace(/[,;，；]+$/, ''), ...extra].filter(Boolean).join(', ');
    if (input.maxLength > 0 && text.length > input.maxLength) return false;
    input.value = text;
    input.dispatchEvent(new Event('input', {bubbles:true}));
    input.dispatchEvent(new Event('change', {bubbles:true}));
    return true;
  }

  function open(stations, initial, choose, adding, done) {
    const lookup = window.PolarisAccounts?.cityContacts || window.PolarisDemoBook;
    const sheet = element('section','pv-sheet pv-book',
      '<div class="pv-index"><i></i>POLARIS-VI &nbsp;/&nbsp; CONTACTS</div>' +
      '<h2>' + t('城市联系人','City contacts') + '</h2>' +
      '<p>' + (window.PolarisDemoBook ? t('示例通讯录 · 可跨城市勾选联系人','Sample contacts · Pick across cities') :
        t('个人通讯录 · 按地址中的城市匹配，可跨城勾选','Personal contacts · Match address cities and select across cities')) + '</p>' +
      '<div class="pv-book-tools"><select aria-label="' + t('联系人城市','Contact city') + '"></select>' +
      '<input type="search" autocomplete="off" placeholder="' + t('筛选已加载的姓名或邮箱','Filter loaded names or emails') + '" aria-label="' + t('筛选联系人','Filter contacts') + '"></div>' +
      '<div class="pv-book-list"></div><div class="pv-book-status" role="status"></div>' +
      '<div class="pv-chosen"></div><div class="pv-book-foot"></div>');
    const q = s => sheet.querySelector(s);
    const select = q('select'), filter = q('input'), list = q('.pv-book-list');
    const status = q('.pv-book-status'), basket = q('.pv-chosen');
    const checked = new Map(), results = new Map();
    let generation = 0, cursor = null, loading = false, error = false;
    const submit = button('pv-main pv-address', '', () => {
      if (!checked.size) return;
      const recipients = Array.from(checked.values(), entry => entry.email);
      if (!choose(recipients)) {
        status.textContent = t('请检查当前草稿和收件人数量，稍后再试。','Check the current draft and recipient limit and try again.');
        return;
      }
      dialog.close();
      done();
    });
    const clear = button('pv-clear-people',t('清空','Clear'),()=>{checked.clear();render();});
    q('.pv-book-foot').append(clear,submit);
    const dialog = modal('pv-book-dialog',t('城市联系人','City contacts'),sheet,()=>{
      generation++; results.clear(); checked.clear();
    });
    if (!dialog) return;
    const cities = new Set([...stations,...window.PolarisTime.cities]);
    for (const c of cities) select.add(new Option(c.id + ' · ' + label(c), c.id));
    select.value = initial.id;

    function tally() {
      basket.replaceChildren();
      for (const [id,c] of checked) {
        const remove = button('pv-chosen-one',icon('close'),()=>{
          checked.delete(id); render(); filter.focus({preventScroll:true});
        });
        remove.prepend(document.createTextNode(c.name || c.email));
        remove.title = c.email;
        remove.setAttribute('aria-label',t('移除 ','Remove ') + c.email);
        basket.append(remove);
      }
      clear.disabled = submit.disabled = !checked.size;
      submit.textContent = (adding ? t('添加收件人','Add recipients') : t('写信','Compose')) + ' · ' + checked.size;
      for (const node of list.querySelectorAll('input')) node.disabled = checked.size >= 20 && !node.checked;
    }
    function render() {
      const needle = key(filter.value);
      list.replaceChildren();
      for (const [id, contact] of results) {
        if (!key(contact.name + ' ' + contact.email).includes(needle)) continue;
        const row = element('label','pv-person');
        const input = document.createElement('input');
        input.type = 'checkbox'; input.checked = checked.has(id);
        input.onchange = () => {
          if (input.checked) checked.set(id,contact); else checked.delete(id);
          tally();
        };
        const text = element('span','');
        const name = element('b',''), email = element('small','');
        name.textContent = contact.name || contact.email;
        email.textContent = contact.email;
        text.append(name,email);
        row.append(input,text);list.append(row);
      }
      const n = list.childElementCount;
      status.textContent = loading ? t('正在查找…','Looking up contacts…') :
        error ? t('未能读取通讯录。','Unable to read contacts.') :
        n ? t('已显示 ','Showing ') + n + t(' 个地址，最多选 20 个',' addresses · Select up to 20') :
        cursor ? t('本页没有匹配结果。','No matches on this page.') :
        needle ? t('没有匹配的姓名或邮箱。','No matching names or emails.') :
        t('这里还没有联系人。请在通讯录的地址中填写城市和邮箱。','No contacts here yet. Add a city and email to a contact.');
      if (!loading && (error || cursor)) status.append(button('pv-more-people',error?t('重试','Retry'):t('继续查找','Load more'),load));
      tally();
    }
    async function load() {
      const seq = ++generation, city = select.value;
      loading = true; error = false; render();
      try {
        const response = await lookup(city,cursor);
        if (!dialog.open || seq !== generation || city !== select.value) return;
        if (response.city !== city || !Array.isArray(response.contacts)) throw Error('Unexpected contact response');
        for (const entry of response.contacts) {
          if (allowed(entry.email)) results.set(key(entry.email),entry);
        }
        cursor = response.nextCursor;
      } catch (e) {
        if (seq !== generation || !dialog.open) return;
        if (e.code === 'contacts_unavailable') {
          loading = false; status.textContent = t('本站未启用本地个人通讯录。','Local address book is disabled.');
          return;
        }
        error = true;
      }
      loading = false; render();
    }
    select.onchange = () => {
      results.clear(); cursor = null; filter.value = ''; list.scrollTop = 0;
      load();
    };
    filter.oninput = render;
    if (lookup) load();
    else status.textContent = t('请启用 polaris_accounts 插件以使用个人通讯录。','Enable polaris_accounts to use your address book.');
    select.disabled = filter.disabled = !lookup;
    tally();
    select.focus({preventScroll:true});
  }
  window.PolarisCityBook = {open,append};
})();
