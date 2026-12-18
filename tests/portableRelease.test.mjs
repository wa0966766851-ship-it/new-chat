import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {packagePortable,checkNsis} from '../scripts/portable_release.mjs';

checkNsis(undefined, () => assert.fail('未指定 NSIS 不應啟動'));
checkNsis('offline', (exe,args) => {
  assert.equal(exe,path.resolve('offline','Bin','makensis.exe'));
  assert.deepEqual(args,['/VERSION']);
  return {status:0};
});
assert.throws(()=>checkNsis('offline',()=>({error:Error('DLL')})),/尚未建置.*DLL/);
assert.throws(()=>checkNsis('offline',()=>({status:1,stderr:'bad tool'})),/bad tool/);

const root=fs.mkdtempSync(path.join(os.tmpdir(),'seer-portable-'));
try {
  const version='1.2.3';
  const write=(file,data)=>fs.writeFileSync(path.join(root,file),data);
  write('package.json',JSON.stringify({version}));
  write('package-lock.json',JSON.stringify({version,packages:{'':{version}}}));
  write('version.ts','export const VERSION = "1.2.3"');
  let mode='ok';
  function execute(args){
    if(args.includes('build:electron')){
      fs.mkdirSync(path.join(root,'build/electron-app'));
      return;
    }
    const pack=args[0]==='scripts/windows_portable.mjs';
    const dir=pack?args[1]:args.at(-1).split('=')[1];
    if(!pack){
      assert.deepEqual(args.slice(3,6),['--win',mode==='offline'?'dir':'portable','--x64']);
      assert.equal(args[args.indexOf('--publish')+1],'never');
      fs.mkdirSync(dir);
      if(mode==='offline')return;
    }else{
      assert.equal(mode,'offline');
      assert.equal(args[3],version);
    }
    if(mode==='fail')throw Error('builder failed');
    const bytes=Buffer.alloc(1048576);
    bytes.write('MZ'); bytes.writeUInt32LE(64,60); bytes.write('PE',64);
    fs.writeFileSync(path.join(dir,'賽爾對戰模擬器-1.2.3-portable.exe'),mode==='bad'?'broken':bytes);
  }
  const run=(versions=false)=>packagePortable(root,{execute,npm:'fixture',versions});
  const first=run(); run();
  assert.equal(fs.readdirSync(path.dirname(first)).length,1);
  assert.equal(path.basename(run(true)),'Seer-1.2.3.exe');
  mode='offline';
  assert.equal(packagePortable(root,{execute,npm:'fixture',offline:true}),first);
  for(mode of ['fail','bad']){
    assert.throws(()=>run());
    assert.equal(fs.statSync(first).size,1048576);
    assert.deepEqual(fs.readdirSync(path.join(root,'build/.work')),[]);
    assert.deepEqual(fs.readdirSync(path.join(root,'build')),['.work']);
  }
  console.log('單檔、分版、失敗保留舊 EXE、暫存清理通過');
}finally{fs.rmSync(root,{recursive:true,force:true});}
