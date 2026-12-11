import {findPetTestBrowser,petTestProfile,launchPetTestBrowser,closePetTestBrowser} from '../tests/helpers/petBrowserProcess.mjs';
import fs from 'node:fs';import path from 'node:path';
const out=path.resolve('.out/shots');fs.mkdirSync(out,{recursive:true});
const browser=findPetTestBrowser();const listener=(await import('node:net')).createServer();await new Promise(r=>listener.listen(0,'127.0.0.1',r));const port=listener.address().port;await new Promise(r=>listener.close(r));
const profile=petTestProfile(),proc=launchPetTestBrowser(browser,port,profile),sleep=ms=>new Promise(r=>setTimeout(r,ms));let ws;
try{let t;for(let i=0;i<80;i++){try{t=await(await fetch(`http://127.0.0.1:${port}/json/new?about:blank`,{method:'PUT'})).json();break}catch{await sleep(200)}}ws=new WebSocket(t.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r,{once:true}));
let n=0;const p=new Map();ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const q=p.get(m.id);p.delete(m.id);q?.(m.result)}});
const send=(method,params={})=>new Promise(r=>{const id=++n;p.set(id,r);ws.send(JSON.stringify({id,method,params}))});
const ev=async x=>(await send('Runtime.evaluate',{expression:x,returnByValue:true,awaitPromise:true})).result?.value;
const shot=async name=>{const s=await send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(out,name),Buffer.from(s.data,'base64'));console.log('shot',name)};
await send('Runtime.enable');await send('Page.enable');await send('Emulation.setDeviceMetricsOverride',{width:1500,height:1000,deviceScaleFactor:1,mobile:false});
await send('Page.navigate',{url:'http://127.0.0.1:3099/'});await sleep(16000);
const clickText=async txt=>{const ok=await ev(`(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.replace(/\\s+/g,'').includes(${JSON.stringify(txt.replace(/\s+/g,''))}));if(b){b.click();return true}return false})()`).catch(()=>false);await sleep(1200);return ok};
console.log('星際探索',await clickText('星際探索'));
console.log('after', (await ev('document.body.innerText.slice(0,300)')).replace(/\n/g,' | '));
await shot('voyage-01-hub.png');
// 舊版入口（可能在這頁）
console.log('遠航/舊版', await clickText('遠航') || await clickText('舊版') || await clickText('啟航'));
await sleep(1500);
await shot('voyage-02-launch.png');
console.log('準備', await clickText('配置隊伍與裝備') || await clickText('出航準備'));
await sleep(1800);
console.log('final', (await ev('document.body.innerText.slice(0,400)')).replace(/\n/g,' | '));
await shot('voyage-03-setup.png');
}finally{ws?.close();closePetTestBrowser(proc,profile)}
