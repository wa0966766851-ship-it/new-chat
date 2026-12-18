import path from 'node:path';
/** 不接受另一程序、舊版本、開發頁或缺少入口的證明。 */
export function assertStartupProof(proof,{pid,root,dir,buildId}){
 const i=proof?.identity;
 if(proof?.type!=='seer-startup-proof'||!i||i.app!=='seer-battle-simulator'||i.pid!==pid||i.mode!=='production'||i.buildId!==buildId||path.resolve(i.root)!==path.resolve(root))throw Error('IPC後端身分不一致');
 if(path.resolve(proof.dist)!==path.resolve(dir)||proof.version?.buildId!==buildId||proof.production!==true)throw Error('IPC前後端產物不一致');
 if(!Array.isArray(proof.entries)||!proof.entries.length||proof.entries.some(e=>!/^\/assets\/[^/]+\.js$/.test(e.url)||!Number.isSafeInteger(e.bytes)||e.bytes<=0))throw Error('IPC正式入口產物不完整');
 return true;
}
