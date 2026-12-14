import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {assertBuildChild} from './lib/buildWorkspace.mjs';

const root=path.resolve(import.meta.dirname,'..');
const [dir,out,version]=process.argv.slice(2);
const output=assertBuildChild(root,dir,'build/.work');
if (path.dirname(out)!==output || !/^\d+\.\d+\.\d+$/.test(version)) throw Error('輸出路徑或版本有誤');
const app=path.join(output,'win-unpacked');
const exe=fs.readdirSync(app).filter(f=>f.toLowerCase().endsWith('.exe'));
if(exe.length!==1 || !/^[\p{L}\d ._-]+\.exe$/iu.test(exe[0])) throw Error('無法確認桌面主程式 '+exe);
const compiler=path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe');
const zip=path.join(output,'app.zip');
function run(bin,args) {
  const r=spawnSync(bin,args,{cwd:output,stdio:'inherit',windowsHide:true});
  if(r.error || r.status!==0)throw r.error??Error(path.basename(bin)+' 失敗 '+r.status);
}
const options=['/nologo','/platform:x64','/optimize+','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll'];
const source=path.join(root,'scripts/WindowsPortable.cs');
run(compiler,[...options,'/define:PACK','/out:pack.exe',source]);
run(path.join(output,'pack.exe'),[app,zip]);
const hash=createHash('sha256');
for await(const block of fs.createReadStream(zip)) hash.update(block);
const code=fs.readFileSync(source,'utf8').replace('__DIGEST__',hash.digest('hex')).replace('__ENTRY__',exe[0]).replace('__VERSION__',version);
fs.writeFileSync(path.join(output,'launcher.cs'),'\uFEFF'+code,{flag:'wx'});
run(compiler,[...options,'/target:winexe','/r:System.Windows.Forms.dll','/win32icon:'+path.join(root,'electron/assets/holy-puni.ico'),
  '/resource:app.zip,payload','/out:'+out,'launcher.cs']);
run(out,['--verify-package']);
console.log('已驗證內嵌 ZIP 的 SHA-256、解壓、Electron 與伺服器檔案');
