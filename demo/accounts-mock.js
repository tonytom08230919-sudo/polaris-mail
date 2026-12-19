/* Synthetic local mailbox. This file is excluded from the plugin and skin archives. */
(() => {
  'use strict';
  const {mount,h,icon,btn,dialog,fail}=window.PolarisAccounts;
  const seed=JSON.parse(document.getElementById('sample').textContent);
  const names=['lin@polaris.example','lin.field@gmail.example','bei.archive@gmail.example','chen.studio@gmail.example','north.station@gmail.example'];
  const accounts=new Map(),letters=new Map();
  const labels=[{id:'Label_1',name:'北方观测'},{id:'Label_2',name:'资料交接'}];
  function add(i) {
    const id=i?'sample-'+i:'primary';
    const email=names[i],provider=i?'gmail':'imap';
    accounts.set(id,{id,email,provider,status:'connected'});
    const records=new Map();
    const titles=['组织简报 · ','','文库 · ','工作室 · ','观测点 · '];
    seed.forEach((row,index)=>{
      const key='letter'+(index+1);
      const address=row.from.match(/<([^<>]+)>/)?.[1]||'';
      const body=(!i?'组织邮箱的示例来信。\n\n':i>1?'资料接收确认。\n\n':'')+row.text;
      const files=row.file?[{index:0,name:row.file,size:new Blob([row.content]).size,blob:new Blob([row.content],{type:'application/octet-stream'})}]:[];
      records.set(key,{accountId:id,provider,id:key,threadId:key,key:provider+':'+id+':'+key,
        from:row.from,to:email,cc:'',subject:titles[i]+row.subject,text:body,replyTo:address,files,
        unread:Boolean(row.unread),starred:Boolean(row.starred),inInbox:!row.archived,inTrash:false,
        receivedAt:Math.floor(Date.now()/1000)-index*11500-1200,snippet:body.replace(/\n/g,' '),label:row.label});
    });
    letters.set(id,records);
    return id;
  }
  [0,1,2].forEach(add);
  const api={
    demo:true,
    authorize(existing) {
      return new Promise(resolve=>{
        const d=dialog('模拟接入 Gmail');
        d.addEventListener('close',()=>resolve(null),{once:true});
        const options=h('div','demo-option',h('p','','选择一个示例邮箱体验绑定。仅在本页生效，无需 Google 账号或密码。'));
        let count=0;
        names.forEach((email,i)=>{
          if(!i)return;
          const id='sample-'+i;
          if(existing?existing!==id:accounts.has(id))return;
          count++;
          options.append(btn('pa-outline',email,()=>{
            resolve(existing||add(i));d.close();
          },'plus'));
        });
        if(!count)options.append(h('p','','示例邮箱均已绑定，可先解绑一个再试。'));
        d.append(options);
      });
    },
    async request(op,f={},files=[]) {
      const accountId=f.account;
      if(op==='accounts')return {accounts:[...accounts.values()]};
      const records=letters.get(accountId);
      if(!records||!accounts.has(accountId))throw fail('account_missing');
      const msg=records.get(f.message);
      switch(op) {
        case 'labels':return {accountId,labels};
        case 'unlink':accounts.delete(accountId);letters.delete(accountId);return {accountId,result:'local'};
        case 'inbox':
        case 'list': {
          const all=[...records.values()].filter(m=>{
            const ok=({INBOX:m.inInbox,ALL:true,STARRED:m.starred,SENT:m.sent||false,TRASH:m.inTrash,SPAM:false})[f.folder]??(m.label===f.folder);
            if(!ok || (f.folder!=='TRASH' && m.inTrash))return false;
            return f.q.toLowerCase().split(/\s+/).every(part=>({
              'is:starred':m.starred,'is:unread':m.unread,'has:attachment':!!m.files.length
            })[part]??[m.subject,m.from,m.to,m.text].join(' ').toLowerCase().includes(part));
          }).sort((a,b)=>b.receivedAt-a.receivedAt);
          const start=Number(f.cursor||0), end=start+f.limit;
          return {schema:1,accountId,messages:all.slice(start,end).map(m=>({...m})),nextCursor:all.length>end?String(end):null};
        }
        case 'read':if(!msg)throw fail('message_missing');return {...msg};
        case 'download':return msg.files[f.index].blob;
        case 'change': {
          const update={read:{unread:false},unread:{unread:true},star:{starred:true},unstar:{starred:false},
            archive:{inInbox:false},inbox:{inInbox:true},trash:{inTrash:true},untrash:{inTrash:false}};
          Object.assign(msg,update[f.action]);return {accountId};
        }
        case 'send': {
          const id=f.sendKey;
          records.set(id,{id,accountId,subject:f.subject,to:f.to,from:f.from,cc:f.cc,text:f.text,unread:false,starred:false,
            replyTo:f.to,sent:true,snippet:f.text,receivedAt:Math.floor(Date.now()/1000),
            files:files.map((file,index)=>({name:file.name,index,size:file.size,blob:file}))});
          return {id,accountId};
        }
        default:throw fail('bad_action');
      }
    }
  };
  const app=mount(document.getElementById('pa-root'),api);
  const home=document.getElementById('demo-home'),center=document.getElementById('demo-center');
  home.prepend(icon('inbox'));center.prepend(icon('switch'));
  center.onclick=app.manage;
  home.onclick=()=>app.select('primary');
  const day=document.getElementById('demo-theme'),mobile=document.getElementById('demo-mobile');
  const change=()=>{
    const on=document.documentElement.classList.contains('dark-mode');
    day.replaceChildren(icon(on?'globe':'star'),on?'日间模式':'夜间模式');
    mobile.textContent=on?'日间模式':'夜间模式';
  };
  day.onclick=mobile.onclick=()=>{document.documentElement.classList.toggle('dark-mode');change();};
  change();
})();
