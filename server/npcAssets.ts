import type {Express} from 'express';
import fs from 'node:fs';
import path from 'node:path';
/** Local-only NPC portraits. They must not fall through to the numeric Seer asset whitelist. */
export function registerNpcAssets(app:Express,root:string,distRoot:string){
 app.get('/seer/npc/:file',(req,res)=>{
  const name=String(req.params.file);
  if(!/^[a-z][a-z0-9_-]{0,63}\.png$/.test(name)){res.status(404).end();return;}
  for(const file of [path.join(root,'public','seer','npc',name),path.join(distRoot,'seer','npc',name)]){
   try{if(!fs.statSync(file).isFile())continue;const fd=fs.openSync(file,'r');const header=Buffer.alloc(8);try{fs.readSync(fd,header,0,8,0);}finally{fs.closeSync(fd);}if(header.toString('hex')!=='89504e470d0a1a0a')continue;
    res.setHeader('Cache-Control','public, max-age=604800');res.type('png').sendFile(path.resolve(file));return;
   }catch{/* Try the packaged copy. */}
  }
  res.status(404).end();
 });
}
