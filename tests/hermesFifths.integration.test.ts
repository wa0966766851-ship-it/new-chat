import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {HERMES_SEED}=await h.server.ssrLoadModule('/src/data/hermes.ts');
 const fifth=(name:string)=>({...HERMES_SEED.skillPool.find((s:any)=>s.name===name)});
 for(const side of ['p1','p2'] as const){
  const other=side==='p1'?'p2':'p1',first=fifth('神殞.無終奇談'),second=fifth('神殞.碎夢無疆');
  const killer=h.kitSkill('致死固定',[{op:'dmg',p:{flat:5000,type:'固定'}}]);
  const [reborn]=await h.play(side,{self:h.unit('carrier',1000,[h.wait(),first]),selfBench:[h.unit('own-bench',1000,[h.wait()])],opp:h.unit('killer',10000,[killer,{...h.wait(),name:'對方第五',isFifthSkill:true,pp:5,maxPp:5}]),oppBench:[h.unit('enemy-bench',1000,[h.wait()])],turns:()=>['pass',0]});
  const former=reborn.state[`${side}Team`].find((e:any)=>e.id==='carrier');
  assert.equal(former.currentHp,former.maxHp,'rebirth restores actual target');assert.equal(former.skills[1].pp,5);assert.equal(former.fatalHold,undefined,'rebirth opens no fatal hold');
  assert.equal(reborn.self.id,'own-bench','ejection runs after damage settlement');assert.equal(reborn.opp.id,'enemy-bench');assert.equal(reborn.self.currentHp,1000,'bench must not take old target damage');
  const enemyFormer=reborn.state[`${other}Team`].find((e:any)=>e.id==='killer');assert.equal(enemyFormer.skills[1].pp,0);
  const pp=h.kitSkill('回滿PP',[{op:'pp_restore',p:{mode:'recover'}}]);pp.pp=0;
  const [locked]=await h.play(side,{self:h.unit('carrier',1000,[pp,second]),opp:h.unit('target',10000,[{...pp,pp:5},{...h.wait(),name:'對方第五',isFifthSkill:true,pp:5,maxPp:5}]),turns:()=>[0,0]});
  assert.equal(locked.self.skills[1].pp,0,'own fifth cannot recover');assert.equal(locked.self.skills[0].pp,99,'other own slots can recover');assert.equal(locked.opp.skills[1].pp,5,'opponent fifth can recover');
  assert.equal(locked.opp.fatalResistSeal,'armed','normal threshold arms existing 幻滅');
  const [execute]=await h.play(side,{self:h.unit('carrier',1000,[h.wait(),second]),opp:h.unit('target',200,[h.wait()],{maxHp:1000}),turns:()=>['pass','pass']});assert.ok(execute.opp.currentHp<=0,'below 30% uses instant-kill pipeline');
  const order:string[]=[];
  const [priority]=await h.play(side,{self:h.unit('carrier',1000,[{...first,priority:-3}],{speed:250,extra:{effects:[{id:'噩夢',name:'噩夢',duration:3}]}}),opp:h.unit('target',10000,[{...h.wait(),priority:5}],{speed:100,extra:{effects:[{id:'噩夢',name:'噩夢',duration:3}]}}),onNode:(id,d)=>{if(id==='3.1')order.push(String(d?.side));},turns:()=>[0,0]});
  assert.equal(order[0],side,'ignore opponent positive and own negative priority before order');assert.ok(h.statuses(priority.self).includes('驚醒'));assert.ok(!h.statuses(priority.self).includes('噩夢'));assert.ok(!h.statuses(priority.opp).includes('噩夢'));
 }
 console.log('Hermes fifths engine: carried effects on ordinary holders, PP recovery scope/zero selection, existing mark, instant kill, final priority, rebirth and safe dual ejection passed on both sides.');
}finally{await h.close();}
