import assert from 'node:assert/strict';
import path from 'node:path';
import {assertStartupProof} from '../scripts/desktop_startup_proof.mjs';
const expected={pid:123,root:process.cwd(),dir:path.resolve('dist'),buildId:'new'};
const proof={type:'seer-startup-proof',identity:{app:'seer-battle-simulator',pid:123,root:expected.root,mode:'production',buildId:'new'},dist:expected.dir,version:{buildId:'new'},production:true,entries:[{url:'/assets/index-abc.js',bytes:100}]};
assert.equal(assertStartupProof(proof,expected),true);
for(const change of [p=>p.identity.pid++,p=>p.identity.mode='development',p=>p.identity.buildId='old',p=>p.identity.root=path.dirname(expected.root),p=>p.dist=path.dirname(expected.dir),p=>p.version.buildId='old',p=>p.production=false,p=>p.entries=[],p=>p.entries[0].bytes=0,p=>p.entries[0].url='/assets/../server.cjs']){
 const bad=structuredClone(proof);change(bad);assert.throws(()=>assertStartupProof(bad,expected));
}
console.log('IPC啟動證明：正確版本通過；其他PID／舊版本／開發頁／缺檔拒絕通過');
