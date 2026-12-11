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
 }
 console.log('克塔亞特：單一條款、P1/P2漸凍失敗、來源體力1/8、戰鬥結束消逝通過');
}finally{await h.close();}
