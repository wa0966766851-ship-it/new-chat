import assert from 'node:assert/strict';
import React, {act} from 'react';
import {JSDOM} from 'jsdom';
import {createServer} from 'vite';

const server = await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
const dom = new JSDOM('<main></main>');
Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
const {createRoot} = await import('react-dom/client');
const root = createRoot(document.querySelector('main')!);
try {
  const {useLocalRelay} = await server.ssrLoadModule('/src/components/battle/useLocalRelay.tsx');
  const {relayOwners} = await server.ssrLoadModule('/src/battle/localRelay.ts');
  const elf = (battleId:string)=>({battleId,id:'same',name:'同名',currentHp:500,maxHp:500,statStages:{},skills:[]});
  const team = [...'ABCDEF'].map(elf);
  assert.equal(relayOwners(team.slice(1)),undefined);
  assert.equal(relayOwners([...team.slice(1),team[1]]),undefined);
  const foe = elf('X');
  let live = {p1:team[0],p1Team:team,p1ActiveIndex:0,p2:foe,p2Team:[foe],p2ActiveIndex:0,
    phase:'p1_select',turnNumber:1,p1Timers:[],p2Timers:[]};
  const events:string[]=[];
  const engine = {getState:()=>live,presentation:{busy:false},onPass:()=>events.push('pass'),
    onSkillSelect:()=>events.push('skill'),onUseItem:()=>events.push('item'),
    onSwitchElf:(_:string,i:number)=>events.push('switch'+i)};
  let controls:typeof engine;
  function Probe(){
    const relay = useLocalRelay(engine,live,true,team,false);
    controls=relay.controls;
    return <>{relay.overlay}</>;
  }
  const render = ()=>act(()=>{root.render(<Probe/>);});
  const accept = ()=>act(()=>document.querySelector('button')!.click());
  const pass = (side='p1')=>(controls.onPass as Function)(side);
  await render();
  assert.match(document.body.textContent!,/請交給玩家一/);
  pass();
  await accept();
  pass('p2');
  engine.presentation.busy=true;
  pass();
  engine.presentation.busy=false;
  pass();
  (controls!.onSkillSelect as Function)('p1',{});
  (controls!.onUseItem as Function)('p1',{});
  controls!.onSwitchElf('p1',3);
  assert.deepEqual(events,['pass','skill','item','switch3']);
  assert.equal(document.querySelector('button'),null);
  const old=controls!;
  live={...live,p1:team[3],p1ActiveIndex:3,turnNumber:2};
  await render();
  assert.match(document.body.textContent!,/請交給玩家二/);
  pass();
  await accept();
  (old.onPass as Function)('p1');
  pass();
  assert.deepEqual(events.slice(4),['pass']);
  live={...live,p1:team[4],p1ActiveIndex:4,turnNumber:3};
  await render();
  assert.equal(document.querySelector('button'),null);
  live={...live,p1:{...team[4],currentHp:0},phase:'forced_switch_p1'};
  await render();
  pass();
  controls!.onSwitchElf('p1',0);
  assert.deepEqual(events.slice(5),['switch0']);
  live={...live,p1:team[0],p1ActiveIndex:0,phase:'p1_select'};
  await render();
  assert.match(document.body.textContent!,/請交給玩家一/);
  console.log('同屏共鬥交接、舊指令、同席切換、強制補位通過');
} finally {
  await act(()=>root.unmount());
  dom.window.close();
  await server.close();
}
