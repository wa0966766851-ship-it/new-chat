import assert from 'node:assert/strict';
import {parseSkill} from '../src/blocks/parse';

const body=(text:string)=>{
  const p=parseSkill('查對',text);
  assert.ok(p.clauses.length);
  for(const c of p.clauses){assert.equal(c.parsed,true);assert.deepEqual(c.rest,[]);}
  return p.clauses.map(({trig,body})=>({trig,body}));
};
for(const amount of ['25%','1/3']) {
  assert.deepEqual(body(`給對手造成傷害時，傷害數值的${amount}恢復自身體力`),body(`造成傷害的${amount}恢復自身體力`));
  assert.deepEqual(body(`給對方造成傷害時,傷害數值的${amount}恢復自身體力`),body(`造成傷害的${amount}恢復自身體力`));
}
assert.deepEqual(body('將能力下降狀態反饋給對手'),body('將自身能力下降狀態反饋給對手'));
assert.ok(parseSkill('未確認','將對手能力下降狀態反饋給自身').clauses.some(c=>!c.parsed));
console.log('官方吸血、弱化反饋句型對齊既有積木，未知反向句型不冒充實裝');
