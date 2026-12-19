// A small loopback fixture for the UI smoke tests. No actual account or SMTP.
'use strict';
const net = require('node:net');
const letters = require('../../demo/letters.js');
const encode = v => '=?UTF-8?B?' + Buffer.from(v).toString('base64') + '?=';
const literal = v => '{' + Buffer.byteLength(v) + '}\r\n' + v;
const folders = ['INBOX','Drafts','Sent','Junk','Trash','Archive'];
function createMessage([name,subject,clock,flags,content], i) {
  const uid = letters.length - i, attachment = flags.includes('A');
  const [hour,minute] = clock.split(':').map(Number);
  const date = new Date();
  date.setDate(date.getDate() - (i < 5 ? 0 : i < 9 ? 1 : i < 11 ? 2 : 3));
  date.setHours(hour,minute,0,0);
  const iso = date.toUTCString().replace('GMT','+0000');
  const internal = iso.slice(5,16).replaceAll(' ','-')+iso.slice(16);
  const plain = 'Content-Type: text/plain; charset=UTF-8\r\nContent-Transfer-Encoding: 8bit\r\n';
  const file = 'Content-Type: text/plain; name="report.txt"\r\nContent-Disposition: attachment; filename="report.txt"\r\nContent-Transfer-Encoding: 8bit\r\n';
  const sample = 'Polaris-VI / Local sample only.\r\n';
  const header = [
    'From: ' + encode(name) + ' <team' + uid + '@polaris.example>',
    'To: lin@polaris.example',
    'Subject: ' + encode(subject), 'Date: ' + iso,
    'Message-ID: <sample-' + uid + '@polaris.example>', 'MIME-Version: 1.0',
    attachment ? 'Content-Type: multipart/mixed; boundary="local-sample"\r\n' : plain, ''
  ].join('\r\n');
  const body = content.replace(/\n/g,'\r\n') + '\r\n';
  const raw = attachment ? '--local-sample\r\n' + plain + '\r\n' + body + '--local-sample\r\n' + file + '\r\n' + sample + '--local-sample--\r\n' : body;
  const structure = '("TEXT" "PLAIN" ("CHARSET" "UTF-8") NIL NIL "8BIT" ' + Buffer.byteLength(body) + ' ' + body.split('\n').length + ' NIL NIL NIL NIL)';
  const struct = attachment ? '(' + structure + '("TEXT" "PLAIN" ("NAME" "report.txt") NIL NIL "8BIT" ' + Buffer.byteLength(sample) + ' 1 NIL ("ATTACHMENT" ("FILENAME" "report.txt")) NIL NIL) "MIXED" ("BOUNDARY" "local-sample") NIL NIL NIL)' : structure;
  const state = new Set();
  if (!flags.includes('U')) state.add('\\Seen');
  if (flags.includes('F')) state.add('\\Flagged');
  if (flags.includes('R')) state.add('\\Answered');
  return {uid, name, subject, header, raw, internal, struct, attachment, state,
    part: field => !field ? header + raw : /HEADER/i.test(field) ? header :
      /MIME/i.test(field) ? (field.startsWith('2') ? file : plain) + '\r\n' :
      field === 'TEXT' ? raw : field === '2' ? sample : body};
}
function selected(list,seq) {
  const num = n => n === '*' ? list.length : +n;
  return list.filter(m => seq.split(',').some(s=>{
    const [a,b=a] = s.split(':').map(num);
    return m.uid >= Math.min(a,b) && m.uid <= Math.max(a,b);
  }));
}
function fixture() {
  const inbox = letters.map(createMessage);
  const contents = name => name.toUpperCase() === 'INBOX' ? inbox : [];
  const connections = new Set();
  const server = net.createServer(socket => {
    connections.add(socket);
    socket.on('close',()=>connections.delete(socket));
    socket.on('error',()=>socket.destroy());
    socket.setEncoding('utf8');
    const send = s => socket.write(s+'\r\n');
    let buf='', list=[], authenticated=false;
    function line(s) {
      const match = s.match(/^(\S+) (?:UID )?([A-Z]+)(?: (.*))?$/i);
      if (!match) return send('* BAD command');
      const [,tag,key,args=''] = match, cmd=key.toUpperCase();
      const first = (args.match(/^"([^"]*)"|^(\S+)/)||[]).slice(1).find(Boolean) || '';
      if (process.env.TRACE && cmd!=='LOGIN') console.log(cmd,args.slice(0,240));
      const status = name => {
        const mails = contents(name);
        send('* STATUS "' + name + '" (MESSAGES ' + mails.length + ' RECENT 0 UNSEEN ' +
          mails.filter(m=>!m.state.has('\\Seen')).length + ' UIDNEXT ' + (mails.length+1) + ' UIDVALIDITY 1)');
      };
      if (!authenticated && !['LOGIN','CAPABILITY','LOGOUT','ID','NOOP'].includes(cmd)) return send(tag+' NO Login first');
      switch (cmd) {
        case 'CAPABILITY': send('* CAPABILITY IMAP4rev1 SORT NAMESPACE QUOTA'); break;
        case 'LOGIN':
          if (!/^"?(?:lin|alex)@polaris\.example"? "?demo"?$/i.test(args)) return send(tag+' NO Mock user only');
          authenticated=true; break;
        case 'LOGOUT':
          send('* BYE Goodbye'); send(tag+' OK logout'); return socket.end();
        case 'NAMESPACE': send('* NAMESPACE (("" "/")) NIL NIL'); break;
        case 'LIST': case 'LSUB':
          if (args.endsWith(' ""')) send('* LIST (\\Noselect) "/" ""');
          else for (const name of folders) send('* '+cmd+' (\\HasNoChildren) "/" "'+name+'"');
          break;
        case 'STATUS': status(first); break;
        case 'GETQUOTAROOT':
          send('* QUOTAROOT "INBOX" ""'); send('* QUOTA "" (STORAGE 1572864 10485760)'); break;
        case 'SELECT': case 'EXAMINE':
          list = contents(first);
          send('* FLAGS (\\Seen \\Flagged \\Answered \\Deleted \\Draft)');
          send('* '+list.length+' EXISTS'); send('* 0 RECENT');
          send('* OK [UIDVALIDITY 1] valid'); send('* OK [UIDNEXT '+(list.length+1)+'] next');
          return send(tag+' OK [READ-WRITE] selected');
        case 'SEARCH': case 'SORT': {
          let hits = list.filter(m => !(/\bUNSEEN\b/i.test(args) && m.state.has('\\Seen')) &&
            !(/\bFLAGGED\b/i.test(args) && !m.state.has('\\Flagged')) &&
            !(/HEADER Content-Type/i.test(args) && !m.attachment));
          if (!/\bREVERSE\b/i.test(args)) hits = hits.slice().reverse();
          send('* '+cmd+(hits.length?' '+hits.map(m=>m.uid).join(' '):'')); break;
        }
        case 'STORE':
          for (const m of selected(list, first)) {
            for (const flag of args.match(/\\[A-Za-z]+/g)||[]) {
              const std = ['\\Seen','\\Flagged','\\Deleted','\\Answered'].find(s=>s.toLowerCase()===flag.toLowerCase());
              if (std) m.state[args.includes('-FLAGS')?'delete':'add'](std);
            }
          }
          break;
        case 'FETCH':
          for (const m of selected(list,first)) {
            const fields = ['UID '+m.uid];
            if (/\bFLAGS\b/i.test(args)) fields.push('FLAGS ('+[...m.state].join(' ')+')');
            if (/RFC822.SIZE/i.test(args)) fields.push('RFC822.SIZE '+Buffer.byteLength(m.header+m.raw));
            if (/INTERNALDATE/i.test(args)) fields.push('INTERNALDATE "'+m.internal+'"');
            if (/BODYSTRUCTURE/i.test(args)) fields.push('BODYSTRUCTURE '+m.struct);
            for (const [,field,limit] of args.matchAll(/BODY(?:\.PEEK)?\[([^\]]*)\](?:<0\.(\d+)>)?/gi)) {
              fields.push('BODY['+field+']'+(limit?'<0>':'')+' '+literal(m.part(field)));
            }
            send('* '+m.uid+' FETCH ('+fields.join(' ')+')');
          }
          break;
        case 'CLOSE': case 'NOOP': case 'CHECK': case 'ID': case 'UNSELECT': break;
        default: return send(tag+' BAD Unsupported in fixture');
      }
      send(tag+' OK '+cmd+' complete');
    }
    send('* OK Polaris test fixture');
    socket.on('data', data=>{
      const lines = (buf+data).split('\r\n');
      buf = lines.pop();
      for (const s of lines) line(s);
    });
  });
  return {server, connections};
}
module.exports={fixture};
