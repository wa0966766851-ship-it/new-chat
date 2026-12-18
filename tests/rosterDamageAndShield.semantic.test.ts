import assert from 'node:assert/strict';
import { QILING_SOUL_KIT } from '../src/data/qilingKits';
import { WEIERSHI_SOUL_KIT } from '../src/data/weiershiKits';
import { runStmts } from '../src/blocks/runtime';
const mk=(id:string,hp:number,maxHp=1000)=>({id,battleId:id,currentHp:hp,maxHp,shield:0,barrier:0,skills:[]});
for(const actor of ['p1','p2'] as const){
 const self=mk('self',499),opp=mk('opp',1000),first=mk('first',900),last=mk('last',1000);
 const state:Record<string,any>={};let count=0;
 const ctx:any={actor,targetSide:actor==='p1'?'p2':'p1',self,target:opp,
    activeP1:actor==='p1'?self:opp,activeP2:actor==='p2'?self:opp,
    getFullTeam:(s:string)=>s===actor?[first,self,last]:[opp],getPlayerState:(k:string)=>state[k],
    setPlayerState:(k:string,v:any)=>state[k]=v,getMarks:(s:string)=>s===actor?[]:[{id:'qiling_divine_seal',scope:'elf',ownerBattleId:'opp',count}],
    applyShield:(_s:string,n:number)=>self.shield+=n,updateElf:(_s:string,p:any)=>Object.assign(self,p)};
 const run=(entries:any[],data:any={})=>{for(const e of entries)runStmts(ctx,e.params.clause.body,{last:null,lastAmount:0,sourceKind:'soul',event:{data}} as any)};
 const shield=QILING_SOUL_KIT.filter(e=>e.params.clause.raw.includes('任意結點'));
 const barrier=QILING_SOUL_KIT.filter(e=>e.params.clause.raw.includes('附加自身一個等同於自身最大體力值60%的護罩'));
 assert.equal(shield.length,1);assert.equal(barrier.length,1);
 self.barrier=10;run(shield);assert.equal(self.shield,600);run(shield);assert.equal(self.shield,600);
 self.shield=0;self.currentHp=500;run(shield);assert.equal(self.shield,0);
 run(barrier,{receipt:{settledAmount:999}});assert.equal(self.barrier,10);
 count=2;run(barrier,{receipt:{settledAmount:500}});assert.equal(self.barrier,10);
 run(barrier,{receipt:{settledAmount:501}});assert.equal(self.barrier,610);
 self.currentHp=1000;const dmg=WEIERSHI_SOUL_KIT.filter(e=>e.params.clause.trig==='outgoing_attack'&&e.params.clause.raw.includes('每損失1點'));
 assert.equal(dmg.length,2);
 const attack=()=>({base:100,multiplier:1,increasePercent:0,decreasePercent:0,isIncoming:false,damageCategory:'skill_attack'});
 let comp=attack();run(dmg,{damageComp:comp});assert.equal(comp.increasePercent,1);
 first.currentHp=0;comp=attack();run(dmg,{damageComp:comp});assert.equal(comp.increasePercent,130);
 first.currentHp=900;comp=attack();run(dmg,{damageComp:comp});assert.equal(comp.increasePercent,13);
 const immunity=WEIERSHI_SOUL_KIT.filter(e=>e.params.clause.trig==='incoming'&&e.params.clause.raw.includes('本場戰鬥自身免疫受到的'));
 assert.equal(immunity.length,2);
 const incoming=(kind:string)=>({base:100,multiplier:1,increasePercent:0,decreasePercent:0,isIncoming:true,damageCategory:kind});
 let inc=incoming('percent');run(immunity,{damageComp:inc});assert.equal(inc.decreasePercent,1);
 inc=incoming('fixed');run(immunity,{damageComp:inc});assert.equal(inc.decreasePercent,0);
 last.currentHp=0;inc=incoming('fixed');run(immunity,{damageComp:inc});assert.equal(inc.decreasePercent,1);
 last.currentHp=1000;inc=incoming('fixed');run(immunity,{damageComp:inc});assert.equal(inc.decreasePercent,1);
 inc=incoming('true');run(immunity,{damageComp:inc});assert.equal(inc.decreasePercent,0);
}
console.log('神啟盾罩門檻與萬象全隊損血、首末位永久免疫：雙側通過');
