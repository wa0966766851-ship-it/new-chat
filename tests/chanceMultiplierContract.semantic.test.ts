import assert from 'node:assert/strict';
import {parseSkill} from '../src/blocks/parse';
import {sequenceIssue} from '../src/effects/sequenceContract';
for(const text of ['60%令對手麻痺，自身處於能力提升狀態時機率翻倍','60%機率傷害為2倍，自身處於能力提升狀態時機率翻倍']){
 const {rest,...clause}=parseSkill('機率查對',text).clauses[0];
 assert.equal(clause.parsed,true);assert.equal(sequenceIssue(clause),null,text);
 const act=clause.body[0].acts[0];assert.ok(act.p.chanceX2If);
 assert.equal(act.p.chance,60);assert.ok(!clause.body[0].cond?.some(c=>c.c==='chance'),'機率先合併翻倍再擲，不能保留另一道60%門檻');
 const bad=structuredClone(clause);bad.body[0].acts[0].p.chanceX2If={c:'unknown',p:{},label:'未知'};
 assert.ok(sequenceIssue(bad));
 const missing=structuredClone(clause);delete missing.body[0].acts[0].p.chance;
 assert.ok(sequenceIssue(missing));
 const over=structuredClone(clause);over.body[0].acts[0].p.chance=101;assert.ok(sequenceIssue(over));
}
console.log('既有條件機率翻倍的積木契約：狀態／增傷支援，未知條件與非法機率拒絕通過');
