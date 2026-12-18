import {createHash} from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {spawnSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createBuildWorkspace,removeBuildWorkspace,assertBuildChild} from './lib/buildWorkspace.mjs';
import {prepareReleaseVersion} from './lib/releaseArtifacts.mjs';

const require=createRequire(import.meta.url);
export function checkNsis(dir, spawn = spawnSync) {
  if (!dir) return; // 未指定離線目錄時，交由 electron-builder 選擇工具。
  const exe = path.resolve(dir, 'Bin', 'makensis.exe');
  const result = spawn(exe, ['/VERSION'], {windowsHide:true, encoding:'utf8', timeout:10000});
  if (result.error || result.status !== 0) {
    throw Error(`NSIS 無法啟動，尚未建置。請檢查 ${exe} /VERSION。 ${result.error?.message || result.stderr || result.status}`);
  }
}
export function cached7zip(profile) {
  if (!profile) return;
  const cache=path.join(profile,'AppData/Local/electron-builder/Cache/7zip@1.0.0');
  if (!fs.existsSync(cache)) return;
  for (const dir of fs.readdirSync(cache)) {
    if (!dir.startsWith('7zip-win-x64-')) continue;
    const file=path.join(cache,dir,'bin','7za.exe');
    if (fs.existsSync(file) && createHash('sha256').update(fs.readFileSync(file)).digest('hex')===
        '223b873c50380fe9a39f1a22b6abf8d46db506e1c08d08312902f6f3cd1f7ac3') return file;
  }
}
export function packagePortable(root,{versions=false,offline=false,execute,npm=process.env.npm_execpath}={}) {
  if(!npm) throw Error('請使用 npm run exe');
  if (!execute && !offline && process.platform === 'win32') checkNsis(process.env.ELECTRON_BUILDER_NSIS_DIR);
  if(offline && !execute && !fs.existsSync(path.join(process.env.SystemRoot||'', 'Microsoft.NET/Framework64/v4.0.30319/csc.exe')))
    throw Error('需要 Windows x64 .NET Framework 編譯器');
  const env={...process.env};
  if (offline && !execute) {
    env.ELECTRON_BUILDER_7ZIP_PATH ||= cached7zip(env.USERPROFILE);
    if (!env.ELECTRON_BUILDER_7ZIP_PATH || !fs.existsSync(env.ELECTRON_BUILDER_7ZIP_PATH))
      throw Error('離線建置需要 7za.exe，請設定 ELECTRON_BUILDER_7ZIP_PATH');
  }
  const run=execute??((args)=>{
    const result=spawnSync(process.execPath,args,{cwd:root,env,stdio:'inherit',windowsHide:true});
    if(result.error || result.status!==0) throw result.error??Error('封裝失敗 '+result.status);
  });
  const version=prepareReleaseVersion(root,true);
  const lock=assertBuildChild(root,path.join(root,'build','.electron-package.lock'));
  const app=assertBuildChild(root,path.join(root,'build','electron-app'));
  const dest=assertBuildChild(root,path.join(root,'dist-electron','portable',
    versions?'Seer-'+version+'.exe':'Seer.exe'),'dist-electron');
  fs.mkdirSync(path.dirname(lock),{recursive:true});
  const fd=fs.openSync(lock,'wx');
  let work, ownsApp=false;
  try {
    if(fs.existsSync(app))throw Error('build/electron-app 已存在。請先確認沒有其他封裝程序，再執行 npm run package:electron -- --clean-work');
    work=createBuildWorkspace(root,'portable');
    const output=path.join(work,'output');
    const local=[];
    if(!execute) {
      const runtime=require('electron/package.json').version;
      const name='electron-v'+runtime+'-win32-x64.zip';
      const archive=path.join(root,'build',name.replace('electron-v','electron-complete-v'));
      if(offline && !fs.existsSync(archive)) throw Error('離線建置缺少 '+archive);
      if(fs.existsSync(archive)){
        const digest=createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
        if(require('electron/checksums.json')[name]!==digest) throw Error('Electron 本機快取校驗失敗');
        local.push('--config.electronDist='+archive);
      }
    }
    ownsApp=true;
    run([npm,'run','build:electron']);
    run([require.resolve('electron-builder/cli.js'),'--config','electron-builder.yml',
      '--win',offline?'dir':'portable','--x64','--publish','never',...local,'--config.directories.output='+output]);
    const file=assertBuildChild(root,path.join(output,'賽爾對戰模擬器-'+version+'-portable.exe'));
    if(offline)run(['scripts/windows_portable.mjs',output,file,version]);
    const size=fs.statSync(file).size;
    const handle=fs.openSync(file,'r');
    try {
      const header=Buffer.alloc(64), sig=Buffer.alloc(4);
      fs.readSync(handle,header,0,64,0);
      fs.readSync(handle,sig,0,4,header.readUInt32LE(60));
      if(size<1048576 || header.readUInt16LE(0)!==0x5a4d || sig.readUInt32LE(0)!==0x4550)
        throw Error('EXE 格式或大小異常，保留原版');
    } finally { fs.closeSync(handle); }
    fs.mkdirSync(path.dirname(dest),{recursive:true});
    fs.renameSync(file,dest);
    console.log('已建立',dest,size,'bytes');
    return dest;
  } finally {
    try {
      if(ownsApp && fs.existsSync(app))fs.rmSync(assertBuildChild(root,app),{recursive:true,maxRetries:3});
    } finally {
      try { if(work)removeBuildWorkspace(root,work); }
      finally { fs.closeSync(fd);fs.unlinkSync(lock); }
    }
  }
}
if(path.resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  if(process.argv.slice(2).some(arg=>!['--versions','--keep-version','--offline'].includes(arg)))throw Error('請使用 --offline、--versions 或 --keep-version');
  packagePortable(path.resolve(import.meta.dirname,'..'),{versions:process.argv.includes('--versions'),offline:process.argv.includes('--offline')});
}
