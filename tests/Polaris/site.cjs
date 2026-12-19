// A throwaway copy of the fork (or explicitly selected release). No real credentials or mail.
'use strict';
const fs = require('node:fs');
const {spawn, execFileSync} = require('node:child_process');
const path = require('node:path');
const net = require('node:net');
const {once} = require('node:events');
const {fixture} = require('./imap.cjs');
const temp = process.env.POLARIS_TEST_ROOT || path.resolve(__dirname, '../../temp/polaris-tests');
fs.mkdirSync(temp,{recursive:true});
const php = process.env.POLARIS_PHP || path.join(temp, 'php/php.exe');

async function listen(s) {
  s.listen(0, '127.0.0.1');
  await once(s, 'listening');
  return s.address().port;
}
async function site(version, work, opts = {}) {
  if (!['1.6.22','1.7.7'].includes(version)) throw Error('unexpected version');
  const old = version.startsWith('1.6');
  const source = process.env.POLARIS_TEST_RELEASE || path.resolve(__dirname,'../..');
  const root = old ? path.join(temp, 'roundcubemail-' + version) : fs.mkdtempSync(path.join(temp,'polaris-site-'));
  if (!old) {
    for (const name of ['bin','SQL','vendor','config','plugins','program','public_html','skins','index.php','composer.json']) {
      fs.cpSync(path.join(source,name),path.join(root,name),{recursive:true,
        filter:src=>!/^config\.inc\.php(?:\..+)?$/.test(path.basename(src)) || /\.(dist|sample)$/.test(src)});
    }
    for(const name of ['logs','temp'])fs.mkdirSync(path.join(root,name));
  }
  const config = path.join(root, 'config/config.inc.php');
  if (fs.existsSync(config) && !fs.readFileSync(config, 'utf8').startsWith('<?php // Polaris local test')) throw Error('Existing Roundcube config!');
  const args = process.env.POLARIS_PHP ? [] : ['-n', '-d', 'extension_dir=' + path.join(temp,'php/ext'),
    ...['mbstring','openssl','pdo_sqlite','intl','fileinfo','exif','curl','zip','sodium','gd'].flatMap(x=>['-d','extension='+x])];
  args.push('-d','display_errors=0','-d','log_errors=1','-d','date.timezone=Asia/Shanghai','-d','memory_limit=256M');
  const db = opts.accounts ? 'temp/polaris-accounts-' + require('node:crypto').randomUUID() + '.db' : 'temp/polaris-fixture.db';
  if (old && !fs.existsSync(path.join(root,db))) {
    execFileSync(php,[...args, '-r', '$db = new PDO("sqlite:' + db + '");$db->exec(file_get_contents("SQL/sqlite.initial.sql"));'],{cwd:root,stdio:'inherit',windowsHide:true});
  }
  if(old)fs.cpSync(process.env.POLARIS_TEST_SKIN || path.resolve(__dirname,'../../skins/polaris'),path.join(root,'skins/polaris'),{recursive:true});
  const env = {...process.env, POLARIS_FIXTURE_KEY:require('node:crypto').randomBytes(12).toString('hex')};
  const extra = [];
  if (opts.accounts) {
    const plugin = path.join(root, 'plugins/polaris_accounts');
    if(old) {
      fs.cpSync(process.env.POLARIS_TEST_PLUGIN || path.resolve(__dirname,'../../plugins/polaris_accounts'), plugin, {recursive:true});
      extra.push("$config['plugins'][] = 'polaris_accounts';");
    }
    extra.push("$config['http_client'] = ['handler' => require " + JSON.stringify(path.resolve(__dirname, 'google-mock.php').replaceAll('\\','/')) + "];");
    if(opts.prefix)extra.push("$config['db_prefix'] = 'north_';");
    if (opts.secure) extra.push("$config['use_secure_urls'] = 16;");
    if (opts.elastic) extra.push("$config['skin'] = 'elastic';");
    Object.assign(env, {
      POLARIS_GOOGLE_CLIENT_ID:opts.disabled ? '' : 'mock.apps.googleusercontent.com',
      POLARIS_GOOGLE_CLIENT_SECRET:'test-only',
      POLARIS_MAIL_KEY:require('node:crypto').randomBytes(32).toString('base64'),
      POLARIS_MOCK:path.join(root, db + '.json')
    });
    args.push('-d','upload_max_filesize=12M','-d','post_max_size=15M');
    fs.writeFileSync(env.POLARIS_MOCK, '{}');
  }
  const reserve = net.createServer();
  const port = await listen(reserve);
  reserve.close();
  const {server, connections} = fixture();
  let web;
  try {
    const imap = await listen(server);
    fs.writeFileSync(config, [
      '<?php // Polaris local test',
      '$config = [];',
      "$config['db_dsnw'] = 'sqlite:///' . str_replace(chr(92), '/', dirname(__DIR__)) . '/" + db + "';",
      "$config['imap_host'] = '127.0.0.1:" + imap + "';",
      "$config['imap_auth_type'] = null;",
      "$config['smtp_host'] = '127.0.0.1:1';",
      "$config['des_key'] = getenv('POLARIS_FIXTURE_KEY');",
      ...(old?["$config['product_name'] = '北极星个人邮件系统';","$config['skin'] = 'polaris';"]:[]),
      "$config['language'] = 'zh_CN';",
      "$config['timezone'] = 'Asia/Shanghai';",
      ...(old||!opts.accounts?["$config['plugins'] = ['archive', 'zipdownload'];"]:[]),
      "$config['archive_mbox'] = 'Archive';",
      "$config['login_rate_limit'] = 0;",
      "$config['imap_timeout'] = 5;",
      "$config['session_lifetime'] = 60;",
      "$config['display_product_info'] = 0;",
      ...extra
    ].join('\n'));
    const host = '127.0.0.1:' + port;
    env.POLARIS_GOOGLE_REDIRECT_URI = 'http://' + host + '/?_task=polaris&_action=callback';
    const cli=(...params)=>execFileSync(php,[...args,...params],{cwd:root,env,stdio:'inherit',windowsHide:true});
    if (!old) {
      if (opts.upgrade) {
        const file=path.join(root,'SQL/sqlite.initial.sql');
        const original=fs.readFileSync(file,'utf8');
        const previous=original.replace(/-- Polaris-VI \/ Gmail[\s\S]*?(?=INSERT INTO system)/,'');
        if(previous===original || previous.includes('polaris_accounts'))throw Error('Bad upgrade fixture');
        fs.writeFileSync(file,previous);
        cli('-r','define("INSTALL_PATH", getcwd()."/");require "program/include/clisetup.php";rcmail_utils::db();');
        cli('-r','$db = new PDO("sqlite:".$argv[1]);$db->prepare("INSERT INTO users(user_id,username,mail_host,preferences) VALUES (?,?,?,?)")->execute([5,"existing@polaris.example","127.0.0.1","keep-me"]);',db);
        fs.writeFileSync(file,original);
      } else cli('bin/polaris-db.php','--check'); // SQLite creates the schema on its first connection
      cli('bin/polaris-db.php','--install');
      cli('bin/polaris-db.php','--install');
      cli('bin/polaris-db.php','--check');
      if (opts.upgrade)cli('-r','$db=new PDO("sqlite:".$argv[1]);if($db->query("SELECT preferences FROM users WHERE user_id=5")->fetchColumn()!=="keep-me")exit(5);',db);
      const list=JSON.parse(execFileSync(php,[...args,'-r',
        '$d=new PDO("sqlite:".$argv[1]);echo json_encode($d->query("SELECT name FROM sqlite_master WHERE type = \'table\'")->fetchAll(PDO::FETCH_COLUMN));',db],
        {cwd:root,env,windowsHide:true,encoding:'utf8'}));
      if(opts.prefix && list.includes('users'))throw Error('SQLite created duplicate unprefixed tables');
      for(const table of ['users','polaris_accounts','polaris_requests']){
        if(!list.includes((opts.prefix?'north_':'')+table))throw Error('Missing table: '+table);
      }
    } else if (opts.accounts) {
      cli('bin/initdb.sh','--dir=plugins/polaris_accounts/SQL');
    }
    const log = fs.openSync(path.join(temp,version+'.log'),'w');
    web = spawn(php, [...args, '-S', host, '-t', old ? root : path.join(root,'public_html'),
      ...(old || opts.secure ? [path.join(__dirname, 'router.php')] : [])], {
      cwd:root, stdio:['ignore','ignore',log], windowsHide:true,
      env
    });
    fs.closeSync(log);
    const url = 'http://' + host + '/';
    for (let n = 0; n < 50; n++) {
      try { if ((await fetch(url)).ok) return await work(url,version,temp,{mock:env.POLARIS_MOCK,db:path.join(root,db),php,args,root}); }
      catch (err) { if (!err.cause || err.cause.code !== 'ECONNREFUSED') throw err; }
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    throw Error('Local fixture not responding. See ' + version + '.log');
  } finally {
    if (web && web.exitCode === null) web.kill();
    for (const sock of connections) sock.destroy();
    server.close();
  }
}
module.exports={site,temp};
