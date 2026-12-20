// Build only from the pinned Complete tarball and, for a release, committed source.
// The Markdown editor is rebuilt from its npm lockfile if the patched bundle is missing.
// Production config, databases, developer fixtures and tests are excluded.
'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {execFileSync}=require('node:child_process');
const root=path.resolve(__dirname,'..');
const version='1.7.7', tag='3b774bc6272db5eeb680a802d83eb75d86a6fbb6';
const digest='cc9358a27cda7b3e62c4b6758897bc0f132fe58420d02b2e842be7e10a1dd3fb';
const name='roundcubemail-polaris-'+version+'-pv.4';
const [mode,input,directory]=process.argv.slice(2);
const run=(command,args,opts={})=>execFileSync(command,args,{cwd:root,windowsHide:true,maxBuffer:32*1024*1024,...opts});
const sha=file=>crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const check=(test,why)=>{if(!test)throw Error(why);};
check(input && ['prepare','package'].includes(mode),'Usage: node tools/polaris-build.cjs prepare|package <complete.tar.gz> [output-directory]');
const base=path.resolve(input);
check(sha(base)===digest,'Required Roundcube '+version+' Complete archive SHA-256 mismatch');
const official='roundcubemail-'+version;
const markdownDir='plugins/markdown_editor';
const markdown=markdownDir+'/markdown_editor.min.js';
const patched='8ea8c2c00174a1ce01cda3e37c2c079240418a12e0d5968a2177e25dced278b9';
function markdownAsset() {
  const existing=path.join(root,markdown);
  if(fs.existsSync(existing)){
    const hash=sha(existing);
    if(hash===patched) return fs.readFileSync(existing);
    check(mode!=='prepare'||hash==='ed432d5e664b2060536f1ffc7170915d4ff3d9e03d9b4bbfad708f44977138f5',
      'Local Markdown editor differs from Complete. Back it up before preparing this checkout.');
  }
  const cwd=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'polaris-markdown-'));
  try {
    for(const file of ['package.json','package-lock.json','rollup.config.js','javascript']){
      fs.cpSync(path.join(root,markdownDir,file),path.join(cwd,file),{recursive:true});
    }
    const cli=process.env.npm_execpath || (process.platform==='win32'
      ? path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js') : '');
    run(cli?process.execPath:'npm',[...(cli?[cli]:[]),'ci','--ignore-scripts','--no-audit','--no-fund'],{cwd});
    run(process.execPath,['node_modules/rollup/dist/bin/rollup','-c'],{cwd});
    const built=path.join(cwd,'markdown_editor.min.js');
    check(sha(built)===patched,'Unexpected Markdown editor build. Check the lockfile and toolchain.');
    return fs.readFileSync(built);
  } finally {
    fs.rmSync(cwd,{recursive:true,force:true});
  }
}
const names=run('tar',['-tzf',base],{encoding:'utf8'}).trim().split(/\r?\n/).filter(n=>!n.endsWith('/'));
check(names.every(n=>n.startsWith(official+'/') && !n.split('/').includes('..')),'Unexpected archive path');
const assets=[
  /^vendor\//,/^composer\.lock$/, /^skins\/elastic\/deps\//,/^program\/js\/tinymce\//,
  /^program\/js\/publickey\.js$/, /^plugins\/managesieve\/codemirror\//,
  /^(?:skins\/elastic|program\/js|plugins\/[^/]+)\/.*\.min\.(css|js)$/
];
if(mode==='prepare') {
  const editor=markdownAsset();
  const selected=names.filter(n=>{
    const rel=n.slice(official.length+1);
    return rel!==markdown && assets.some(re=>re.test(rel)) && !fs.existsSync(path.join(root,rel));
  });
  // Avoid Windows command line limits. Some bsdtar releases treat -T - as a literal path.
  if(selected.length) {
    const list=path.join(root,'temp','polaris-assets-'+crypto.randomUUID()+'.txt');
    fs.writeFileSync(list,selected.join('\n')+'\n',{flag:'wx'});
    try {run('tar',['-xzf',base,'--strip-components','1','-T',list]);}
    finally {fs.unlinkSync(list);}
  }
  if(!fs.existsSync(path.join(root,markdown)) || sha(path.join(root,markdown))!==patched){
    fs.writeFileSync(path.join(root,markdown),editor);
  }
  for(const rel of ['vendor/autoload.php','program/js/jquery.min.js','skins/elastic/styles/styles.min.css']){
    check(fs.existsSync(path.join(root,rel)),'Incomplete dependencies: '+rel);
  }
  console.log(selected.length+' missing dependency files installed from the verified archive.');
} else {
  check(run('git',['rev-parse',version+'^{commit}'],{encoding:'utf8'}).trim()===tag,'Upstream tag mismatch');
  run('git',['merge-base','--is-ancestor',tag,'HEAD']);
  const notices=['LICENSE.md','THIRD_PARTY_NOTICES.md','docs/LICENSE.md','docs/SECURITY.md'];
  const allowed=['README.md','docs/POLARIS.md','docs/images/polaris-desk.png',...notices,'config/defaults.inc.php','config/config.inc.php.sample',
    'bin/polaris-db.php','program/lib/Roundcube/db/sqlite.php','SQL/sqlite.initial.sql','SQL/mysql.initial.sql','SQL/postgres.initial.sql',
    'program/include/rcmail_action.php','program/js/polaris_editor.js',
    'plugins/polaris_accounts','skins/polaris'];
  check(!run('git',['status','--porcelain','--',...allowed,markdownDir,'SECURITY.md'],{encoding:'utf8'}).trim(),'Commit the release changes first.');
  const manifest=run('git',['ls-tree','--name-only','-r','HEAD','--',...allowed,'SECURITY.md'],{encoding:'utf8'}).trim().split(/\r?\n/);
  if(manifest.includes('SECURITY.md')) allowed.push('SECURITY.md');
  check(notices.every(n=>manifest.includes(n)),'Missing license, attribution or reporting documentation');
  check(manifest.length>30 && !manifest.some(n=>/(^|\/)config\.inc\.php$|(^|\/)\.env|\.(?:db|sqlite3?|log|bak|pfx|p12|pem|key)$/i.test(n)),'Unexpected release contents');
  const output=path.resolve(directory||path.join(root,'dist'));
  const stage=path.join(output,name);
  fs.mkdirSync(output,{recursive:true});
  check(!fs.existsSync(stage) && !fs.existsSync(stage+'.tar.gz'),'Use a fresh output directory.');
  const editor=markdownAsset();
  fs.mkdirSync(stage);
  run('tar',['-xzf',base,'-C',stage,'--strip-components','1']);
  run('tar',['-xf','-','-C',stage],{input:run('git',['archive','--format=tar','HEAD','--',...allowed])});
  fs.writeFileSync(path.join(stage,markdown),editor);
  check(!fs.existsSync(path.join(stage,'config/config.inc.php')),'Local configuration must not ship');
  for(const engine of ['sqlite','mysql','postgres']){
    const file='SQL/'+engine+'.initial.sql';
    const sql=f=>fs.readFileSync(path.join(stage,f),'utf8').replace(/\r/g,'').trim();
    check(sql(file).includes(sql('plugins/polaris_accounts/'+file)),engine+' schema mismatch');
  }
  run('tar',['-czf',stage+'.tar.gz','-C',output,name]);
  const source=path.join(output,name+'-source.zip');
  check(!fs.existsSync(source),'Source archive already exists');
  run('git',['archive','--format=zip','--output='+source,'--prefix='+name+'/','HEAD']);
  for(const file of [stage+'.tar.gz',source])console.log(sha(file)+'  '+path.basename(file));
}
