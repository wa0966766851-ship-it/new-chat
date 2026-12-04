import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {registerHooks} from 'node:module';
registerHooks({load(url,context,next){if(url.endsWith('.css'))return{format:'module',source:'export default {};',shortCircuit:true};return next(url,context);}});
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,sessionStorage:dom.window.sessionStorage,HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,SVGElement:dom.window.SVGElement,IS_REACT_ACT_ENVIRONMENT:true,getComputedStyle:dom.window.getComputedStyle.bind(dom.window),requestAnimationFrame:(f:any)=>setTimeout(()=>f(performance.now()),16),cancelAnimationFrame:clearTimeout});
const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
const {default:Run}=await import('../../src/components/InterstellarExploration/legacy/LegacyInterstellarRun');
const {loadRun,RUN_KEY}=await import('../../src/modes/interstellar/legacy/runState');
const {generateLayerMap}=await import('../../src/modes/interstellar/legacy/map');
const {buildExplorationSnapshot}=await import('../../src/modes/interstellar/legacy/battleSnapshot');
const {legacyRecruitPrice}=await import('../../src/modes/interstellar/legacy/management');
const {TITLE_CATALOG}=await import('../../src/data/titles');
const {requestPageBack}=await import('../../src/shell/pageBack');
const member=(id:string,n=110):any=>{const stats={hp:n,atk:n,def:n,spatk:n,spdef:n,speed:n};const e=buildExplorationSnapshot({id,battleId:id,name:id,level:100,type:'普通',baseStats:stats,skills:[{name:'測試技能',type:'普通',category:'物理',power:40,pp:5}],soulMark:{name:'測',description:'測試魂印',effectType:'none',effectValue:0}} as any,stats);return {...e,currentHp:77,explorationVitals:true,skills:e.skills.map(s=>({...s,pp:2,maxPp:5}))};};
const a=member('隊員甲'),b=member('隊員乙'),c=member('倉庫丙'),pool=[a,b,c,member('高階丁',120),member('低階戊',75)];
let launched:any;
const props={allElves:pool,startingDiamonds:3,initialEquipType:'suit' as const,initialEquipId:'morning_star',selectedModifiers:[],onEndRun:()=>{},onStartBattle:(p1:any)=>{launched=p1;}};
async function click(selector:string){const b=document.querySelector<HTMLButtonElement>(selector);assert.ok(b,selector);await act(async()=>b.click());}
async function text(label:string,scope:ParentNode=document){const b=[...scope.querySelectorAll('button')].find(b=>b.textContent?.trim()===label);assert.ok(b,label);await act(async()=>b.click());}
try{
 await act(async()=>root.render(<Run {...props}/>));await act(async()=>root.render(null));
 const seed={...loadRun(localStorage),runElves:[a,b],warehouse:[c],saerBeans:500,diamonds:10,vouchers:{C:1,B:1,A:1,S:2},layers:[{id:1,name:'測試星區',nodes:generateLayerMap(1).map(n=>({...n,status:n.id==='L1-1a'?'current':'unvisited'}))}]};
 localStorage.setItem(RUN_KEY,JSON.stringify(seed));await act(async()=>root.render(<Run {...props}/>));
 await click('[data-testid="voyage-bag-open"]');
 assert.equal(document.querySelectorAll('[data-zone="team"]').length,2);assert.equal(document.querySelectorAll('[data-zone="warehouse"]').length,1);
 await click('[data-voyage-member="隊員甲"]');await click('[data-voyage-member="倉庫丙"]');
 assert.equal(loadRun(localStorage).runElves[0].id,'倉庫丙');assert.equal(loadRun(localStorage).warehouse[0].currentHp,77);assert.equal(loadRun(localStorage).warehouse[0].skills[0].pp,2);
 const card=document.querySelector('[data-voyage-member="隊員乙"]')!;await text('設為首發',card);assert.equal(loadRun(localStorage).runElves[0].id,'隊員乙');
 await text('詳情',card);await act(async()=>{await new Promise(r=>setTimeout(r,300));});
 assert.ok(document.querySelector('[data-testid="elf-readonly-profile"]'),'actual shared profile loads');
 await act(async()=>assert.equal(requestPageBack(),true));assert.ok(document.querySelector('dialog[aria-label="探險背包"]'),'Back closes inner detail before bag');
 await click('[aria-label="關閉探險背包"]');await click('[data-testid="voyage-equipment-open"]');
 const dialog=document.querySelector('dialog[aria-label="途中換裝"]')!;const titles=[...dialog.querySelectorAll('[role="tab"]')].find(b=>b.textContent?.trim()==='稱號') as HTMLButtonElement;await act(async()=>titles.click());
 const title=Object.values(TITLE_CATALOG)[0];const option=[...dialog.querySelectorAll('button')].find(b=>b.textContent?.includes(title.name));assert.ok(option);await act(async()=>option.click());
 assert.equal(loadRun(localStorage).saerBeans,500,'preview has no fee');assert.equal(dialog.textContent?.includes('星蝕迴廊適應'),false,'no eclipse-only perks leaked');
 const confirm=[...dialog.querySelectorAll('button')].find(b=>b.textContent?.includes('確認換裝'))!;await act(async()=>confirm.click());assert.equal(loadRun(localStorage).saerBeans,400);assert.equal(loadRun(localStorage).equipType,'title');assert.equal(loadRun(localStorage).runElves[0].currentHp,77);await text('確認');
 const recruit=[...document.querySelectorAll('button')].find(b=>b.textContent?.trim()==='招募精靈')!;await act(async()=>recruit.click());await click('[data-voucher="S"]');
 const offer=JSON.stringify(loadRun(localStorage).recruitOffer);assert.equal(new Set(loadRun(localStorage).recruitOffer.map((o:any)=>o.elfId)).size,3);
 await click('[aria-label="關閉招募精靈"]');await act(async()=>recruit.click());await click('[data-voucher="S"]');assert.equal(JSON.stringify(loadRun(localStorage).recruitOffer),offer,'cancel/reopen keeps offer');
 const chosen=loadRun(localStorage).recruitOffer[0];await click(`[data-recruit-select="${chosen.elfId}"]`);
 const storageRadio=[...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')].find(e=>e.parentElement?.textContent?.includes('存入倉庫'))!;await act(async()=>storageRadio.click());
 assert.equal(loadRun(localStorage).diamonds,10);await click('[data-testid="recruit-confirm"]');
 const run=loadRun(localStorage);assert.equal(run.warehouse.length,2);assert.equal(run.vouchers.S,1);assert.equal(run.diamonds,10-(chosen.isTemp?0:legacyRecruitPrice(pool.find(e=>e.id===chosen.elfId)!,[])));assert.equal(run.recruitOffer,null);
 assert.equal(run.layers[0].nodes.find((n:any)=>n.id==='L1-1a').occupied,undefined,'recruit cannot clear an unplayed combat');await text('確認');
 await click('[data-testid="legacy-node-L1-start"]');await text('確認');
 const rested=loadRun(localStorage);for(const e of [...rested.runElves,...rested.warehouse]){assert.equal(e.currentHp,e.maxHp);assert.equal(e.skills[0].pp,5);}
 assert.deepEqual(rested.runElves[0].baseStats,b.baseStats,'rest does not bake equipment bonuses into species stats');
 await act(async()=>root.render(null));await act(async()=>root.render(<Run {...props}/>));await click('[data-testid="voyage-bag-open"]');assert.equal(document.querySelectorAll('[data-zone="warehouse"]').length,2,'warehouse survives reload');
 await act(async()=>root.render(null));
 localStorage.setItem(RUN_KEY,JSON.stringify({...seed,runElves:[{...a,currentHp:0}],warehouse:[c],lastBattleResult:{isWin:false,outcome:'p2',runOver:false,beans:0,exp:0},pendingBattle:null}));
 await act(async()=>root.render(<Run {...props}/>));await click('[data-testid="legacy-result-to-map"]');await click('[data-testid="voyage-bag-open"]');
 await click('[data-voyage-member="倉庫丙"]');await click('[data-voyage-member="隊員甲"]');assert.equal(loadRun(localStorage).runElves[0].id,'倉庫丙');
 await click('[aria-label="關閉探險背包"]');await click('[data-testid="voyage-engage"]');await text('發動攻擊');assert.ok(launched?.some((e:any)=>e.currentHp>0),'lineup wipe can reform from warehouse and fight again');
 console.log('Actual bag/warehouse swap, starter, nested shared details, equipment preview/fee/no heal, stable recruitment/confirmation/destination, no node bypass, all-owned rest and reload passed');
}finally{await act(async()=>root.unmount());dom.window.close();}
