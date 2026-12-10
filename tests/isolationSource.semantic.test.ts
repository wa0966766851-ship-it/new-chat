import assert from 'node:assert/strict';
import {WEIERSHI_SEED} from '../src/data/weiershi';
import {isolationBlocks} from '../src/battle/isolation';
const mk=(id:string,hp:number,extra:any={})=>({id,battleId:id,currentHp:hp,maxHp:100,...extra});
for(const side of ['p1','p2'] as const){
 const other=side==='p1'?'p2':'p1';
 for(const bench of [false,true]){
  const wei=mk('wei',100,{soulMark:WEIERSHI_SEED.soulMark}),ally=mk('ally',100),enemy=mk('enemy',100),reserve=mk('reserve',100);
  const field=bench?ally:wei,off=bench?wei:ally;
  const state:any={[side]:field,[other]:enemy,[side+'Team']:[wei,ally],[other+'Team']:[enemy,reserve]};
  for(const kind of ['nontrue','true','heal','hp'] as const){
    assert.equal(isolationBlocks(state,other,enemy,side,off.battleId,kind),true);
    assert.equal(isolationBlocks(state,other,reserve,side,field.battleId,kind),true);
    assert.equal(isolationBlocks(state,other,enemy,side,field.battleId,kind),false);
    assert.equal(isolationBlocks(state,other,reserve,side,off.battleId,kind),false);
    assert.equal(isolationBlocks(state,side,field,other,reserve.battleId,kind),true);
  }
  wei.currentHp=0;assert.equal(isolationBlocks(state,other,enemy,side,off.battleId,'true'),false);
 }
}
console.log('孤立A型：來源魂印配置、雙方位置、持有者在場/場下存活和陣亡解除、四類效果通過');
