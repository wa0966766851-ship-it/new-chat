import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try {
 const {CTHYAAT_SELF_KIT,extraElfKitByName,brinkkOperations}=await h.server.ssrLoadModule('/src/blocks/ops/brinkk.ts');
 const {CTHYAAT_CLAUSES}=await h.server.ssrLoadModule('/src/data/migrated5007BrinkkSoulKit.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const {mapTimingToNode}=await h.server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
 const {EffectTiming}=await h.server.ssrLoadModule('/src/effects/types.ts');
 assert.equal(CTHYAAT_CLAUSES,CTHYAAT_SELF_KIT,'展示與實際召喚只使用一份條款');
 assert.equal(extraElfKitByName('克塔亞特'),CTHYAAT_SELF_KIT);
 for(const entry of CTHYAAT_SELF_KIT)assert.equal(kitEntryIssue(entry),null,entry.customText);
 assert.equal(mapTimingToNode(EffectTiming.BATTLE_END),'battle_end');
 assert.equal(mapTimingToNode(EffectTiming.BATTLE_NODE),'battle_node');
 for(const side of ['p1','p2'] as const){
  const holder=h.unit('extra',0,[h.wait()],{maxHp:8001,extra:{isExtra:true}});
  const front=h.unit('front',2000,[h.wait()],{maxHp:2000});
  const small=h.unit('small',800,[h.wait()],{maxHp:800});
  const dead=h.unit('dead',0,[h.wait()],{maxHp:6000});
  const team=[front,small,dead,holder];const vanished:string[]=[];
  const ctx:any={actor:side,targetSide:side==='p1'?'p2':'p1',self:holder,rng:()=>0,
   getFullTeam:(s:string)=>{assert.equal(s,side);return team;},
   updateAnyElf:(s:string,id:string,patch:any)=>{assert.equal(s,side);Object.assign(team.find(e=>e.battleId===id)!,patch);},
   vanishElf:(s:string,e:any)=>{assert.equal(s,side);vanished.push(e.battleId);e.isVanished=true;}};
  const ops=brinkkOperations({liveElf:()=>front});
  const death=CTHYAAT_SELF_KIT.find((e:any)=>e.node==='self_fatal').params.clause.body[0].acts[0];
  ops[death.op](ctx,death.p);
  assert.equal(front.maxHp,1000,'各精靈均扣來源8001/8向下取整1000');assert.equal(front.currentHp,1000);
  assert.equal(small.maxHp,1);assert.equal(small.currentHp,1);assert.equal(dead.maxHp,5000);assert.equal(dead.currentHp,0);
  assert.deepEqual(vanished,['extra']);
  vanished.length=0;holder.isVanished=false;holder.currentHp=10;front.maxHp=2000;front.currentHp=2000;
  const end=CTHYAAT_SELF_KIT.find((e:any)=>e.node==='battle_end').params.clause.body[0].acts[0];
  ops[end.op](ctx,end.p);assert.deepEqual(vanished,['dead','small'],'所有死亡者及一隻存活背包；不含在場與自身');
  const immune={name:'入場免疫',effectMode:'kit',kit:[{codeId:'effect_sequence',node:'before_status_apply',source:'soulmark',role:'innate',order:0,
   params:{clause:{raw:'免疫異常',trig:'before_status',parsed:true,body:[{acts:[{op:'status_immunity_now',p:{}}]}]}}}]};
  const extra=h.unit('cth',10000,[h.wait()],{extra:{isExtra:true,kit:CTHYAAT_SELF_KIT.filter((e:any)=>e.order===0),summonerId:'front'}});
  const [v]=await h.play(side,{self:h.unit('front',10000,[h.wait()],{extra:{soulMark:immune}}),selfBench:[extra],opp:h.unit('foe',10000,[h.wait()]),turns:()=>['pass','pass']});
  assert.ok(v.state[side+'Timers'].some((t:any)=>t.payload?.block?.powDamageType==='true'),'漸凍失敗時附加依在場真傷次數指數減半的三回合效果');
  assert.ok(!v.state[(side==='p1'?'p2':'p1')+'Timers'].some((t:any)=>t.payload?.block?.powDamageType==='true'),'不得掛至敵方');
  {
   const drain=CTHYAAT_SELF_KIT.find((e:any)=>e.node==='battle_node');
   assert.equal(drain.params.clause.trig,'battle_node','使用者裁定：任意戰鬥階段節點＝官方每個節點');
   // 原文：「己方精靈任意戰鬥階段節點結算時自身額外汲取己方在場精靈當前體力¼」。
   // 驗收三件事：①每個節點都結算（次數＝引擎實際廣播的節點數）；②汲取對象是「克塔亞特同隊的在場精靈」，
   // 不是對手、也不是克塔亞特自己；③低血量時向下取整、不會把目標扣到 0 以下。
   const nodes:string[]=[];
   const playDrain=(hp:number,skill=h.wait())=>h.play(side,{
    self:h.unit('front',hp,[skill],{maxHp:10000000}),
    selfBench:[h.unit('cth',1000,[h.wait()],{maxHp:20000000,extra:{isExtra:true,kit:[drain],summonerId:'front'}}),h.unit('reserve',900,[h.wait()])],
    opp:h.unit('foe',40000,[h.wait()]),onNode:id=>nodes.push(id)
   });
   const [round]=await playDrain(10000000);
   const drainLogs=round.logs.filter((t:string)=>t.includes('體力調整'));
   assert.equal(drainLogs.length,nodes.length,side+' 每個官方節點都汲取一次（日誌筆數＝節點數）');
   assert.ok(drainLogs.every((t:string)=>t.includes('front')),side+' 汲取對象是己方在場精靈');
   assert.ok(!drainLogs.some((t:string)=>t.includes('foe')),side+' 不得汲取對手');
   assert.ok(!drainLogs.some((t:string)=>t.includes('cth')),side+' 不得汲取克塔亞特自己');
   // 逐次以「當前體力」取 ¼：每筆扣血量都等於「該筆之前的剩餘體力 ÷ 4 向下取整」。
   for(const id of ['1.1','1.3','2.1','4.10','5'])assert.ok(nodes.includes(id),id);
   assert.equal(nodes.filter(id=>id==='3.1').length,2,'雙方出手');
   const amounts=round.logs.filter((t:string)=>t.includes('體力調整')).map((t:string)=>Number((t.match(/（-(\d+)）/)||[])[1]||0));
   let running=10000000;
   for(const [i,amt] of amounts.entries()){
    const fromCurrent=Math.floor(running/4);
    assert.equal(amt,fromCurrent,`${side} 第 ${i+1} 筆汲取 ${amt} 應為當時剩餘 ${running} 的 ¼＝${fromCurrent}`);
    running-=amt;
   }
   assert.equal(round.self.currentHp,running,side+' 最終體力＝初始體力逐筆扣除汲取量');
   assert.equal(round.state[side+'Team'][1].currentHp,1000+10000000-running,'實扣量回填汲取者');
   // 關鍵語意（使用者 2026-12-12）：汲取對象是「克塔亞特所在隊伍的在場精靈」，
   // 不是對手、也不是克塔亞特自己；而且只吸在場那一隻，不會把整隊吸光、也不會把目標吸死。
   assert.ok(round.self.currentHp>0,side+' 在場精靈被汲取後仍存活（不會被吸死）');
   assert.equal(round.opp.currentHp,40000,side+' 對手完全不受汲取影響');
   const bench=round.state[side+'Team'].filter((e:any)=>!e.isExtra&&e.battleId!==round.self.battleId);
   for(const b of bench)assert.equal(b.currentHp,b.maxHp,`${side} 後備 ${b.name} 不受汲取影響`);
   // 回滿後第一筆須從滿體力重算，不能延續先前的汲取序列。
   const [healed]=await playDrain(40000,h.kitSkill('回滿',[{op:'heal',p:{side:'self',ratio:1}}]));
   const healedDrains=healed.logs.filter((t:string)=>t.includes('體力調整'));
   assert.ok(healedDrains.findIndex((t:string)=>t.includes('（-2500000）'))>0,side+' 中途回滿後按 10000000 的 ¼ 汲取');
   // 低血量：向下取整、不扣到 0 以下（hp=4 → ¼=1，剩 3；hp=1 → ¼=0，剩 1）。
   for(const hp of [1,3,4]){
    const low=await playDrain(hp);
    assert.equal(low[0].self.currentHp,hp-Math.floor(hp/4),'低血量按當前體力向下取整');
    let remain=hp;
    for(const t of low[0].logs.filter((x:string)=>x.includes('體力調整'))){
     const amt=Number((t.match(/（-(\d+)）/)||[])[1]||0);
     assert.ok(amt<=remain,`${side} 體力 ${hp} 時單筆汲取 ${amt} 不得超過剩餘 ${remain}`);
     remain-=amt;
    }
    assert.equal(low[0].self.currentHp,remain,`${side} 體力 ${hp} 汲取後剩 ${remain}`);
    assert.ok(low[0].self.currentHp>=1,`${side} 體力 ${hp} 不得被汲取到 0 以下`);
   }
  }
 }
 console.log('克塔亞特：單一條款、P1/P2漸凍失敗、來源體力1/8、戰鬥結束消逝、每個節點汲取一次通過');
}finally{await h.close();}
