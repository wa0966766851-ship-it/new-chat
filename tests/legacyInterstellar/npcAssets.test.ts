import assert from 'node:assert/strict';
import http from 'node:http';
import express from 'express';
import path from 'node:path';
import os from 'node:os';
import {registerNpcAssets} from '../../server/npcAssets';
const app=express();registerNpcAssets(app,process.cwd(),path.resolve('dist'));
app.get('/seer/:kind/:file',(_req,res)=>res.status(404).end());
const server=http.createServer(app);
const socketPath=process.platform==='win32'?`\\\\.\\pipe\\seer-npc-test-${process.pid}`:path.join(os.tmpdir(),`seer-npc-test-${process.pid}.sock`);
await new Promise<void>((resolve,reject)=>{server.once('error',reject);server.listen(socketPath,resolve);});
async function get(url:string){return new Promise<{status:number;type:string;body:Buffer}>((resolve,reject)=>{
 const req=http.get({socketPath,path:url},res=>{const chunks:Buffer[]=[];res.on('data',c=>chunks.push(c));res.on('end',()=>resolve({status:res.statusCode!,type:String(res.headers['content-type']),body:Buffer.concat(chunks)}));});req.on('error',reject);
});}
try{
 for(const key of ['luojie','pate','xixi','ailisi','suk']){const res=await get(`/seer/npc/${key}.png`);assert.equal(res.status,200);assert.ok(res.type.startsWith('image/png'));assert.equal(res.body.subarray(0,8).toString('hex'),'89504e470d0a1a0a');}
 for(const file of ['missing.png','luojie.svg','..%5Cluojie.png'])assert.equal((await get('/seer/npc/'+file)).status,404);
 console.log('NPC portraits: actual Express requests serve all five PNGs before numeric fallback; invalid/missing paths rejected');
}finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
