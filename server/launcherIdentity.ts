import fs from 'node:fs';
import path from 'node:path';
import type {Express} from 'express';

/** 啟動時快照，不能把新寫入的來源誤認成目前行程已經載入的版本。 */
export function serverSourceStamp(root:string):number {
  const files=[path.join(root,'server.ts')];
  const walk=(dir:string)=>{if(!fs.existsSync(dir))return;for(const entry of fs.readdirSync(dir,{withFileTypes:true})){
    const file=path.join(dir,entry.name);if(entry.isDirectory())walk(file);else if(/\.(?:ts|cjs|mjs)$/.test(file))files.push(file);
  }};
  walk(path.join(root,'server'));
  return Math.max(0,...files.filter(file=>fs.existsSync(file)).map(file=>Math.trunc(fs.statSync(file).mtimeMs)));
}
export function registerLauncherIdentity(app:Express,root:string,mode:string){
  const versionFile=path.join(process.env.SEER_DIST_DIR||path.join(root,'dist'),'version.json');
  const buildId=mode==='production'&&fs.existsSync(versionFile)?JSON.parse(fs.readFileSync(versionFile,'utf8')).buildId:null;
  if(process.env.SEER_RELEASE_ID&&process.env.SEER_RELEASE_ID!==buildId)throw Error('桌面前後端版本不一致');
  const identity={app:'seer-battle-simulator',root:path.resolve(root),pid:process.pid,mode,sourceStamp:serverSourceStamp(root),buildId};
  app.locals.launcherIdentity=identity;
  app.get('/api/launcher/identity',(req,res)=>{
    if(!['127.0.0.1','::1','::ffff:127.0.0.1'].includes(req.socket.remoteAddress||''))return res.sendStatus(404);
    res.setHeader('Cache-Control','no-store');res.json(identity);
  });
}

/** 受限環境只允許程序IPC時，於真正listen成功後提供同一後端與靜態產物的啟動證明。 */
export function launcherStartupProof(app:Express){
 const dir=path.resolve(process.env.SEER_DIST_DIR||path.join(process.cwd(),'dist'));
 const version=JSON.parse(fs.readFileSync(path.join(dir,'version.json'),'utf8'));
 const html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
 const entries=[...html.matchAll(/<script\b[^>]*\bsrc=["'](\/assets\/[^"']+\.js)["']/g)].map(m=>m[1]);
 return {type:'seer-startup-proof',identity:app.locals.launcherIdentity,dist:dir,version,
  production:!html.includes('/@vite/client'),entries:entries.map(url=>({url,bytes:fs.statSync(path.join(dir,url.slice(1))).size}))};
}
