import assert from 'node:assert/strict';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import Run from '../../src/components/InterstellarExploration/legacy/LegacyInterstellarRun';
import {RUN_KEY,loadRun,prepareBattle} from '../../src/modes/interstellar/legacy/runState';
import {generateLayerMap} from '../../src/modes/interstellar/legacy/map';
import {buildExplorationSnapshot} from '../../src/modes/interstellar/legacy/battleSnapshot';
const dom=new JSDOM('<div id="root"></div>',{url:'http://localhost/'});
Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,HTMLElement:dom.window.HTMLElement,Element:dom.window.Element,SVGElement:dom.window.SVGElement,IS_REACT_ACT_ENVIRONMENT:true,getComputedStyle:dom.window.getComputedStyle.bind(dom.window),requestAnimationFrame:(f:any)=>setTimeout(()=>f(performance.now()),16),cancelAnimationFrame:clearTimeout});
const {createRoot}=await import('react-dom/client');const root=createRoot(document.getElementById('root')!);
const elf:any=buildExplorationSnapshot({id:'fixture',name:'測試隊員',level:100,type:'普通',baseStats:{hp:100,atk:100,def:100,spatk:100,spdef:100,speed:100},skills:[{name:'測試',power:10,type:'普通',category:'物理',pp:5}],soulMark:{name:'測',description:'',effectType:'none',effectValue:0}} as any,{hp:100,atk:100,def:100,spatk:100,spdef:100,speed:100});
let launch:any;let ends=0;
const props={allElves:[elf],startingDiamonds:3,initialEquipType:'suit' as const,initialEquipId:'',selectedModifiers:[],onEndRun:()=>{ends++;localStorage.removeItem(RUN_KEY);},onStartBattle:(p1:any,p2:any,mode:any,options:any)=>{launch={p1,p2,mode,options};}};
async function click(selector:string){const b=document.querySelector<HTMLButtonElement>(selector);assert.ok(b,selector);await act(async()=>b.click());}
try{
 await act(async()=>root.render(<Run {...props}/>));await act(async()=>root.render(null));const baseline=loadRun(localStorage);
 for(let layer=1;layer<=6;layer++)for(const outcome of ['p1','p2','exit','draw'] as const){
  launch=null;localStorage.setItem(RUN_KEY,JSON.stringify({...baseline,runId:`${layer}-${outcome}`,runElves:[{...elf,battleId:'self'}],currentLayer:layer,layers:[{id:layer,name:`星區${layer}`,nodes:generateLayerMap(layer).map(n=>({...n,status:n.type==='boss'?'current':'unvisited'}))}],lastBattleResult:null,pendingBattle:null}));
  await act(async()=>root.render(<Run {...props}/>));await click('[data-testid="voyage-engage"]');
  const attack=[...document.querySelectorAll('button')].find(b=>b.textContent?.trim()==='發動攻擊');assert.ok(attack);await act(async()=>attack.click());assert.ok(launch);
  await act(async()=>root.render(null));
  launch.options.interstellarOptions.onBattleEnd(outcome,[{...launch.p1[0],currentHp:outcome==='p2'?0:123}]);
  const settled=loadRun(localStorage);assert.equal(settled.pendingBattle,null);
  await act(async()=>root.render(<Run {...props}/>));
  const terminal=outcome==='p2'||outcome==='p1'&&layer===6;
  const endBefore=ends;await click('[data-testid="legacy-result-to-map"]');
  if(terminal){assert.equal(ends,endBefore+1);assert.equal(loadRun(localStorage),null);}
  else{const run=loadRun(localStorage);assert.equal(run.lastBattleResult,null);assert.equal(run.currentLayer,outcome==='p1'?layer+1:layer);const buttons=[...document.querySelectorAll<HTMLButtonElement>('[data-fuel-cost]')];assert.ok(buttons.some(b=>Number(b.dataset.fuelCost)>0&&!b.disabled),'map remains operable after result');}
  await act(async()=>root.render(null));
 }
 // Reopen an old sixth-boss save missing terminal flags: restore summary, never leave a dead end.
 const old={...baseline,currentLayer:6,layers:[{id:6,nodes:generateLayerMap(6).map(n=>({...n,occupied:n.type==='boss'}))}],lastBattleResult:null};
 localStorage.setItem(RUN_KEY,JSON.stringify(old));assert.equal(loadRun(localStorage).runResult,'victory');
 await act(async()=>root.render(<Run {...props}/>));assert.ok(document.querySelector('[data-testid="legacy-result-to-map"]')?.textContent?.includes('結束探索'));
 console.log('All six layers × victory/defeat/retreat/draw: real battle handoff, cleared pending, next-layer map, final summary and legacy terminal recovery passed');
 await act(async()=>root.render(null));
 const checkpoint=prepareBattle({...baseline,runElves:[{...elf,battleId:'self'}],lastBattleResult:null},'checkpoint',[1,1,1,1],{p1:[elf],p2:[elf]});
 localStorage.setItem(RUN_KEY,JSON.stringify(checkpoint));launch=null;
 await act(async()=>root.render(<Run {...props} allElves={[]}/>));
 await click('[data-testid="voyage-resume-battle"]');assert.ok(launch,'resume saved teams without generating a new enemy');
 await act(async()=>root.render(null));await act(async()=>root.render(<Run {...props} allElves={[]}/>));
 await click('[data-testid="voyage-retreat-pending"]');assert.equal(loadRun(localStorage).pendingBattle,null);
 assert.equal(loadRun(localStorage).lastBattleResult.outcome,'exit');await click('[data-testid="legacy-result-to-map"]');
 assert.equal(loadRun(localStorage).lastBattleResult,null,'interrupted battle has a working retreat-to-map route');
}finally{await act(async()=>root.unmount());dom.window.close();}
