import {execFileSync} from 'node:child_process';
import path from 'node:path';
import fs from 'node:fs';
process.chdir(path.resolve(import.meta.dirname,'..'));
const git=(...args)=>execFileSync('git',args,{encoding:'utf8',maxBuffer:32*1024*1024});
const base=process.argv[2];
if(base&&!/^[a-f0-9]{40}$/i.test(base))throw Error('請提供完整基準 SHA');
const changed=new Set(base?git('diff','--diff-filter=ACMR','--name-only','-z',base,'HEAD','--').split('\0'):[]);
const files=git('ls-tree','-rlz','HEAD').split('\0').filter(Boolean).map(entry=>{
  const tab=entry.indexOf('\t'),[,type,oid,size]=entry.slice(0,tab).split(/\s+/);
  return {path:entry.slice(tab+1),type,oid,bytes:Number(size)||0};
});
const excluded=/^(?:dist(?:-electron|-online)?|release|build|node_modules|\.desktop-releases|\.local-archives|\.seer-cache|arena-test\/out|shots|_備份[^/]*)\/|(?:^|\/)\.env(?:\.(?!example$).+)?$|\.(?:exe|nsis\.7z|pfx|pem)$/i;
const sizes=new Map(), seen=new Set(), bad=[];
let reused=0;
for(const f of files){
  const group=f.path.split('/')[0];
  sizes.set(group,(sizes.get(group)||0)+f.bytes);
  if(seen.has(f.oid))reused+=f.bytes;
  seen.add(f.oid);
  if(changed.has(f.path)&&f.path!=='arena-test/out/elf-manifest.json'&&excluded.test(f.path))bad.push(f.path);
}
const report=['## Repository inventory',git('rev-parse','HEAD').trim(),
  'Tracked entries: '+files.length,'Repeated blob bytes in checkout: '+reused,
  'Largest directories (MiB)',...[...sizes].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([k,v])=>'- '+JSON.stringify(k)+' '+(v/1048576).toFixed(2)),
  'New or changed local-only artifacts: '+bad.length].join('\n');
console.log(report);
if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,report+'\n');
if(bad.length){console.error(bad);process.exitCode=1;}
