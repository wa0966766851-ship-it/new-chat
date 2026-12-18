/**
 * 海瑟薇三款外觀原生動作的朝向視覺核對（2026-12-03）。
 * 用正式 BattleScreen 的 preview 載入 standby，截圖 P1/P2 兩側，交給 vision 判定朝向。
 * 只讀截圖，不改來源。需先啟動 npm run serve:animation-preview -- --dev。
 */
import {closePetTestBrowser,findPetTestBrowser,petTestProfile,launchPetTestBrowser} from './helpers/petBrowserProcess.mjs';
import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const out=path.resolve('.seer-cache/hathaway-facing');fs.mkdirSync(out,{recursive:true});
const browser=findPetTestBrowser();assert.ok(browser,'需可用瀏覽器');
const listener=(await import('node:net')).createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const cdpPort=listener.address().port;await new Promise(r=>listener.close(r));
const profile=petTestProfile(),proc=launchPetTestBrowser(browser,cdpPort,profile),sleep=ms=>new Promise(r=>setTimeout(r,ms));
let ws;
const skins=['hathaway-original','hathaway-police','hathaway-moe'];
const origin=process.env.HATHAWAY_PREVIEW_URL||'http://127.0.0.1:3015';
try{
 let target;for(let i=0;i<80;i++){try{target=await(await fetch(`http://127.0.0.1:${cdpPort}/json/new?about:blank`,{method:'PUT'})).json();break;}catch{await sleep(250);}}assert.ok(target);
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let serial=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(p)m.error?p.reject(m.error):p.resolve(m.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);reject(Error('CDP timeout '+method));},90000);pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 const until=async(expression,ms=90000)=>{const end=Date.now()+ms;while(Date.now()<end){try{if(await evaluate(expression))return;}catch{}await sleep(200);}const debug=await evaluate("({audit:!!window.petVisualAudit,ready:document.querySelectorAll('[data-pet-ready=\"true\"]').length,phase:window.petBattle?.getState().phase,text:document.body.innerText.slice(0,600),degraded:window.petVisualAudit?.diagnostics().degraded})").catch(e=>String(e));throw Error('timeout '+expression+' '+JSON.stringify(debug));};
 await send('Runtime.enable');await send('Page.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
 for(const skin of skins){
  await send('Page.navigate',{url:`${origin}/tests/fixtures/petBattlePreview.html?elf=5058&opponent=5058&p1Skin=${skin}&p2Skin=${skin}&tools=0`});
  await until("window.petVisualAudit && document.querySelectorAll('[data-pet-ready=\"true\"]').length===2");
  await sleep(1200);
  const binding=await evaluate("window.petVisualAudit.roster().find(e=>e.id==='5058').skins.map(s=>s.id+':'+s.binding).join(', ')");
  const diag=await evaluate("({canvases:document.querySelectorAll('canvas').length,degraded:window.petVisualAudit.diagnostics().degraded,leases:window.petVisualAudit.diagnostics().leases.map(l=>l.id+'×'+l.users)})");
  console.log('skin',skin,'bindings',binding,'diag',JSON.stringify(diag));
  if(diag.degraded.length)throw Error('動畫降級為靜態圖，朝向核對無效：'+JSON.stringify(diag.degraded));
  if(!diag.canvases)throw Error('沒有 WebGL canvas，可能不是原生動畫');
  const shot=await send('Page.captureScreenshot',{format:'png'});
  fs.writeFileSync(path.join(out,skin+'.png'),Buffer.from(shot.data,'base64'));
  console.log('  screenshot',skin+'.png');
 }
}finally{ws?.close();closePetTestBrowser(proc,profile);}
console.log('朝向截圖完成：',out);
