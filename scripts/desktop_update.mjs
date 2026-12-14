import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {spawnSync,spawn} from 'node:child_process';
import net from 'node:net';
import {assertBuildChild} from './lib/buildWorkspace.mjs';
import {activateRelease} from './desktop_release.mjs';
import {acquireDesktopUpdateLock} from './desktop_update_lock.mjs';
import {buildSync} from 'esbuild';
import {assertStartupProof} from './desktop_startup_proof.mjs';
const root=process.cwd(),home=path.join(root,'.desktop-releases');
fs.mkdirSync(home,{recursive:true});
// 2026-11-14：--quick＝啟動器自動更新用（型別檢查＋建置＋前後端實測，略過回歸測試組）；完整驗收仍用不帶參數的 desktop:update。
const quick=process.argv.includes('--quick');
// 明確要求只用後端時，以正式包稽核及DOM流程驗證替代原生瀏覽器，不啟動任何桌面視窗。
const backendOnly=process.argv.includes('--backend-only');
const releaseUpdateLock = await acquireDesktopUpdateLock(home);
function run(cmd,args){const r=spawnSync(process.execPath,[cmd,...args],{cwd:root,stdio:'inherit',windowsHide:true});if(r.status!==0)throw Error(`更新停止：${cmd}`);}
async function smoke(dir,buildId){
 const probe=net.createServer();await new Promise((ok,no)=>{probe.once('error',no);probe.listen(0,'127.0.0.1',ok);});
 const port=probe.address().port;await new Promise(ok=>probe.close(ok));
 const child=spawn(process.execPath,[path.join(dir,'server.cjs')],{cwd:root,windowsHide:true,stdio:['ignore','pipe','pipe','ipc'],env:{...process.env,NODE_ENV:'production',PORT:String(port),SEER_HOST:'127.0.0.1',SEER_DIST_DIR:dir,SEER_RELEASE_ID:buildId,SEER_VERIFY_STARTUP:'1'}});
 let proof,proofError,networkDenied=false;child.on('message',m=>{if(m.type==='seer-startup-proof')proof=m;else if(m.type==='seer-startup-proof-error')proofError=m.message;});
 let output='';for(const pipe of [child.stdout,child.stderr])pipe.on('data',d=>{output=(output+d).slice(-4000);});
 let spawnError;child.once('error',e=>{spawnError=e;});
 try{
  const url=`http://127.0.0.1:${port}`;
  for(let n=0;n<120;n++){
   if(spawnError||child.exitCode!==null)throw Error('桌面後端無法啟動：'+(spawnError||output));
   if(proofError)throw Error('後端啟動證明失敗：'+proofError);
   if(networkDenied&&proof){assertStartupProof(proof,{pid:child.pid,root,dir,buildId});console.log('本機TCP權限受限(EACCES)，實際後端listen與正式產物改由IPC核對通過。');return 'ipc';}
   try{
    const r=await fetch(url+'/api/launcher/identity',{signal:AbortSignal.timeout(1000)});
    if(r.ok){const identity=await r.json();
     if(identity.pid!==child.pid||identity.buildId!==buildId||identity.mode!=='production'||path.resolve(identity.root)!==root)throw Error('後端身分不一致');
     const version=await (await fetch(url+'/version.json')).json();
     const html=await (await fetch(url)).text();
     if(version.buildId!==buildId||!html.includes('/assets/')||html.includes('/@vite/client'))throw Error('前後端產物不一致');
     return 'http';
    }
   }catch(e){if(backendOnly&&e.cause?.code==='EACCES'){networkDenied=true;}else if(!['TypeError','TimeoutError'].includes(e.name))throw e;}
   await new Promise(ok=>setTimeout(ok,250));
  }
  throw Error('桌面後端啟動逾時：'+output);
 }finally{if(child.exitCode===null&&!spawnError){const closed=new Promise(ok=>child.once('exit',ok));child.kill();await closed;}}
}
function fingerprint(){
 const h=crypto.createHash('sha256');
 const walk=p=>{for(const e of fs.readdirSync(p,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){
  const f=path.join(p,e.name);if(e.isDirectory())walk(f);else if(e.isFile()){h.update(path.relative(root,f));h.update(fs.readFileSync(f));}
 }};
 for(const d of ['src','public','server','scripts','tests'])walk(path.join(root,d));
 for(const f of ['AGENTS.md','launcher/launcher.ps1','launcher/serverIdentity.ps1','server.ts','vite.config.ts','package.json','package-lock.json','index.html','tsconfig.json'])h.update(fs.readFileSync(f));
 return h.digest('hex');
}
let pending;
try{
 // 與網站建置共用完整資料準備，避免桌面漏更能力索引、百科或官方查詢資料。
 run('scripts/with_tmp.mjs',['npm','run','data:kit-pack']);
 let source=fingerprint();
 run('node_modules/typescript/bin/tsc',['--noEmit']);
 if(!quick){
 // 舊倉庫／背包入口與正式死亡結算必須一起驗收，不能只測新建的乾淨戰場。
 for(const file of ['tests/rosterIdentity.ui.test.tsx','tests/savedDragonTransfer.integration.test.ts','tests/dimensionalDragonCorrections.semantic.test.ts'])
   run('node_modules/tsx/dist/cli.mjs',[file]);
 run('node_modules/tsx/dist/cli.mjs',['tests/petAnimationImpact.semantic.test.ts']);
 run('node_modules/tsx/dist/cli.mjs',['tests/illusionPlaybackWait.semantic.test.ts']);
  run('node_modules/tsx/dist/cli.mjs',['tests/eclipseRecruitCandidates.ui.test.tsx']);
  run('node_modules/tsx/dist/cli.mjs',['tests/imageRetry.ui.test.tsx']);
  run('node_modules/tsx/dist/cli.mjs',['tests/destinyIllusionLaunch.integration.test.tsx']);
 run('node_modules/tsx/dist/cli.mjs',['tests/petAnimationRetarget.semantic.test.ts']);
 run('node_modules/tsx/dist/cli.mjs',['tests/petNativeContact.semantic.test.ts']);
 run('node_modules/tsx/dist/cli.mjs',['tests/petAnimationCache.semantic.test.ts']);
 run('node_modules/tsx/dist/cli.mjs',['tests/petLoadingFlow.semantic.test.ts']);
 for(const file of ['tests/corruptedRey.semantic.test.ts','tests/battleSpriteFacing.semantic.test.ts','tests/petAnimationModes.semantic.test.ts','tests/petAnimationModes.ui.test.tsx','tests/builtinEffectBindings.semantic.test.ts','tests/savedCorruptedRey.semantic.test.ts','tests/reySavedPresentation.integration.test.tsx','tests/elfSkins.ui.test.tsx','tests/staticModeAndDetails.ui.test.tsx','tests/elfSpotlight.ui.test.tsx','tests/launcherIdentity.semantic.test.ts']){ // vite 轉譯快取偶發 60 秒傳輸逾時（與程式碼無關）；同一支測試重跑一次即可通過，故允許一次重試。
   try{run('node_modules/tsx/dist/cli.mjs',[file]);}catch(err){
     console.warn('重試一次：'+file);
     try{run('node_modules/tsx/dist/cli.mjs',[file]);}catch(again){throw again;}
   }
  }
 run('tests/desktopRelease.semantic.test.mjs',[]);
 const launcherCheck=spawnSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','tests/launcherIdentity.semantic.test.ps1'],{cwd:root,stdio:'inherit',windowsHide:true});
 if(launcherCheck.status!==0)throw Error('Windows啟動器驗證失敗');
 }
 const id=Date.now().toString(),dir=assertBuildChild(root,path.join(home,id),'.desktop-releases');
 fs.mkdirSync(dir);pending=dir;
 // 桌面由目前 Chromium 執行，不需對整個大型區塊再次降級語法。
 // 避開 Windows 下 esbuild >1 MiB 輸入的暫存檔刪除失敗；仍由 terser 壓縮。
 // 僅限桌面 CLI，網站建置的瀏覽器相容性設定不變。
 run('node_modules/vite/bin/vite.js',['build','--outDir',dir,'--sourcemap','false','--target','esnext']);
 buildSync({entryPoints:['server.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',outfile:path.join(dir,'server.cjs')});
 if(fingerprint()!==source){
  // 其他工作同時改了來源：重建一次（以重建後的來源為準），避免因並行編輯永遠無法更新。
  console.warn('建置期間來源有變更，重新建置一次。');
  source=fingerprint();
  run('node_modules/vite/bin/vite.js',['build','--outDir',dir,'--emptyOutDir','--sourcemap','false','--target','esnext']);
  buildSync({entryPoints:['server.ts'],bundle:true,platform:'node',format:'cjs',packages:'external',outfile:path.join(dir,'server.cjs')});
  if(fingerprint()!==source)throw Error('建置期間來源持續變更，本次產物不切換；請完成編輯後重試。');
 }
 for(const f of ['index.html','server.cjs','version.json'])if(!fs.statSync(path.join(dir,f)).size)throw Error(`產物不完整：${f}`);
 const version=JSON.parse(fs.readFileSync(path.join(dir,'version.json'),'utf8'));
 const startupTransport=await smoke(dir,version.buildId);
 // HTTP 200 不代表遊戲可啟動：用隔離的瀏覽器與存檔驗證正式首頁，攔截分塊循環等執行期錯誤。
 if(backendOnly){
  for(const file of ['tests/homepageLoading.semantic.test.ts','tests/inscriptionAppearancePicker.ui.test.tsx','tests/nativeTrainingParity.semantic.test.ts'])run('node_modules/tsx/dist/cli.mjs',[file]);
  run('node_modules/tsx/dist/cli.mjs',['scripts/audit_bundle.ts',dir]);
 }else run('tests/desktopBoot.browser.test.mjs',[dir,'--training']);
 if(fingerprint()!==source)throw Error('服務驗證期間來源有變更，本次產物不切換。');
 const checks=['types',`${startupTransport.toUpperCase()} frontend/backend identity`,...(quick?[]:['rey','facing','saved definitions','skins']),...(backendOnly?['DOM homepage loading','DOM inscription picker','training parity','production bundle budget and cycles']:['browser homepage boot','browser training'])];
 fs.writeFileSync(path.join(dir,'completion.json'),JSON.stringify({source,version,checks:checks.join(', '),startupTransport,validationMode:backendOnly?'backend-and-dom':'native-browser',completedAt:new Date().toISOString()}));
 activateRelease(home,id);pending=undefined;
 console.log('桌面完成版本已就緒。結束目前戰鬥並關閉舊視窗後，使用原桌面捷徑開啟。');
}finally{
 try {
  if(pending && !fs.existsSync(path.join(pending,'completion.json'))) {
   fs.rmSync(assertBuildChild(root,pending,'.desktop-releases'),{recursive:true,force:true,maxRetries:3});
  }
 } finally {await releaseUpdateLock();}
}
