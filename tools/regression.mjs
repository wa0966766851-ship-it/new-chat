import fs from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {isDeepStrictEqual} from 'node:util';

process.chdir(path.resolve(import.meta.dirname,'..'));
const scripts=JSON.parse(fs.readFileSync('package.json','utf8')).scripts;
function expand(key,parents=[]) {
  if(parents.includes(key))throw Error('循環測試命令 '+key);
  return scripts[key].split(' && ').flatMap(cmd=>{
    if(/^npm run [\w:-]+$/.test(cmd))return expand(cmd.slice(8),[...parents,key]);
    if(!/^node [\w./ -]+$/.test(cmd))throw Error('無法安全展開命令 '+cmd);
    return [cmd];
  });
}
const tasks=expand('test');
const from=process.argv[2];
let cursor=from ? tasks.findIndex(cmd=>cmd.split(' ').includes(from)) : 0;
if(cursor<0) throw Error('找不到起點 '+from);
const jobs=Number(process.argv[3]??1);
if(![1,2,3].includes(jobs))throw Error('並行數限 1 至 3');
fs.mkdirSync('.tmp-testlogs',{recursive:true});
const folder=fs.mkdtempSync('.tmp-testlogs/regression-');
console.log(folder,cursor,tasks.length);
fs.writeFileSync(path.join(folder,'plan.json'),JSON.stringify(tasks,null,2));
let failed=0;
async function run(i) {
  const args=tasks[i].split(' ').slice(1);
  const log=path.join(folder,i+'.log');
  let compare;
  if(args.includes('scripts/audit_seerapi_effect_catalog.ts')) {
    compare=args.pop();
    args.push(path.join(folder,'effects_catalog.json'));
    fs.copyFileSync(compare.replace(/\.json$/,'_groups.json'),path.join(folder,'effects_catalog_groups.json'));
  } else if(args.some(a=>a.startsWith('scripts/pack_'))&&!args.includes('--check'))args.push('--check');
  const fd=fs.openSync(log,'wx');
  let ok=false;
  try {
    const child=spawn(process.execPath,args,{stdio:['ignore',fd,fd],windowsHide:true,
      env:{...process.env,DSH_TEST_FAST:'1'}});
    const [code]=await once(child,'close');
    ok=code===0;
    if(ok && compare) {
      for(const suffix of ['.json','_summary.json','_groups.json']){
        const read=f=>JSON.parse(fs.readFileSync(f.replace(/\.json$/,suffix),'utf8'));
        if(!isDeepStrictEqual(read(compare),read(args.at(-1))))throw Error('稽核結果不一致 '+suffix);
      }
    }
  }catch(e){ok=false;fs.writeSync(fd,String(e));}
  finally{fs.closeSync(fd);}
  if(!ok)failed++;
  const line=[ok?'PASS':'FAIL',i,tasks[i]].join(' ');
  fs.appendFileSync(path.join(folder,'results.log'),line+'\n');
  console.log(line);
}
await Promise.all(Array.from({length:jobs},async()=>{
  while(cursor<tasks.length)await run(cursor++);
}));
if(failed)process.exitCode=1;
