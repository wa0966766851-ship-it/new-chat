import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {JSDOM} from 'jsdom';
import React,{act} from 'react';
registerHooks({load(url,context,next){if(url.endsWith('.css'))return{format:'module',source:'export default {};',shortCircuit:true};return next(url,context);}});
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,sessionStorage:dom.window.sessionStorage,
 HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,SVGElement:dom.window.SVGElement,IS_REACT_ACT_ENVIRONMENT:true,
 getComputedStyle:dom.window.getComputedStyle.bind(dom.window),requestAnimationFrame:(f:any)=>setTimeout(()=>f(performance.now()),16),cancelAnimationFrame:clearTimeout});
const {createRoot}=await import('react-dom/client');
const {default:Hub}=await import('../../src/components/InterstellarExploration/InterstellarHub');
const {default:Run}=await import('../../src/components/InterstellarExploration/legacy/LegacyInterstellarRun');
const {loadRun,RUN_KEY,moveRun,settleStoredBattle,prepareBattle,saveRun}=await import('../../src/modes/interstellar/legacy/runState');
const {markLegacyBattleReturn,hasLegacyBattleReturn}=await import('../../src/modes/interstellar/legacy/meta');
const {requestPageBack}=await import('../../src/shell/pageBack');
const {createBattleEndDelivery}=await import('../../src/battle/battleEndDelivery');
const {interstellarBattleSkin}=await import('../../src/modes/interstellar/presentation');
const {controlScene}=await import('../../src/shell/bridge');
const root=createRoot(document.getElementById('root')!);
const runProps={allElves:[],startingDiamonds:3,initialEquipType:'suit' as const,initialEquipId:'',selectedModifiers:[],onEndRun:()=>{},onStartBattle:()=>{}};
let outerBack=0;
const hubProps={allElves:[],onBack:()=>outerBack++,onStartBattle:()=>{}};
async function animation(){await act(async()=>{await new Promise(r=>setTimeout(r,500));});}
async function click(id:string){const b=document.querySelector<HTMLButtonElement>(`[data-testid="${id}"]`);assert.ok(b,id);await act(async()=>b.click());await animation();}
async function back(){await act(async()=>assert.equal(requestPageBack(),true));await animation();}
try{
 // Create a real save, then emulate the early-return/presentation completion race.
 await act(async()=>root.render(React.createElement(Run,runProps)));
 await act(async()=>root.render(null));
 const initial=loadRun(localStorage);const battle=prepareBattle(initial,'race',[1,1,1,1]);saveRun(localStorage,battle);
 let settlements=0;
 const delivery=createBattleEndDelivery<any>(()=>(winner,team)=>{settlements++;settleStoredBattle(localStorage,initial.runId,'race',winner,team);});
 assert.equal(delivery.notify('p1',[]),true,'early return settles before unmount');
 assert.equal(delivery.notify('p1',[]),false,'late presentation callback cannot duplicate reward');
 assert.equal(settlements,1);assert.equal(loadRun(localStorage).pendingBattle,null);
 markLegacyBattleReturn(localStorage);
 assert.equal(hasLegacyBattleReturn(localStorage),true);assert.equal(hasLegacyBattleReturn(localStorage),true,'outer peek does not consume');
 await act(async()=>root.render(React.createElement(Hub,hubProps)));
 assert.ok(document.body.textContent?.includes('戰鬥勝利'),'outer hub mounts the returned voyage result');
 await back(); // shell Back acknowledges result, rather than navigating out of the run.
 assert.equal(loadRun(localStorage).lastBattleResult,null,'acknowledgement is durable');
 const acknowledged=loadRun(localStorage);
 const current=acknowledged.layers[0].nodes.find((n:any)=>n.status==='current')??acknowledged.layers[0].nodes[0];
 assert.ok(moveRun(acknowledged,current.connections[0]),'can advance after acknowledging settlement');
 await act(async()=>root.render(null));
 await act(async()=>root.render(React.createElement(Hub,hubProps)));
 assert.equal(document.querySelector('[data-testid="classic-collectibles"]'),null,'no open collection wall on homepage');
 const entry=document.querySelector('[data-testid="expedition-hub"]')!;
 assert.ok(entry);assert.equal(entry.getAttribute('data-battle-theme'),'default');
 assert.ok(entry.className.includes('grid ecl-md:grid-cols-[1fr_auto] gap-10 items-center'));
 const card=entry.querySelector('[data-testid="voyage-statistics"]')!;
 assert.equal(card.querySelectorAll('[data-testid="voyage-crew"] img').length,5,'crew stays inside the small right card');
 assert.equal(card.querySelectorAll('[data-testid="voyage-stats"] > div').length,3);
 assert.ok(document.querySelector('[data-testid="future-expeditions"]'));
 await click('legacy-collectibles-entry');
 assert.ok(document.querySelector('[data-testid="classic-collectibles"]'));
 await back();assert.equal(document.querySelector('[data-testid="classic-collectibles"]'),null);
 await click('legacy-interstellar-entry');await back();
 assert.ok(document.querySelector('[data-testid="expedition-hub"]'),'Back from voyage mode selection returns to both-theme hub');
 assert.equal(outerBack,0,'subpage Back never jumps directly to lobby');
 assert.equal(interstellarBattleSkin('interstellar','legacy'),'default');
 assert.equal(interstellarBattleSkin('interstellar','eclipse'),'eclipse');
 assert.equal(interstellarBattleSkin('interstellar',undefined),'eclipse','old eclipse saves remain compatible');
 assert.equal(controlScene({view:'battle',specialMode:'interstellar',showEncyclopedia:false,interstellarOptions:{variant:'legacy'}}),'battle');
 // A completed run returns to mode selection and settles legacy progression once.
 await act(async()=>root.render(null));
 const ended={...loadRun(localStorage),runOver:true,runResult:'wiped',lastBattleResult:{runOver:true,runResult:'wiped',isWin:false,beans:0,exp:0}};
 localStorage.setItem(RUN_KEY,JSON.stringify(ended));markLegacyBattleReturn(localStorage);
 const eclipseMeta=localStorage.getItem('INTERSTELLAR_META');
 await act(async()=>root.render(React.createElement(Hub,hubProps)));
 assert.equal(document.querySelector('[data-testid="legacy-result-to-map"]')?.textContent?.trim(),'結束探索');
 assert.equal(loadRun(localStorage).runOver,true,'mounting the UI must not erase terminal state');
 await click('legacy-result-to-map');
 assert.equal(loadRun(localStorage),null,'finished run exits and clears its own save');
 assert.equal(localStorage.getItem('INTERSTELLAR_META'),eclipseMeta,'legacy end does not touch eclipse progression');
 console.log('Real hub DOM, default/eclipsed theme isolation, settlement race, persistent acknowledgement, next move and local Back passed');
}finally{await act(async()=>root.unmount());dom.window.close();}
