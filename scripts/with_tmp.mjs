#!/usr/bin/env node
/**
 * 以專案內 .tmp-esbuild 當暫存目錄執行指令（跨平台）。
 *
 * 為什麼：Windows 上 esbuild 會把原生執行檔／工作檔放進 %TEMP%，遇到防毒、權限或受控資料夾時
 * 出現「esbuild Access is denied」而建置失敗。把 TEMP／TMP／TMPDIR 指到專案內可寫目錄即可避開，
 * 且不需要使用者改系統設定。目錄已列入 .gitignore，不會被提交或打包。
 *
 * 用法：node scripts/with_tmp.mjs <指令> [參數…]   例：node scripts/with_tmp.mjs npm run build:steps
 */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import {assertBuildChild} from './lib/buildWorkspace.mjs';
const [command,...args]=process.argv.slice(2);
if(!command){console.error('用法：node scripts/with_tmp.mjs <指令> [參數…]');process.exit(2);}
const root=path.resolve(import.meta.dirname,'..');
const base=path.join(root,'.tmp-esbuild');
assertBuildChild(root,path.join(base,'run-'),'.tmp-esbuild');
fs.mkdirSync(base,{recursive:true});
const dir=fs.mkdtempSync(path.join(base,'run-'));
try{
  process.exitCode=await new Promise((resolve,reject)=>{
    const cli=command==='npm' && (process.env.npm_execpath || (process.platform==='win32' && path.join(path.dirname(process.execPath),'node_modules/npm/bin/npm-cli.js')));
    const child=spawn(cli?process.execPath:command,cli?[cli,...args]:args,{stdio:'inherit',shell:false,windowsHide:true,env:{...process.env,TEMP:dir,TMP:dir,TMPDIR:dir}});
    child.once('error',reject);
    child.once('close',(code,signal)=>resolve(code??(signal?1:0)));
  });
}finally{
  // 不掃描別人的暫存，也不按日期刪除未確認用途的目錄。
  fs.rmSync(assertBuildChild(root,dir,'.tmp-esbuild'),{recursive:true,force:true,maxRetries:4,retryDelay:250});
}
