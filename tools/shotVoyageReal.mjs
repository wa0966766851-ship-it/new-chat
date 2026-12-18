import {findPetTestBrowser,petTestProfile,launchPetTestBrowser,closePetTestBrowser} from '../tests/helpers/petBrowserProcess.mjs';
import fs from 'node:fs';import path from 'node:path';
const out=path.resolve('.out/shots');fs.mkdirSync(out,{recursive:true});
const browser=findPetTestBrowser();if(!browser){console.log('NO BROWSER');process.exit(2);}
const listener=(await import('node:net')).createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
const profile=petTestProfile(),proc=launchPetTestBrowser(browser,port,profile),sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;
try{
 let target;for(let i=0;i<80;i++){try{target=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();break;}catch{await sleep(250);}}
 if(!target)throw Error('no target');ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((r,j)=>{ws.addEventListener('open',r,{once:true});ws.addEventListener('error',j,{once:true});});
 let serial=0;const pending=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);m.error?p?.reject(m.error):p?.resolve(m.result);}});
 const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++serial;const timer=setTimeout(()=>{pending.delete(id);reject(Error('timeout '+method));},30000);pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r);},reject:e=>{clearTimeout(timer);reject(e);}});ws.send(JSON.stringify({id,method,params}));});
 const evaluate=async expression=>{const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;};
 await send('Runtime.enable');await send('Page.enable');
 await send('Emulation.setDeviceMetricsOverride',{width:1500,height:1000,deviceScaleFactor:1,mobile:false});
 await send('Page.navigate',{url:'http://127.0.0.1:3099/'});
 // 等 app 載入
 for(let i=0;i<100;i++){const ok=await evaluate(`!!document.querySelector('[data-testid="expedition-hub"], [data-scene="lobby"], [data-testid="voyage-launch"]')`).catch(()=>false);if(ok)break;await sleep(300);}
 console.log('phase1', await evaluate('document.body.innerText.slice(0,150)').catch(e=>''));
 // 直接注入 localStorage 讓 app 進入 interstellar view（若需要）
 const before=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,'app-home.png'),Buffer.from(before.data,'base64'));
 // 點星际探索 / 遠航入口（用 testid）
 const click=async sel=>{const ok=await evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(e){e.click();return true}return false})()`).catch(()=>false);await sleep(600);return ok;};
 console.log('click lobby', await click('[data-testid="mode-interstellar"] [data-scene="lobby"]'));
 console.log('click entry', await click('[data-testid="expedition-hub"] [data-testid="legacy-interstellar-entry"]'));
 console.log('click prepare', await click('[data-testid="voyage-prepare"]'));
 await sleep(1200);
 const now=await evaluate('({testid:document.querySelector("[data-testid]")?.getAttribute("data-testid"), text:document.body.innerText.slice(0,200)})').catch(e=>JSON.stringify(e));
 console.log('phase2', JSON.stringify(now));
 const shot=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,'voyage-setup-real.png'),Buffer.from(shot.data,'base64'));
 console.log('SAVED', path.join(out,'voyage-setup-real.png'));
}finally{ws?.close();closePetTestBrowser(proc,profile);}
