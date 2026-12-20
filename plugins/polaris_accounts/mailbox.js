/* Gmail workspace. All I/O is closed over one immutable account ID. */
(() => {
  'use strict';
  const {h,btn,icon,ask,t,errorText}=window.PolarisAccounts;
  const text={
    back:t('返回列表','Back to list'),star:t('加星标','Star'),unstar:t('移除星标','Unstar'),
    empty:t('无主题','No subject'),reply:t('回复','Reply'),compose:t('写信','Compose'),
    send:t('发送','Send'),trash:t('移至垃圾箱','Move to Trash'),untrash:t('移出垃圾箱','Restore'),
    read:t('标为已读','Mark read'),unread:t('标为未读','Mark unread'),archive:t('归档','Archive'),
    inbox:t('移至收件箱','Move to inbox'),retry:t('重试','Retry'),
    from:t('发件人','From'),to:t('收件人','To'),cc:t('抄送','Cc'),bcc:t('密送','Bcc'),subject:t('主题','Subject'),
    attachment:t('添加附件','Attach files'),search:t('搜索当前文件夹','Search this folder'),
  };
  const folders={
    INBOX:[t('收件箱','Inbox'),'inbox'],STARRED:[t('已加星标','Starred'),'star'],
    SENT:[t('已发送','Sent'),'send'],ALL:[t('所有邮件','All mail'),'all'],
    SPAM:[t('垃圾邮件','Spam'),'spam'],TRASH:[t('垃圾箱','Trash'),'trash']
  };
  const size=n=>n<1024?n+' B':n<1048576?Math.ceil(n/1024)+' KiB':(n/1048576).toFixed(1)+' MiB';
  const who=s=>s?.replace(/\s*<.*?>\s*$/,'').replace(/^"|"$/g,'')||s||'—';
  const fullDate=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
  const day=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'});
  const hour=new Intl.DateTimeFormat(undefined,{hour:'2-digit',minute:'2-digit'});
  function shortDate(ts){
    const d=new Date(ts*1000);
    return (d.toDateString()===new Date().toDateString()?hour:day).format(d);
  }
  const nonce=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
  const fileCap=12*1024*1024;
  const flag=function(active,b) {
    const label=active?text.unstar:text.star;
    b.title=label;b.setAttribute('aria-label',label);
    b.setAttribute('aria-pressed',String(active));
  };

  window.PolarisMailbox=function(slot,account,ctx) {
    const {api,drafts}=ctx;
    const id=account.id;
    let alive=true, folder='INBOX', query='', filter='', pages=[''], page=0;
    let listSeq=0, detailSeq=0, selected=null, full=null, desk, leaveReader, mode='list';
    let labels=[];
    const call=(op,fields,files)=>api.request(op,{...fields,account:id},files);
    const say=(...args)=>{if(alive)ctx.say(...args);};
    const fail=e=>{if(alive)ctx.error(e);};
    const wait=()=>h('div','pa-wait',icon('sync'),t('正在读取…','Loading…'));
    const navigation=h('aside','pa-folders');
    const title=h('h2','');
    const search=h('input','pa-query');
    search.type='search';search.placeholder=text.search;search.setAttribute('aria-label',text.search);
    search.maxLength=300;search.autocomplete='off';
    const refresh=btn('pa-refresh',t('刷新','Refresh'),()=>load(true),'sync',true);
    const composeBtn=btn('pa-primary pa-compose',text.compose,()=>compose(),'edit');
    const navBtn=btn('pa-nav-toggle',t('文件夹','Folders'),()=>{mode='nav';renderMode();},'folder',true);
    const listHeading=h('div','pa-list-heading',navBtn,title,refresh,composeBtn);
    const submit=btn('pa-search-btn',text.search,()=>searchNow(),'search',true);
    const form=h('form','pa-search',submit,search);
    form.addEventListener('submit',e=>{e.preventDefault();searchNow();});
    search.addEventListener('search',()=>{if(!search.value && query)searchNow();});
    const filters=h('div','pa-filters');
    const list=h('div','pa-letters');
    const pager=h('div','pa-pager');
    const pane=h('section','pa-list',listHeading,form,filters,list,pager);
    pane.setAttribute('aria-label',t('邮件列表','Messages'));
    const view=h('section','pa-view');
    view.setAttribute('aria-label',t('邮件内容','Message'));
    slot.replaceChildren(navigation,pane,view);
    const folderName=()=>folders[folder]?.[0] || labels.find(l=>l.id===folder)?.name || folder;
    const narrow=matchMedia('(max-width: 760px)');
    function renderMode() {
      slot.dataset.mode=mode;
      for(const row of list.querySelectorAll('[data-message]')) {
        row.classList.toggle('pa-current',row.dataset.message===selected);
      }
    }
    function clearReader() {
      detailSeq++;
      if(leaveReader)leaveReader();
      leaveReader=null;
      if(desk)desk.detach();
      desk=null;
      selected=null;
      full=null;
      view.replaceChildren();
    }
    function cityDraft(emails) {
      if (!alive || drafts.get(id)?.busy) return false;
      if (drafts.has(id) && !window.confirm(t('把所选联系人加入此邮箱已有的草稿？','Add these recipients to this mailbox’s existing draft?'))) return false;
      compose();
      return window.PolarisCityBook.append(view.querySelector('#compose-to'),emails);
    }
    function blank(focus=false) {
      const prior=selected;
      clearReader();
      mode='list';renderMode();
      if(focus && prior)list.querySelector('[data-message="'+CSS.escape(prior)+'"] .pa-letter')?.focus({preventScroll:true});
      if(window.PolarisDesk && !narrow.matches) {
        desk=window.PolarisDesk.create({compose:cityDraft});desk.mount(view);
      } else {
        view.append(h('div','pa-wait',icon('mail'),t('选择一封邮件阅读','Choose a message to read')));
      }
      showDraft();
    }
    function showDraft() {
      navigation.querySelector('.pa-draft-link')?.remove();
      if(!drafts.has(id))return;
      const draft=drafts.get(id);
      const name=draft.busy?t('正在发送','Sending'):t('继续写信','Resume draft');
      const b=btn('pa-draft-link',name,()=>compose(),'write');
      b.disabled=!!draft.busy;
      navigation.querySelector('.pa-identity')?.after(b);
    }
    function drawFolders() {
      const identity=h('div','pa-identity',h('div','pa-index',h('i'),account.provider==='gmail'?'GMAIL':'POLARIS-VI'),
        h('b','pa-email',account.email),btn('pa-nav-back',text.back,()=>{mode='list';renderMode();},'back'));
      navigation.replaceChildren(identity);
      function add(key,label,glyph) {
        const b=btn('pa-folder',label,()=>{
          mode='list';
          if(folder===key){renderMode();return;}
          folder=key; query='';filter='';search.value='';load(true);
        },glyph);
        b.dataset.folder=key;b.title=label;
        if(folder===key)b.setAttribute('aria-current','true');
        navigation.append(b);
      }
      for(const [key,[label,glyph]] of Object.entries(folders))add(key,label,glyph);
      if(labels.length) {
        navigation.append(h('div','pa-nav-caption',t('我的标签','Labels')));
        for(const item of labels)add(item.id,item.name,'label');
      }
      showDraft();
    }
    function searchNow() {query=search.value.trim();load(true);}
    function drawFilters() {
      filters.replaceChildren();
      for(const [key,label] of [['',t('全部','All')],['is:unread',t('未读','Unread')],['is:starred',t('星标','Starred')],['has:attachment',t('附件','Files')]]) {
        const b=btn('pa-filter',label,()=>{filter=key;load(true);});
        b.dataset.filter=key;
        b.setAttribute('aria-pressed',String(key===filter));
        filters.append(b);
      }
      window.PolarisOrbit?.attach(filters,list);
      if(window.PolarisDesk)filters.append(btn('pa-clock',t('通信时钟','World time'),()=>window.PolarisDesk.create({compose:cityDraft}).open(),'globe',true));
    }
    async function load(reset=false,keepView=false) {
      const seq=++listSeq;
      if(reset){pages=[''];page=0;}
      if(!keepView)blank();
      drawFolders();drawFilters();
      title.textContent=folderName();title.title=title.textContent;
      list.replaceChildren(wait());pager.replaceChildren();refresh.disabled=true;
      try {
        const q=[query,filter].filter(Boolean).join(' ');
        const result=await call(folder==='INBOX' && !q?'inbox':'list',{folder,q,cursor:pages[page],limit:15});
        if(!alive || seq!==listSeq)return;
        list.replaceChildren();list.scrollTop=0;
        if(!result.messages.length) {
          if(page>0){page--;return load(false,keepView);}
          const body=h('div','pa-empty',icon('mail'),h('b','',q?t('没有匹配的邮件','No matches'):t('这个文件夹是空的','No messages')));
          if(q)body.append(btn('pa-outline',t('清除筛选','Clear filters'),()=>{filter='';search.value='';searchNow();}));
          list.append(body);
        }
        for(const message of result.messages) {
          const item=h('div','pa-row');
          item.dataset.message=message.id;
          item.classList.toggle('pa-unread',message.unread);
          const display=folder==='SENT'?message.to:message.from;
          const from=h('b','pa-letter-who',who(display));from.title=display;
          const subject=h('span','pa-letter-subject',message.subject||text.empty);
          const stamp=h('time','',shortDate(message.receivedAt));stamp.title=fullDate.format(message.receivedAt*1000);
          const letter=btn('pa-letter','',()=>open(message));
          letter.append(h('span','pa-meta',from,stamp),subject,h('span','pa-snippet',message.snippet||'—'));
          const star=btn('pa-star','',()=>change(message,item.classList.contains('pa-starred')?'unstar':'star',star),'star',true);
          item.classList.toggle('pa-starred',message.starred);flag(message.starred,star);
          item.append(letter,star);list.append(item);
        }
        const prev=btn('pa-prev',t('上一页','Previous'),()=>{page--;load();},'prev',true);
        const next=btn('pa-next',t('下一页','Next'),()=>{pages[++page]=result.nextCursor;load();},'next',true);
        prev.disabled=page===0;next.disabled=!result.nextCursor;
        pager.append(h('span','',t('第 '+(page+1)+' 页 · '+result.messages.length+' 封','Page '+(page+1)+' · '+result.messages.length+' messages')),prev,next);
        renderMode();
      } catch(e) {
        if(!alive || seq!==listSeq)return;
        list.replaceChildren(h('div','pa-empty',h('b','',errorText(e)),btn('pa-outline',text.retry,()=>load(true),'sync')));
        if(['account_missing','reauth','not_authenticated'].includes(e.code))fail(e);
      } finally {if(alive && seq===listSeq)refresh.disabled=false;}
    }

    const pending=new Set();
    async function change(message,action,control) {
      const key=message.id+':'+(['star','unstar'].includes(action)?'star':['read','unread'].includes(action)?'read':'folder');
      if(pending.has(key))return;
      pending.add(key);
      if(control)control.disabled=true;
      try {
        await call('change',{message:message.id,action});
        if(!alive)return;
        const openNow=selected===message.id;
        const row=list.querySelector('[data-message="'+CSS.escape(message.id)+'"]');
        const update=fields=>{
          Object.assign(message,fields);
          if(openNow && full)Object.assign(full,fields);
        };
        if(action==='star'||action==='unstar'){
          const on=action==='star';
          update({starred:on});
          row?.classList.toggle('pa-starred',on);
          if(row)flag(on,row.querySelector('.pa-star'));
          if(openNow && full)flag(on,view.querySelector('.pa-star'));
          if(!on && (filter==='is:starred'||folder==='STARRED'))load(false,true);
        } else if(action==='read'||action==='unread') {
          update({unread:action==='unread'});
          row?.classList.toggle('pa-unread',message.unread);
          if(openNow && full) {
            const b=view.querySelector('.pa-read-toggle');
            const toggle=message.unread?'read':'unread';
            b.replaceChildren(icon(toggle));
            b.title=text[toggle];b.setAttribute('aria-label',b.title);
          }
          if(action==='read' && filter==='is:unread')load(false,true);
        } else {
          if(openNow)blank();
          load(false,true);
          say(({trash:t('已移至垃圾箱。','Moved to Trash.'),untrash:t('已移出垃圾箱。','Restored.'),
            archive:t('已归档。','Archived.'),inbox:t('已移至收件箱。','Moved to Inbox.')})[action]);
        }
      } catch(e) {fail(e);}
      finally {pending.delete(key);if(control)control.disabled=false;}
    }
    async function download(message,file,b) {
      b.disabled=true;
      try {
        const bytes=await call('download',{message:message.id,index:file.index});
        if(!alive||selected!==message.id)return;
        const url=URL.createObjectURL(bytes);
        const a=h('a');a.href=url;a.download=file.name;document.body.append(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),60000);
      } catch(e) {fail(e);}
      finally {b.disabled=false;}
    }
    async function open(summary) {
      clearReader();
      const seq=detailSeq;
      selected=summary.id;
      mode='message';renderMode();
      const back=btn('pa-back',text.back,()=>blank(true),'back',true);
      const bar=h('div','pa-message-bar',back);
      view.replaceChildren(bar,wait());
      try {
        const m=await call('read',{message:summary.id});
        if(!alive || seq!==detailSeq)return;
        full=m;
        function action(name,fn,glyph=name) {
          const b=btn('pa-action pa-'+name,text[name],()=>fn?fn(b):change(m,name,b),glyph,true);
          bar.append(b);return b;
        }
        const reply=btn('pa-primary pa-reply',text.reply,()=>compose(m),'reply');
        reply.disabled=!m.replyTo || m.isDraft;
        const fav=action('star',b=>change(m,m.starred?'unstar':'star',b));
        flag(m.starred,fav);
        const toggle=action(m.unread?'read':'unread',b=>change(m,m.unread?'read':'unread',b));
        toggle.classList.add('pa-read-toggle');
        if(!m.inTrash && !m.isDraft)action(m.inInbox?'archive':'inbox');
        if(!m.isDraft) {
          if(m.inTrash)action('untrash',null,'back');
          else action('trash',b=>ask(text.trash,h('div','',h('b','',m.subject||text.empty),h('p','pa-email',account.email)),
            text.trash,()=>change(m,'trash',b),true));
        }
        const links=h('span','header-links');
        bar.append(reply);
        const header=h('div','pa-envelope',h('h1','',m.subject||text.empty),
          h('div','pa-source',h('strong','',who(m.from)),links),
          h('div','pa-details',h('b','',text.from),h('span','',m.from),h('b','',text.to),h('span','',m.to),
            m.cc?h('b','',text.cc):null,m.cc?h('span','',m.cc):null,h('b','',t('时间','Date')),h('time','',fullDate.format(m.receivedAt*1000))));
        header.id='message-header';
        const body=h('div','pa-text',m.text||t('这封邮件没有可展示的文本正文。','No text body available.'));
        body.id='messagebody';body.dir='auto';
        const scroll=h('div','frame-content pa-sheet',header);
        if(m.files.length){
          const attachments=h('div','pa-files');
          for(const file of m.files) {
            const b=btn('pa-file',file.name+' · '+size(file.size),()=>download(m,file,b),'clip');
            if(file.size>fileCap){b.disabled=true;b.title=errorText('too_large');}
            attachments.append(b);
          }
          scroll.append(attachments);
          if(m.files.some(f=>f.size>fileCap))scroll.append(h('p','pa-emphasis',t('大于 12 MiB 的附件请在 Gmail 下载。','Download larger files in Gmail.')));
        }
        scroll.append(body);
        if(m.truncated)scroll.append(h('p','pa-emphasis',t('正文较长，请在 Gmail 查看完整内容。','Open Gmail to read the full message.')));
        if(m.isDraft)scroll.append(h('p','pa-emphasis',t('这是一封 Gmail 云端草稿，请在 Gmail 继续编辑。','Open Gmail to edit this cloud draft.')));
        view.replaceChildren(bar,scroll);
        if(window.PolarisReading)leaveReader=window.PolarisReading.attach(view,document.getElementById('layout-content'));
        if(narrow.matches)back.focus({preventScroll:true});
        if(m.unread && !m.isDraft)change(m,'read',toggle);
      } catch(e) {
        if(!alive ||seq!==detailSeq)return;
        view.replaceChildren(bar,h('div','pa-empty',errorText(e),btn('pa-outline',text.retry,()=>open(summary),'sync')));
        fail(e);
      }
    }

    function compose(parent) {
      if(!alive)return;
      const previous=drafts.get(id);
      if(previous?.busy){say(t('正在发送，请稍候。','Sending in progress.'));return;}
      if(parent && previous && previous.replyId!==parent.id) {
        ask(t('已有未发送草稿','Unsent draft'),t('继续回复将丢弃本账号当前草稿。可取消后点击「继续写信」找回它。','Discard this account’s existing draft and reply? Cancel to keep your draft.'),
          t('丢弃并回复','Discard and reply'),()=>{drafts.delete(id);compose(parent);},true);
        return;
      }
      const draft=previous||{from:account.email,to:parent?.replyTo||'',cc:'',bcc:'',text:'',files:[],replyId:parent?.id||'',
        subject:parent?(/^re\s*:/i.test(parent.subject)?parent.subject:'Re: '+parent.subject):'',sendKey:nonce()};
      if(draft.from!==account.email){say(errorText('changed'),true);return;}
      clearReader();mode='compose';renderMode();
      const edit=h('form','pa-editor');edit.id='compose';edit.autocomplete='off';edit.method='post';
      const send=btn('pa-primary pa-send',api.demo?t('模拟发送','Simulate send'):text.send,confirmSend,'send');
      const discard=btn('pa-discard',t('丢弃草稿','Discard draft'),()=>{
        const done=()=>{drafts.delete(id);blank();};
        if(!drafts.has(id))return done();
        ask(t('丢弃草稿','Discard draft'),t('正文和附件会从本页移除，此操作无法撤销。','Remove this draft and attachments?'),t('丢弃','Discard'),done,true);
      },'trash',true);
      const bar=h('div','pa-message-bar pa-compose-bar',
        btn('pa-back',text.back,()=>blank(),'back',true),h('strong','',parent||draft.replyId?text.reply:text.compose),discard,send);
      const sheet=h('div','pa-edit-sheet');
      sheet.id='compose-content';
      const origin=h('div','pa-edit-row pa-origin',h('b','',text.from),h('strong','pa-email',account.email));
      const fields={};
      const writer={env:{attachments:{}}};
      function bind(k,f) {
        fields[k]=f;f.name=k;f.value=draft[k];
        f.addEventListener('input',()=>{draft[k]=f.value;remember();});
        return f;
      }
      function row(k) {
        const f=bind(k,h('input','pa-field'));
        f.type='text';f.id='compose-'+k;
        f.setAttribute('aria-label',text[k]);f.autocomplete='off';f.maxLength=k==='subject'?300:2000;
        if(k==='to') {f.placeholder=t('多个地址用逗号分隔','Separate addresses with commas');f.required=true;}
        const line=h('label','pa-edit-row',h('b','',text[k]),f);
        line.id='compose_'+k;
        return line;
      }
      const to=row('to'),cc=row('cc'),bcc=row('bcc'),subject=row('subject');
      const extra=btn('pa-extra',t('抄送 / 密送','Cc / Bcc'),()=>{cc.hidden=bcc.hidden=!cc.hidden;extra.setAttribute('aria-expanded',String(!cc.hidden));});
      cc.hidden=bcc.hidden=!draft.cc && !draft.bcc;
      extra.setAttribute('aria-expanded',String(!cc.hidden));origin.append(extra);
      const area=bind('text',h('textarea','pa-body'));
      area.id='composebody';area.placeholder=t('撰写正文…','Write a message…');area.setAttribute('aria-label',t('正文','Message'));
      const container=h('div','pa-body-wrap',area);container.id='composebodycontainer';
      const files=h('div','pa-files');
      const upload=h('input');upload.type='file';upload.multiple=true;upload.hidden=true;
      const add=btn('pa-addfile attach',text.attachment,()=>upload.click(),'clip');
      const attachments=h('div','pa-upload',add,upload,h('span','',t('最多 10 个，共 12 MiB','10 files · 12 MiB total')));
      attachments.id='compose-attachments';
      const tip=h('p','pa-local',t('本页暂存草稿，离开页面后清除。','Drafts are kept in this tab until you leave.'));
      const warning=h('div','pa-unsure');warning.hidden=true;
      sheet.append(origin,to,cc,bcc,subject,container,attachments,files,tip,warning);
      edit.append(bar,sheet);view.replaceChildren(edit);
      edit.addEventListener('submit',e=>{e.preventDefault();confirmSend();});
      function remember() {
        if(draft.replyId || draft.files.length || Object.keys(fields).some(k=>draft[k]))drafts.set(id,draft);
        else drafts.delete(id);
        showDraft();
      }
      function drawFiles() {
        writer.env.attachments=draft.files.map(()=>({complete:true}));
        files.replaceChildren();
        draft.files.forEach((file,i)=>{
          const b=btn('pa-file',file.name+' · '+size(file.size),()=>{
            draft.files.splice(i,1);drawFiles();remember();
          },'close');
          b.title=t('移除附件','Remove attachment');files.append(b);
        });
      }
      function addFiles(incoming) {
        if(!alive || !edit.isConnected || draft.busy)return false;
        const next=[...draft.files,...incoming];
        if(next.length>10 || next.reduce((n,f)=>n+f.size,0)>fileCap){say(errorText('upload'),true);return false;}
        draft.files=next;drawFiles();remember();
        return true;
      }
      upload.addEventListener('change',()=>{addFiles(upload.files);upload.value='';});
      writer.addPostmark=file=>addFiles([file]);
      drawFiles();
      if(window.PolarisWriter)window.PolarisWriter.attach(area,writer);
      remember();
      if(parent||draft.to)area.focus({preventScroll:true});else fields.to.focus({preventScroll:true});

      function pendingNotice() {
        warning.replaceChildren();warning.hidden=!draft.uncertain;
        send.disabled=!!draft.uncertain;
        if(!draft.uncertain)return;
        warning.append(h('p','',t('未确认发送结果，请先检查已发送邮件，避免重复投递。','Delivery uncertain. Check Sent before submitting again.')),
          btn('pa-outline',t('我已核实，允许再次提交','I checked Sent. Enable a new submission.'),()=>{
            draft.sendKey=nonce();draft.uncertain=false;pendingNotice();
          }));
      }
      pendingNotice();
      function confirmSend() {
        if(!alive || mode!=='compose' || draft.busy || draft.uncertain || !edit.reportValidity())return;
        for(const k of Object.keys(fields))draft[k]=fields[k].value;
        remember();
        const addresses=[draft.to,draft.cc,draft.bcc].join(',').split(/[,;，；]/).map(x=>x.trim()).filter(Boolean);
        if(!draft.to.trim() || !addresses.length || addresses.length>50 || addresses.some(a=>!/^[^@\s<>"]+@[^@\s<>"]+\.[^@\s<>"]+$/.test(a))){
          say(errorText('bad_address'),true);return;
        }
        const details=h('div','pa-check-address');
        for(const item of ['from','to','cc','bcc','subject']) {
          if(draft[item] || item==='subject')details.append(h('b','',text[item]),h('span','',draft[item]||text.empty));
        }
        details.append(h('b','',t('附件','Files')),h('span','',String(draft.files.length)));
        const verify=h('div','',details);
        if(!draft.text.trim() || !draft.subject.trim())verify.append(h('p','pa-emphasis',t('主题或正文为空，请确认。','Check the empty subject or body.')));
        if(api.demo)verify.append(h('p','pa-emphasis',t('离线演示，不会投递邮件。','Offline demo. Nothing is delivered.')));
        ask(t('确认发件邮箱','Confirm sender'),verify,api.demo?t('模拟发送','Simulate send'):t('确认发送','Send now'),submitMessage);
      }
      async function submitMessage() {
        if(!alive || !edit.isConnected || draft.busy || drafts.get(id)!==draft)return;
        const {from,to,cc,bcc,subject,text:body,replyId,sendKey}=draft;
        const fields={from,to,cc,bcc,subject,text:body,replyId,sendKey,fileCount:draft.files.length};
        draft.busy=true;
        showDraft();
        edit.inert=true;edit.setAttribute('aria-busy','true');send.textContent=t('发送中…','Sending…');
        let delivered=false;
        try {
          await call('send',fields,draft.files);
          delivered=true;
          if(drafts.get(id)===draft)drafts.delete(id);
          if(!alive)return;
          if(edit.isConnected)blank();
          showDraft();
          if(folder==='SENT' || folder==='ALL')load(true,true);
          say(api.demo?t('已模拟发送，没有投递到外部邮箱。','Simulated. No mail was delivered.'):t('已从 ','Sent from ')+account.email);
        } catch(e) {
          draft.uncertain=!['upload','too_large','bad_address','bad_message','changed','permission','reauth','google_rejected','rate_limit'].includes(e.code);
          if(!draft.uncertain)draft.sendKey=nonce();
          if(alive) {
            fail(e);
            if(edit.isConnected) {
              edit.inert=false;edit.removeAttribute('aria-busy');
              send.replaceChildren(icon('send'),api.demo?t('模拟发送','Simulate send'):text.send);
              pendingNotice();
              if(draft.uncertain)warning.scrollIntoView({block:'nearest'});
            }
          }
        } finally {
          draft.busy=false;
          if(alive)showDraft();
          else ctx.delivery(account,delivered);
        }
      }
    }
    const resize=()=>{if(!selected && mode==='list')blank();};
    narrow.addEventListener('change',resize);
    load();
    call('labels').then(result=>{
      if(!alive)return;
      labels=result.labels;drawFolders();
    }).catch(e=>{if(!['reauth','account_missing'].includes(e.code))fail(e);});
    return {compose:()=>compose(),showDraft,dispose:()=>{
      alive=false;listSeq++;clearReader();narrow.removeEventListener('change',resize);
    }};
  };
})();
