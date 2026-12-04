import assert from 'node:assert/strict';
import {parseSkill} from '../src/blocks/parse';
import {sequenceIssue} from '../src/effects/sequenceContract';
const pairs=[
 ['2回合內每回合50%閃避對手攻擊','2回合內50%閃避對手攻擊技能'],
 ['先出手時，額外附加50點固定傷害','先出手則額外附加50點固定傷害'],
 ['後出手時，50%使自身攻擊提升2個等級','後出手則50%機率自身攻擊+2'],
 ['50%恢復自身所有技能PP值2點','若50%機率則恢復自身所有技能PP值2點'],
 ['體力低於1/2時威力2倍','自身體力低於最大體力的1/2時威力翻倍'],
 ['2回合內每回合所受的技能傷害減少50點','2回合內所受的技能傷害減少50點'],
 ['2回合內每回合被攻擊所受到的傷害不超過200','2回合內自身受到攻擊傷害不超過200點'],
];
for(const [text,canonical] of pairs){
 const a=parseSkill('x',text), b=parseSkill('x',canonical);
 assert.deepEqual(a.clauses.map(({trig,body})=>({trig,body})),b.clauses.map(({trig,body})=>({trig,body})),text);
 for(const c of a.clauses){
  assert.equal(c.parsed,true,text);assert.deepEqual(c.rest,[]);
  const {rest,...clause}=c;assert.equal(sequenceIssue(clause),null,text);
 }
}
for(const text of ['先出手時，額外附加未知傷害','體力低於未知時威力2倍'])
 assert.ok(parseSkill('x',text).clauses.some(c=>!c.parsed),text);
console.log(`${pairs.length}種官方語序對齊既有動作與條件；連鎖契約及未知文字保守拒絕通過`);
