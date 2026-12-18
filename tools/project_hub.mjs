import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {unzipSync} from 'fflate';
import assert from 'node:assert/strict';
import {storageInventory} from './workspace_storage.mjs';

process.chdir(path.resolve(import.meta.dirname,'..'));
const read=f=>fs.readFileSync(f,'utf8');
const scripts=JSON.parse(read('package.json')).scripts;
const [command='help',...args]=process.argv.slice(2);
const query=args.join(' ').trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const git=(...a)=>execFileSync('git',['-c','core.quotePath=false',...a],{encoding:'utf8',maxBuffer:32*1024*1024}).trimEnd();
const files=(...dirs)=>git('ls-files','--cached','--others','--exclude-standard','-z','--',...dirs)
  .split('\0').filter(f=>f&&fs.existsSync(f)&&!/(^|\/)(archive|node_modules|dist|build|_修正前備份)\//.test(f));
const match=(s,q=query)=>s.toLowerCase().includes(q.toLowerCase());
const intro=['AGENTS.md','docs/README.md','docs/現行工作清單.md','docs/精靈清單_權威事實源.md','docs/guides/精靈建立與動畫整合流程.md'];
function archive(){
  const base='docs/archive/';
  const entries=new Map();
  const list=JSON.parse(read(base+'history-manifest.json'));
  for(const name of fs.readdirSync(base).filter(n=>/^歷史開發紀錄.*\.zip$/.test(n))){
    const zip=unzipSync(fs.readFileSync(base+name));
    for(const row of list)if(Object.hasOwn(zip,row.path)){
      const data=zip[row.path];
      assert.equal(data.length,row.bytes,row.path);
      assert.equal(sha(data),row.sha256.toLowerCase(),row.path);
      entries.set(row.path,Buffer.from(data).toString('utf8'));
    }
  }
  assert.equal(entries.size,list.length,'歷史清單與原文不符');
  return entries;
}
function history(){
  const entries=archive();
  const unique=new Set();
  const buckets=new Map();
  const docs=files('docs','CHANGELOG.md').filter(f=>/\.(md|txt|log)$/i.test(f)&&fs.statSync(f).size<4e6);
  for(const [origin,rows] of [['封存',entries],['文件',docs.map(f=>[f,read(f)])]]){
    for(const [file,body] of rows){
      const id=sha(body); if(unique.has(id))continue;
      unique.add(id);
      const date=file.match(/20\d\d[-_]?\d\d[-_]?\d\d/)?.[0].replace(/\D/g,'')??'未標日期';
      const key=date.slice(0,6); buckets.set(key,(buckets.get(key)||0)+1);
      if(!query)continue;
      const lines=body.split(/\r?\n/),i=lines.findIndex(l=>match(l));
      if(i<0&&!match(file))continue;
      console.log(origin,file,i<0?'':(i+1)+' '+lines[i].trim().slice(0,140));
    }
  }
  console.log('歷史備查，不能代替現行指示。ZIP 校驗',entries.size,'文件索引',docs.length,'去重後',unique.size);
  if(!query)console.table(Object.fromEntries([...buckets].sort()));
  console.log(git('log','--all','-15','--format=%cs %h %s',...(query?['--fixed-strings','--grep='+query]:[])));
}
function elf(){
  if(!query)throw Error('請提供精靈 ID 或名稱');
  const rows=read(intro[3]).split(/\r?\n/).filter(line=>/^\|\s*\d+\s*\|/.test(line)).map(l=>l.split('|').map(x=>x.trim()))
    .filter(c=>c[2]===query||match(c[3]));
  console.log(intro.join('\n'));
  for(const row of rows)console.log('名冊',row.slice(1,-1).join(' / '));
  const keys=[...new Set([query,...rows.flatMap(c=>[c[2],c[3]])])];
  const normalize=s=>s.replace(/[.·．\s]/g,'').toLowerCase();
  const normalized=keys.map(normalize);
  const includes=s=>{
    const name=normalize(s);
    return normalized.some(k=>name.includes(k));
  };
  const checks=keys.map(k=>{
    if(!/^\d+$/.test(k))return line=>line.includes(k);
    const re=new RegExp('(?<![0-9])'+k+'(?![0-9])');
    return line=>re.test(line);
  });
  for(const f of files('elf_source_files/elf_files','src/data','src/battle','src/blocks','tests','src/effects')){
    if(f.startsWith('tests/fixtures/')||!/\.(ts|tsx|txt|mjs|json)$/.test(f)||/packed|compressed|\.generated|\.deferred|\.homepage|legacy|codex\.json|blockLibrary\.json/.test(f))continue;
    if(f.endsWith('.txt')){
      if(includes(path.basename(f)))console.log('原文',f,sha(fs.readFileSync(f)));
      continue;
    }
    const data=read(f);
    const i=data.split('\n').findIndex(line=>checks.some(test=>test(line)));
    if(i>=0&&/Source\.(ts|json)$/i.test(f))console.log('原文候選',f,sha(fs.readFileSync(f)));
    if(i>=0||includes(f)) console.log(f.startsWith('tests/')?'驗證':'實作',f,i>=0?i+1:'');
  }
  console.log('請核對原文、觸發、條件、施加者、持有者、目標、數值、期限和失敗分支。檔案命中僅供定位。');
}
function run(args){
  const r=spawnSync(process.execPath,args,{stdio:'inherit',env:{...process.env,DSH_TEST_FAST:'1'}});
  if(r.status!==0)throw r.error??Error('步驟失敗 '+args.join(' '));
}
function npm(name){
  if(!process.env.npm_execpath)throw Error('請從 npm run dev:hub 啟動');
  run([process.env.npm_execpath,'run',name]);
}
function verify(){
  for(const f of intro)assert.ok(fs.statSync(f).size,f);
  console.log('歷史 SHA-256 核對',archive().size);
  for(const f of ['pack_effect_data','pack_reviewed_kits','pack_legacy_corrections','pack_official_catalog']){
    run(['--import','tsx','scripts/'+f+'.ts','--check']);
  }
}
switch(command){
  case 'storage':{
    const rows=storageInventory(process.cwd());
    console.log('只讀盤點。MiB 為檔案邏輯大小，未扣除硬連結，不能視為可回收空間。');
    console.table(rows.map(({bytes,...row})=>({...row,MiB:+(bytes/1048576).toFixed(2)})));
    if(rows.some(row=>row.errors))process.exitCode=1;
    break;
  }
  case 'inventory':run(['tools/repository_audit.mjs',...(query?[query]:[])]);break;
  case 'targeting':{
    for(const dir of ['src/engine','src/battle','src/blocks','src/effects','src/components','src/online']){
      let hits=0,count=0;
      for(const file of files(dir).filter(f=>/\.tsx?$/.test(f))){
        const n=read(file).match(/\b(?:ctx|context)\.(?:opp|target|targetSide)\b|\b(?:p1ActiveIndex|p2ActiveIndex)\b/g)?.length??0;
        if(n){count++;hits+=n;if(query&&match(file))console.log(file,n);}
      }
      console.log(dir,'候選檔',count,'命中',hits);
    }
    break;
  }
  case 'tools':
    for(const [key,val] of Object.entries(scripts))if(match(key+' '+val))console.log('npm run '+key,'→',val.length>190?val.slice(0,186)+' …':val);
    for(const f of files('tools','scripts').filter(f=>/\.(mjs|cjs|ts|mts|ps1|py|js)$/.test(f)&&match(f)))console.log(f);
    break;
  case 'history':history();break;
  case 'elf':elf();break;
  case 'verify':verify();break;
  case 'check':{
    const tests=files('tests').filter(f=>/\.test\.(mjs|ts|tsx)$/.test(f)&&match(f));
    if(!query||!tests.length)throw Error('請指定測試檔關鍵字，例 glaurui');
    npm('data:kit-pack');verify();
    for(const test of tests)run(['--import','tsx',test]);
    npm('lint');break;
  }
  case 'status':
    console.log(git('status','-sb').split('\n')[0],git('rev-parse','--short','HEAD'));
    console.log(git('worktree','list'));
    console.log('本機追蹤的 origin/main 與 HEAD 各自獨有提交',git('rev-list','--left-right','--count','origin/main...HEAD'));
    console.log('工作樹變更項目',git('status','--porcelain').split('\n').filter(Boolean).length);
    break;
  default:
    console.log('npm run dev:hub -- status | storage | elf <名稱或ID> | tools [關鍵字] | history [關鍵字] | inventory [基準 SHA] | targeting [路徑] | verify | check <測試檔關鍵字>');
    if(command!=='help')process.exitCode=2;
}
