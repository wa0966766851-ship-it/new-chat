import assert from 'node:assert/strict';
import {active,autopilot,forecast,grade,hitPower,nextStage,resolveRaid,startRaid,valid,type Raid} from '../src/battle/worldBoss';
import {keys,preset,risk,weight,ceiling,type Pacts} from '../src/battle/eclipse';
import type {Elf} from '../src/types';
import * as M from '../src/battle/matchSession';
const elf={name:'測試',calculatedStats:{hp:900,atk:800,spatk:750},skills:[{category:'特殊',power:200},{category:'物理',power:190},{category:'屬性',power:0}]} as Elf;
const team=Array(6).fill(elf);
const make=(p:Pacts={})=>startRaid([team,team],'hunt',p);
const step=(r:Raid)=>resolveRaid(r,[autopilot(r,0),autopilot(r,1)]);
assert.equal(ceiling,920);
assert.equal(keys.length,32);
assert.equal(risk({}),0);
for(const k of keys){
  assert.ok(weight(k,1)<weight(k,2)&&weight(k,2)<weight(k,3));
  for(const n of [1,2,3] as const){
    let r=make({[k]:n});
    assert.equal(risk(r.pacts),weight(k,n));
    for(let turn=0;turn<120&&!r.result;turn++){
      const next=r.between?nextStage(r):step(r);
      assert.notEqual(next,r);
      assert.ok(next.hp>=0&&next.hp<=next.max);
      for(const s of next.sides)for(const u of s.units)assert.ok(u.hp>=0&&u.hp<=u.max);
      r=next;
    }
    assert.ok(r.result,k);
  }
}
let r=make({echo:1});
let total=0;
while(!r.result&&total++<120){
  if(r.between){
    const next=nextStage(r);
    assert.ok(next.max>r.max);
    assert.ok(forecast(next).damage>forecast({...r,round:1}).damage);
    assert.equal(next.round,1);
    assert.equal(active(next,0).hp,active(next,0).max);
    r=next;
  }else r=step(r);
}
assert.equal(r.result,'十二輪制霸');
assert.equal(grade(r).earned,risk(r.pacts));
assert.equal(step(r),r);
const alt={...elf,name:'換首領',skills:[{category:'特殊',name:'測試招',power:200},{category:'屬性',name:'整備',power:0}]} as Elf;
const custom=startRaid([team,team],'hunt',{},alt);
assert.equal(forecast(custom).name,'測試招');
assert.equal(forecast(custom).damage,Math.round(280*0.65*1.25));
const custom2=step(custom);
assert.equal(forecast({...custom2,intent:{slot:1,target:0}}).restore,105);
assert.equal(forecast({...custom2,intent:{slot:0,target:0}}).name,'測試招');
assert.equal(forecast(make()).name,'極晝穿刺');
assert.equal(alt.skills[0].power,200);
const hard=make(preset(3));
assert.equal(grade(hard).earned,0);
assert.equal(active(hard,0).level,25);
assert.equal(hard.limit,5);
assert.equal(valid(hard,0,{kind:'skill',slot:0}),false);
assert.equal(hitPower({...hard,round:2},0,100),0);
assert.equal(forecast(hard).targets.length,2);
assert.ok(forecast(hard).damage>forecast(make()).damage*4);
const first=make({revive:2});
const reborn=step({...first,hp:1});
assert.equal(reborn.revived,true);
assert.equal(reborn.hp,Math.ceil(first.max*0.6));
assert.equal(step({...reborn,hp:1}).between,true);
const base=make();
const sequence:import('../src/battle/worldBoss').RaidCue[]=[];
const choice:import('../src/battle/worldBoss').Orders=[{kind:'strike'},{kind:'switch',slot:5}];
const withPlayback=resolveRaid(base,choice,sequence);
assert.deepEqual(withPlayback,resolveRaid(base,choice),'播放不能改變結算');
assert.deepEqual(sequence.map(x=>x.kind),['order','order','boss','life']);
assert.equal(withPlayback.sides[1].active,5);
assert.equal(base.sides[1].active,0);
const finisher:typeof sequence=[];
resolveRaid({...base,hp:1},choice,finisher);
assert.equal(finisher.some(c=>c.kind==='boss'),false);
const paired=resolveRaid(make(),[{kind:'strike'},{kind:'skill',slot:2}]);
assert.equal(paired.max-paired.hp,270);
assert.equal(active(paired,1).moves[2].cool,2);
let infinite=startRaid([team,team],'endless',{strike:1});
for(let t=0;t<12;t++)infinite=step(infinite);
assert.ok(infinite.stage>1);
assert.equal(infinite.result,'挑戰完成');
assert.equal(grade(infinite).earned,risk(infinite.pacts));
const mem=()=>{const map=new Map<string,string>();return {getItem:(k:string)=>map.get(k)??null,setItem:(k:string,v:string)=>void map.set(k,v),removeItem:(k:string)=>void map.delete(k)};};
const session=mem(),ladder=mem();
ladder.setItem(M.LADDER_KEY,JSON.stringify({points:123}));
for(const format of ['peak_3v3','peak_6v6'])for(const preset of ['competitive','master','wild','expert','custom']){
  if(format==='peak_3v3' && preset==='expert')continue;
  const old=format==='peak_6v6'&&preset==='competitive'?123:0;
  assert.equal(M.readLadder(ladder,format,preset).points,old);
  M.startMatchSession({kind:'ranked',format,preset},session);
  M.recordMatchResult('p1',12,{session,ladder});
  assert.equal(M.readLadder(ladder,format,preset).points,old+30);
}
assert.equal(M.readLadder(ladder).points,153);
console.log('32 因子 × 3 級、十二輪連戰、雙 AI、重構、累積傷害、天梯分流通過');
