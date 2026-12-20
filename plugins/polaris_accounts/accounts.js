/* Polaris-VI · account centre. Roundcube and the offline tour share the view only. */
(() => {
  'use strict';
  const cn = /^zh/i.test(window.rcmail?.env.locale || window.rcmail?.env.language || document.documentElement.lang || 'zh');
  const t = (zh,en) => cn ? zh : en;
  const icons = {
    switch:'M3 7h17l-4-4m5 14H4l4 4', mail:'M2 5h20v14H2zM2 5l10 8L22 5',
    plus:'M12 4v16M4 12h16', more:'M6 9l6 6 6-6', close:'M5 5l14 14M5 19L19 5',
    arrow:'M3 12h17M14 5l7 7-7 7', back:'M21 12H4m6 7-7-7 7-7',
    next:'M9 5l7 7-7 7', prev:'M15 5l-7 7 7 7', edit:'M3 17 17 3l4 4L7 21H3zM14 6l4 4',
    home:'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
    check:'m4 12 5 5L20 6', sync:'M20 9a8.5 8.5 0 1 0 0 6M20 3v6h-6',
    link:'m10 14 4-4M9 7l2-2a5.65 5.65 0 0 1 8 8l-2 2m-2 2-2 2a5.65 5.65 0 0 1-8-8l2-2',
    unlink:'m8 8-3 3a5.65 5.65 0 0 0 8 8l3-3m0 0 3-3a5.65 5.65 0 0 0-8-8L8 8M3 3l18 18',
    write:'M14 4H3v17h17V10M9 15 21 3M9 10v5h5',
    inbox:'M2 13l3-9h14l3 9v7H2zM2 13h6l2 3h4l2-3h6',
    star:'M12 2l3 6.5 7 .9-5.2 5 .9 7.1L12 18l-6 3.5 1-7.1-5-5 7-.9z',
    archive:'M3 4h18v4H3zM5 8v12h14V8m-9 4h4',
    label:'M3 5h12l6 7-6 7H3zM7 12h1', trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
    send:'M2 3l20 9-20 9 4-9zM6 12h16',
    spam:'M8 2h8l6 6v8l-6 6H8l-6-6V8zM12 7v6m0 3v.1',
    all:'M2 7h15v13H2zM6 3h15v13M2 7l7.5 6L17 7',
    search:'M18 10A7.5 7.5 0 1 1 3 10a7.5 7.5 0 1 1 15 0zm-2 5 5 6',
    clip:'m10 17 9-9a3.5 3.5 0 0 0-5-5L4 13a5.5 5.5 0 0 0 8 8l9-9m-5-6-9 9a1.5 1.5 0 0 0 2 2L17 9',
    reply:'m10 4-8 7 8 7v-4c7-1 10 3 12 6-1-8-4-12-12-12z',
    unread:'M3 4h18v16H3zM3 4l9 8 9-8', read:'M3 10l9-7 9 7v10H3zM3 10l9 5 9-5',
    folder:'M2 5h8l2 3h10v12H2z', globe:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0ZM3 12h18M12 3q-8 9 0 18 8-9 0-18Z',
    menu:'M3 6h18M3 12h18M3 18h18'
  };
  function icon(key) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 24 24');
    svg.setAttribute('aria-hidden','true');
    svg.setAttribute('class','pa-i');
    const path = document.createElementNS(svg.namespaceURI,'path');
    path.setAttribute('d',icons[key]);
    svg.append(path);
    return svg;
  }
  function h(tag,cls,...kids) {
    const n = document.createElement(tag);
    if (cls) n.className=cls;
    n.append(...kids.filter(x=>x!==null && x!==undefined && x!==false));
    return n;
  }
  function btn(cls,text,fn,key,iconOnly=false) {
    const n=h('button','pa-btn '+cls,key && icon(key),iconOnly?null:text);
    n.type='button';
    if (iconOnly) {n.title=text;n.setAttribute('aria-label',text);}
    n.addEventListener('click',fn);
    return n;
  }
  const closeText=t('关闭','Close'), centerText=t('管理邮箱','Manage accounts'), switchText=t('切换邮箱','Switch mailbox');
  const errors={
    configuration:t('管理员尚未配置 Google 授权。组织邮箱仍可正常使用。','Google access is not configured. Your main mailbox is available.'),
    database:t('账户表尚未准备好，请联系管理员检查数据库。','Ask your administrator to check the accounts database.'),
    locked:t('绑定记录无法解密，请联系管理员检查加密密钥。','Stored grants could not be opened. Contact your administrator.'),
    changed:t('账户信息已改变，请刷新并核对发件邮箱。','The account has changed. Refresh and verify the sender.'),
    account_missing:t('此账号已解除绑定或当前用户无权访问。','Account no longer available.'),
    bad_state:t('授权已过期或已使用，请从账户中心重新开始。','Authorization has expired or was already used. Start again.'),
    bad_cursor:t('邮件列表已变化，请刷新。','Refresh the mailbox to continue.'),
    cancelled:t('已取消授权，已有邮箱未受影响。','Authorization cancelled. Your accounts are unchanged.'),
    identity:t('未能核对 Google 账号和 Gmail 地址。','Google account and Gmail address could not be verified.'),
    wrong_account:t('你选择了另一个 Google 账号。原绑定未改动，请重新选择。','A different Google account was selected. Your original link is unchanged.'),
    permission:t('缺少 Gmail 权限。请检查授权选项、Gmail API 和组织策略。','Check Gmail permissions, API access and organization policy.'),
    missing_refresh:t('未获得长期访问权限。请在 Google 账号中移除此应用的访问权限后重新绑定。','No refresh token. Remove this app from your Google account and reconnect.'),
    reauth:t('Google 授权已失效，请重新授权。','Reconnect this Google account.'),
    authorization:t('Google 授权失败，请重新连接。','Google authorization failed. Reconnect the account.'),
    rate_limit:t('Google 请求过于频繁，请稍后重试。','Google rate limit reached. Try again later.'),
    upstream:t('暂时无法连接 Gmail。请稍后重试。','Could not reach Gmail. Try again later.'),
    google_rejected:t('Google 拒绝了请求。请核对权限和输入内容。','Google rejected the request. Check access and input.'),
    message_missing:t('邮件或附件已不存在，请刷新列表。','Message or attachment no longer available. Refresh the list.'),
    too_large:t('附件合计上限为 12 MiB。','Total attachment limit is 12 MiB.'),
    upload:t('附件未完整上传，请检查大小和服务器上传限制。','Incomplete upload. Check file and server limits.'),
    bad_address:t('请填写有效邮箱地址，多个地址用逗号分隔，最多 50 个。','Enter up to 50 email addresses separated by commas.'),
    bad_search:t('请缩短搜索词，或切换到有效文件夹。','Check folder or search length.'),
    bad_message:t('请检查邮件主题和正文长度。','Check the message subject and length.'),
    duplicate:t('本次发送已提交，请先核对已发送邮件。','Already submitted. Check Sent before trying again.'),
    not_authenticated:t('会话已失效，请重新登录组织邮箱。','Session expired. Sign in to the main mailbox.'),
    internal:t('暂时无法完成操作，请稍后重试。','Unable to complete the operation. Try again later.'),
  };
  const errorText=e=>errors[e?.code || e] || errors.internal;
  const fail=code=>Object.assign(new Error(code),{code});
  const avatar=(a,i)=>h('span','pa-avatar '+(i?'pa-ext':'pa-main'),i?String(i).padStart(2,'0'):icon('home'));
  const kind=a=>a.provider==='imap'?t('组织邮箱','Organization'):'Gmail';
  function dialog(title,cls='') {
    document.querySelectorAll('dialog.pa-dialog[inert]:not([open])').forEach(old=>old.remove());
    const d=h('dialog','pa-dialog '+cls);
    d.setAttribute('aria-label',title);
    const header=h('div','pa-dialog-head',h('h2','',title),btn('pa-quiet',closeText,()=>d.close(),'close',true));
    d.append(header);
    d.addEventListener('close',()=>{
      d.inert=true;
      const fade=d.getAnimations?.().find(a=>a.transitionProperty==='opacity');
      const remove=()=>d.remove();
      if(fade && !document.hidden)fade.finished.then(remove,remove);
      else remove();
    },{once:true});
    d.addEventListener('click',e=>{
      if(e.target!==d)return;
      const r=d.getBoundingClientRect();
      if (e.clientX<r.left || e.clientX>r.right || e.clientY<r.top || e.clientY>r.bottom) d.close();
    });
    for (const event of ['keypress','keyup','keydown']) d.addEventListener(event,e=>e.stopPropagation());
    document.body.append(d);
    d.showModal();
    return d;
  }
  function ask(title,body,ok,fn,danger=false) {
    const d=dialog(title);
    const go=btn(danger?'pa-danger':'pa-primary',ok,()=>{
      go.disabled=true;
      d.close();
      fn();
    });
    const cancel=btn('pa-outline',t('取消','Cancel'),()=>d.close());
    d.append(h('div','pa-question',body),h('div','pa-choices',cancel,go));
    cancel.focus();
  }

  function picker(accounts,current,select,manage,drafts) {
    const d=dialog(switchText,'pa-picker');
    const body=h('div','pa-picker-items');
    accounts.forEach((a,i)=>{
      const active=a.id===current, disabled=a.status==='reauth';
      const entry=btn('pa-pick','',()=>{
        d.close();
        if(disabled) manage();
        else if(!active)select(a.id);
      });
      const note=disabled?t('需重新授权','Reconnect'):kind(a)+(drafts?.has(a.id)?t(' · 有草稿',' · Draft'):'');
      entry.append(avatar(a,i),h('span','pa-pick-info',h('b','',a.email),h('small','',note)),icon(active?'check':'arrow'));
      entry.dataset.account=a.id;
      if (active) entry.setAttribute('aria-current','true');
      body.append(entry);
    });
    const footer=btn('pa-manage',centerText,()=>{d.close();manage();},'switch');
    d.append(body,footer);
    (body.querySelector('[aria-current]') || footer).focus();
  }

  function transport(rc,env) {
    return {
      notice:rc.env.pa_notice,
      primary:(newTab=false)=>newTab?window.open(env.primary,'_blank','noopener,noreferrer'):location.assign(env.primary),
      authorize(id) {
        const form=h('form');form.method='post';form.action=env.authorize;
        for(const [name,value] of Object.entries({_token:rc.env.request_token,account:id||''})) {
          const f=h('input');f.type='hidden';f.name=name;f.value=value;form.append(f);
        }
        document.body.append(form);form.submit();
      },
      async request(op,fields={},files=[]) {
        const form=new FormData();
        for(const [name,value] of Object.entries({_token:rc.env.request_token,op,...fields})) {
          if(value!==undefined && value!==null) form.set(name,value);
        }
        for(const file of files) form.append('files[]',file,file.name);
        let res;
        try {
          res=await fetch(env.api,{method:'POST',credentials:'same-origin',cache:'no-store',
            referrerPolicy:'no-referrer',redirect:'error',body:form});
        } catch {throw fail('upstream');}
        const type=res.headers.get('content-type')||'';
        if(op==='download' && res.ok && type.startsWith('application/octet-stream'))return res.blob();
        if(res.status===413)throw fail('upload');
        if(!type.includes('application/json'))throw fail('not_authenticated');
        const reply=await res.json();
        if(!reply.ok)throw fail(reply.error);
        if(fields.account && reply.data.accountId!==fields.account)throw fail('changed');
        return reply.data;
      }
    };
  }

  function nativeSwitcher(rc,env,api) {
    const user=document.querySelector('#layout-sidebar .header .username');
    if (!user || rc.env.action==='compose') return;
    const jump=id=>location.assign(env.center+(id?'#'+id:''));
    const choose=async()=>{
      if(user.hasAttribute('aria-busy'))return;
      user.setAttribute('aria-busy','true');
      try {
        const {accounts}=await api.request('accounts');
        picker(accounts,'primary',jump,()=>jump());
      } catch {jump();}
      finally {user.removeAttribute('aria-busy');}
    };
    user.classList.add('pa-user');
    user.setAttribute('role','button');user.tabIndex=0;user.title=switchText;
    user.setAttribute('aria-haspopup','dialog');
    user.setAttribute('aria-label',switchText+' · '+user.textContent);
    user.append(icon('more'));
    user.addEventListener('click',choose);
    user.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}});
    const head=document.querySelector('#messagelist-header .header-title');
    head?.after(btn('pa-mobile-switch',switchText,choose,'switch',true));
  }

  function mount(root,api) {
    const tools=document.getElementById('pa-tools');
    const banner=h('div','pa-alert'); banner.hidden=true;banner.setAttribute('role','status');
    const stage=h('div','pa-stage');
    root.replaceChildren(banner,stage);
    let accounts=[], unavailable, active, mailbox, generation=0;
    const drafts=new Map();
    function say(msg,warning=false) {
      banner.replaceChildren();
      banner.hidden=!msg;
      if(!msg)return;
      banner.classList.toggle('pa-warning',warning);
      banner.append(icon(warning?'spam':'check'),h('span','',msg),btn('pa-quiet',closeText,()=>say(''),'close',true));
    }
    function failView(e) {
      say(errorText(e),true);
      if(e?.code==='reauth' || e?.code==='account_missing') refresh('').then(()=>say(errorText(e),true));
    }
    function confirmUnlink(a) {
      const note=h('div','',h('strong','pa-email',a.email),
        h('p','',api.demo?t('该演示邮箱将从本页移除，刷新页面可恢复。','Reload to restore this demo account.'):
          t('将删除本站保存的授权。若本站没有其他绑定，将同时请求 Google 撤销授权。Gmail 中的邮件仍会保留。','The stored grant will be removed. Google will be asked to revoke the last link on this site. Your mail stays in Gmail.')));
      if(drafts.has(a.id))note.append(h('p','pa-emphasis',t('本页中该账号的草稿也将丢失。','This account’s unsent draft will be lost.')));
      ask(t('解除绑定','Disconnect'),note,t('确认解绑','Disconnect'),async()=>{
        try {
          const {result}=await api.request('unlink',{account:a.id});
          drafts.delete(a.id);
          await refresh('');
          const text={
            manual:t('已在本站解绑。未能确认 Google 撤销结果，请在 Google 账号的第三方连接中核查。','Disconnected here. Check access in your Google account.'),
            local:t('已解除当前用户的绑定。','Disconnected for this user.'),
            revoked:t('邮箱已解绑，Google 授权已撤销。','Disconnected and revoked.'),
          };
          say(text[result],result==='manual');
        } catch(e) {failView(e);}
      },true);
    }
    function authorize(a) {
      if(unavailable)return;
      if(api.demo) {
        api.authorize(a?.id).then(id=>{if(id)refresh(id);});
        return;
      }
      const note=h('div','',a?h('strong','pa-email',a.email):null,
        h('p','',t('将前往 Google 选择账号并授权北极星读取、管理和发送 Gmail 邮件。请只在 Google 页面登录。','Continue to Google to allow Polaris to read, manage and send Gmail messages. Sign in only at Google.')),
        h('p','',t('本站会加密保存授权，以便你下次登录组织邮箱时继续使用。随时可以解绑。','Authorization is stored encrypted on this server until you disconnect.')));
      if(drafts.size)note.append(h('p','pa-emphasis',t('跳转会离开本页，请先处理本页草稿。','Leaving this page will discard local drafts.')));
      ask(a?t('重新授权','Reconnect'):t('接入 Gmail','Connect Gmail'),note,t('前往 Google','Continue to Google'),()=>api.authorize(a?.id));
    }
    function center() {
      const page=h('div','pa-center');
      const heading=h('header','pa-cover',
        h('div','pa-cover-left',
          h('div','pa-index',h('i'),'POLARIS-VI   /   MAIL SERVICES'),
          h('h1','',t('邮箱账户','Mail accounts')),
          h('p','',t('用组织账号登录，在不同邮箱之间切换。','Sign in once with your organization and switch between mailboxes.'))),
        h('div','pa-postmark',h('i'),h('i'),h('i'),h('b'),h('span','',icon('mail')),h('small','','VI')));
      const list=h('div','pa-roster');
      accounts.forEach((a,i)=>{
        const primary=!i, needs=a.status==='reauth';
        const row=h('article','pa-entry');
        row.dataset.account=a.id;
        const id=h('div','pa-record',
          h('div','pa-kind',kind(a),h('span','pa-state'+(needs?' pa-warn':''),needs?t('需要授权','Reconnect'):
            primary?t('主账号','Primary'):t('已绑定','Connected'))),
          h('h3','pa-email',a.email));
        if(drafts.has(a.id))id.append(h('small','pa-emphasis',t('本页有未发送的草稿','Unsent draft in this tab')));
        const actions=h('div','pa-actions');
        if(!primary) {
          actions.append(btn('pa-quiet pa-unlink',t('解除绑定','Disconnect'),()=>confirmUnlink(a),'unlink',true));
          actions.append(btn(needs?'pa-primary pa-reconnect':'pa-quiet pa-reconnect',t('重新授权','Reconnect'),()=>authorize(a),'sync',!needs));
        }
        if(!needs)actions.append(btn('pa-outline pa-open',primary?t('返回组织邮箱','Main mailbox'):t('进入邮箱','Open'),()=>go(a.id),'arrow'));
        row.append(avatar(a,i),id,actions);list.append(row);
      });
      const connect=btn('pa-primary pa-connect',t('接入 Gmail','Connect Gmail'),()=>authorize(),'plus');
      connect.disabled=!!unavailable;
      const title=h('div','pa-roster-head',h('h2','',t('我的邮箱','My mailboxes'),h('small','',String(accounts.length).padStart(2,'0'))),connect);
      const footer=h('div','pa-bottom',icon('switch'),h('span','',t('切换只影响当前标签页。写信时请核对发件地址。','Switching affects only this tab. Check the sender before sending.')));
      const inner=h('div','pa-center-inner',heading,title,list,footer);
      if(unavailable)inner.append(h('p','pa-disabled',errorText(unavailable)));
      page.append(inner);
      stage.replaceChildren(page);
    }

    function select(id) {
      const target=accounts.find(a=>a.id===id);
      if(target?.id==='primary' && !api.demo)return api.primary();
      mailbox?.dispose();mailbox=null;
      active=target?.status==='connected'?target:null;
      tools?.replaceChildren();
      say('');
      const title=document.querySelector('.pa-header .header-title');
      if(title)title.textContent=active?t('个人邮件','Personal mail'):t('通信账户管理中心','Account management');
      if(active) {
        const choose=btn('pa-switch','',()=>picker(accounts,active.id,go,()=>go(''),drafts));
        choose.setAttribute('aria-haspopup','dialog');
        choose.title=switchText;
        choose.setAttribute('aria-label',switchText+' · '+active.email);
        choose.append(icon('switch'),h('b','',active.email),icon('more'));
        const manage=btn('pa-center-link',centerText,()=>go(''),'home',true);
        const top=h('div','pa-top',choose,manage);
        if(tools)tools.append(top);
        const slot=h('div','pa-work');
        stage.replaceChildren(slot);
        mailbox=window.PolarisMailbox(slot,active,{api,say,error:failView,drafts,delivery});
      } else {
        center();
        if(id) say(errorText(target?'reauth':'account_missing'),true);
      }
    }
    function delivery(sender,success) {
      if(active)mailbox?.showDraft();
      else center();
      const prefix=sender.email+' · ';
      say(prefix+(success?(api.demo?t('已模拟发送','Simulated send'):t('已发送','Sent')):
        t('未确认发送结果。请切回此邮箱核对已发送邮件。','Check Sent in this mailbox before trying again.')),!success);
    }
    function go(id) {
      if(id==='primary' && !api.demo) {
        if(drafts.size)return ask(t('保留本页草稿','Keep unsent drafts'),
          t('有 Gmail 草稿只保存在本页。可在新标签页打开组织邮箱，稍后回到本页继续写信。','Your Gmail drafts are kept in this tab. Open your main mailbox in a new tab to keep them here.'),
          t('在新标签页打开','Open in new tab'),()=>api.primary(true));
        return api.primary();
      }
      const prefix=location.href.split('#')[0];
      history.replaceState(null,'',prefix+(id?'#'+id:''));
      select(id);
    }
    async function refresh(id) {
      const n=++generation;
      try {
        const result=await api.request('accounts');
        if(n!==generation)return;
        accounts=result.accounts; unavailable=result.error;
        go(id);
      } catch(e) {
        if(n!==generation)return;
        say(errorText(e),true);
        stage.replaceChildren(h('div','pa-wait',btn('pa-outline',t('重新加载','Reload'),()=>location.reload(),'sync')));
      }
    }
    const start=location.hash.slice(1);
    stage.replaceChildren(h('div','pa-wait',t('正在读取账户…','Loading accounts…')));
    refresh(start).then(()=>{
      if(api.notice==='linked' && active)say(t('已绑定 ','Connected ')+active.email);
      else if(api.notice && api.notice!=='linked')say(errorText(api.notice),true);
    });
    window.addEventListener('beforeunload',e=>{
      if(drafts.size){e.preventDefault();e.returnValue='';}
    });
    window.addEventListener('pageshow',e=>{if(e.persisted && !api.demo)location.reload();});
    return {manage:()=>go(''),select:go,compose:()=>mailbox?.compose(),get active(){return active;},get hasDrafts(){return drafts.size>0;}};
  }
  window.PolarisAccounts={mount,h,icon,btn,t,ask,dialog,fail,errorText};
  if(!window.rcmail)return;
  const rc=window.rcmail;
  rc.addEventListener('init',()=>{
    const env=rc.env.polaris_accounts;
    if(!env)return;
    const api=transport(rc,env);
    window.PolarisAccounts.cityContacts=(city,cursor)=>api.request('contacts',{city,cursor});
    const root=document.getElementById('pa-root');
    const app=root?mount(root,api):null;
    if (rc.task==='mail')nativeSwitcher(rc,env,api);
    rc.addEventListener('beforeswitch-task',task=>{
      if(task==='polaris' && app){app.manage();return false;}
      if(task==='mail' && app?.hasDrafts){app.select('primary');return false;}
    });
    rc.addEventListener('beforecompose',()=>{
      if(app?.active){app.compose();return false;}
    });
  });
})();
