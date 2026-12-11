import assert from 'node:assert/strict';
import {changeRunEquipment,moveRunMember,setRunStarter,restoreExpeditionMember,ensureSRecruitOffer,legacyRecruitPrice} from '../../src/modes/interstellar/legacy/management';
import {loadRun,RUN_KEY,prepareBattle,settleBattle,recruitRun} from '../../src/modes/interstellar/legacy/runState';
import {SUIT_CATALOG} from '../../src/data/suitsAndEyewears';
import {TITLE_CATALOG} from '../../src/data/titles';
const elf=(id:string,n=110):any=>({id,battleId:id,name:id,baseStats:{hp:n,atk:n,def:n,spatk:n,spdef:n,speed:n},currentHp:40,maxHp:100,skills:[{name:'測試',pp:2,maxPp:5}],soulMark:{name:'測',description:''}});
const a=elf('a'),b=elf('b'),c=elf('c'),dead={...elf('dead'),currentHp:0};
const base:any={runId:'r',revision:0,runElves:[a,b],warehouse:[c],equipType:'suit',equipId:Object.keys(SUIT_CATALOG)[0],saerBeans:500,diamonds:10,vouchers:{S:2,A:1,B:1,C:1},selectedModifiers:[],currentLayer:1,fuel:5,earnedExp:0,collectibles:[],layers:[{id:1,nodes:[{id:'combat',type:'combat',status:'current',connections:[]}]}]};
for(const [type,items] of [['suit',SUIT_CATALOG],['title',TITLE_CATALOG]] as const)for(const id of Object.keys(items)){
 const changed=changeRunEquipment({...base,equipId:'unselected'},type,id)!;assert.ok(changed);assert.equal(changed.saerBeans,400);assert.deepEqual(changed.runElves,base.runElves);assert.deepEqual(changed.warehouse,base.warehouse);
}
for(const patch of [{pendingBattle:{}},{lastBattleResult:{}},{runOver:true},{saerBeans:99}])assert.equal(changeRunEquipment({...base,...patch},'title',Object.keys(TITLE_CATALOG)[0]),null);
assert.equal(changeRunEquipment(base,'suit','missing'),null);
const swapped=moveRunMember(base,{zone:'team',index:0},{zone:'warehouse',index:0})!;
assert.deepEqual(swapped.runElves,[c,b]);assert.deepEqual(swapped.warehouse,[a]);assert.equal(swapped.runElves[0].skills[0].pp,2);
const stored=moveRunMember(base,{zone:'team',index:0},{zone:'warehouse',index:1})!;assert.equal(stored.runElves.length,1);assert.equal(stored.warehouse.length,2);
assert.equal(moveRunMember(stored,{zone:'team',index:0},{zone:'warehouse',index:2}),null,'last lineup member cannot disappear');
assert.deepEqual(setRunStarter(base,1)!.runElves,[b,a]);assert.equal(setRunStarter({...base,runElves:[a,dead]},1),null);
const full={...base,runElves:Array.from({length:6},(_,i)=>elf('team'+i))};
const joined=recruitRun(full,'A',elf('new'),1,-1,'warehouse')!;assert.equal(joined.runElves.length,6);assert.equal(joined.warehouse.length,2);assert.equal(joined.diamonds,9);assert.equal(joined.vouchers.A,0);
const replaced=recruitRun(full,'A',elf('new'),1,2)!;assert.equal(replaced.runElves[2].id,'new');assert.ok(replaced.warehouse.some((e:any)=>e.id==='team2'));
for(const patch of [{pendingBattle:{}},{lastBattleResult:{}},{runOver:true},{diamonds:0}])assert.equal(recruitRun({...full,...patch},'A',elf('new'),1,-1,'warehouse'),null);
const offer=ensureSRecruitOffer(base,[elf('low',50),a,b,c,elf('d')],()=>.5);assert.equal(offer.recruitOffer.length,3);assert.equal(new Set(offer.recruitOffer.map((o:any)=>o.elfId)).size,3);
assert.equal(offer.diamonds,10);assert.equal(offer.vouchers.S,2);assert.equal(ensureSRecruitOffer(offer,[a,b,c],()=>{throw Error('cancel must not reroll');}),offer);
assert.equal(recruitRun(offer,'S',elf('new'),1,-1,'warehouse')!.recruitOffer,null);
// 2026-12-05 招募重做：分級＝命運之輪等級；用令免鑽石、鑽石招募依等級付費（C1/B2/A4/S8）
{
  const {legacyGrade,matchesLegacyVoucher,canRecruitWith,RECRUIT_DIAMOND_PRICE}=await import('../../src/modes/interstellar/legacy/management');
  const {DEFAULT_ELVES}=await import('../../src/data/defaultElves');
  const {getElfDisplayRank}=await import('../../src/utils/elfDisplayRank');
  for(const e of DEFAULT_ELVES)assert.equal(legacyGrade(e),getElfDisplayRank(e));
  const byRank=(r:string)=>DEFAULT_ELVES.find(e=>getElfDisplayRank(e)===r&&e.skills?.length)!;
  const S=byRank('S'),A=byRank('A'),B=byRank('B'),C=byRank('C');
  assert.equal(legacyRecruitPrice(S,[]),RECRUIT_DIAMOND_PRICE.S);assert.equal(legacyRecruitPrice(A,['cost_recruit']),RECRUIT_DIAMOND_PRICE.A+1);assert.equal(legacyRecruitPrice(S,[],'S'),0,'用令免鑽石');
  assert.ok(matchesLegacyVoucher(S,'S')&&matchesLegacyVoucher(B,'S')&&matchesLegacyVoucher(C,'S'),'S 級令可選所有等級');
  assert.ok(matchesLegacyVoucher(B,'A')&&!matchesLegacyVoucher(S,'A'),'A 級令只到 A');
  assert.ok(!matchesLegacyVoucher(B,'C')&&matchesLegacyVoucher(C,'C'));
  assert.ok(canRecruitWith(S,'diamond'),'鑽石招募不限等級');
  assert.ok(DEFAULT_ELVES.filter(e=>matchesLegacyVoucher(e,'S')).length>=50,'S 級令可自選全部精靈（不再三選一）');
  const viaVoucher=recruitRun(full,'S',elf('new'),0,-1,'warehouse')!;assert.equal(viaVoucher.vouchers.S,1,'消耗 1 張令');assert.equal(viaVoucher.diamonds,10);
  const viaDiamond=recruitRun(full,'diamond',elf('new'),8,-1,'warehouse')!;assert.deepEqual(viaDiamond.vouchers,full.vouchers,'鑽石招募不動令');assert.equal(viaDiamond.diamonds,2);
  assert.equal(recruitRun({...full,diamonds:3},'diamond',elf('new'),8,-1,'warehouse'),null,'鑽石不足');
}
// 燃料耗盡：無事可做、不在補給站、買不起燃料箱、飛不到任何節點 → 探索失敗
{
  const {isFuelStranded,strandRun}=await import('../../src/modes/interstellar/legacy/runState');
  const layer=(curType:string,extra:any={})=>[{id:1,nodes:[{id:'n0',type:curType,status:'current',occupied:true,x:0,y:0,...extra},{id:'n1',type:'combat',x:100,y:0}]}];
  const r0={...base,fuel:0,layers:layer('combat'),saerBeans:50};
  assert.equal(isFuelStranded(r0),true);
  assert.equal(isFuelStranded({...r0,fuel:5}),false,'燃料足夠');
  assert.equal(isFuelStranded({...r0,layers:layer('heal')}),false,'補給站可補燃料');
  assert.equal(isFuelStranded({...r0,layers:layer('shop'),saerBeans:100}),false,'買得起燃料箱');
  assert.equal(isFuelStranded({...r0,layers:layer('event_chance',{occupied:false,status:'current'})}),false,'事件未處理');
  assert.equal(isFuelStranded({...r0,pendingBattle:{}}),false);
  const over=strandRun(r0);assert.equal(over.runOver,true);assert.equal(over.runResult,'fuel_out');assert.equal(over.lastBattleResult.outcome,'fuel_out');
}
assert.equal(restoreExpeditionMember(dead).currentHp,100);assert.equal(restoreExpeditionMember(dead).skills[0].pp,5);
const p=prepareBattle({...base,runElves:[a],warehouse:[c]},'battle',[1,1,1,1]);
const lost=settleBattle(p,'battle','p2',[{...a,currentHp:0}]);assert.equal(lost.runOver,undefined,'alive warehouse prevents false wipe');assert.equal(lost.warehouse[0].currentHp,40,'warehouse never fights');
const wipe=settleBattle({...p,warehouse:[dead]},'battle','p2',[{...a,currentHp:0}]);assert.equal(wipe.runOver,true);
const raw=JSON.stringify(lost);const loaded=loadRun({getItem:k=>k===RUN_KEY?raw:null,setItem:()=>{}});assert.equal(loaded.runOver,undefined);
assert.equal(base.saerBeans,500);assert.equal(base.runElves[0].currentHp,40,'commands do not mutate source');
console.log('Full equipment catalogue/fee guards; roster+warehouse HP/PP preservation; recruitment destinations/fees/stable offers; all-owned wipe passed');
