import assert from 'node:assert/strict';
import { WEIERSHI_SOUL_KIT } from '../src/data/weiershiKits';
import { runStmts, evalCond } from '../src/blocks/runtime';
const entries=WEIERSHI_SOUL_KIT.filter(e=>String(e.params?.clause?.raw).includes('受到的技能傷害不超過'));
assert.equal(entries.length,2);
const mk=(id:string,currentHp:number)=>({id,battleId:id,currentHp,maxHp:100,skills:[],effects:[],battleStatuses:{}});
for(const actor of ['p1','p2'] as const)for(const [hps,cap,ratio] of [[[100,100],260,.5],[[100,0],250,.25],[[0,0],250,.25],[[],undefined,1]] as const){
 const self=mk('self',100),target=mk('opp',100);
 const team=hps.length?[mk('left',hps[0]),self,mk('right',hps[1])]:[self];
 for(const ignore of [false,true]){
   const ctx:any={actor,targetSide:actor==='p1'?'p2':'p1',self,target,
      activeP1:actor==='p1'?self:target,activeP2:actor==='p2'?self:target,getFullTeam:(s:string)=>s===actor?team:[target],
      getOpponentState:(k:string)=>k==='blkIgnoreLimit'&&ignore};
   const comp:any={isIncoming:true,damageCategory:'skill_attack',multiplier:1,base:1000,decreasePercent:0};
   for(const e of entries)runStmts(ctx,e.params.clause.body,{last:null,lastAmount:0,sourceKind:'soul',event:{data:{damageComp:comp}}} as any);
   assert.equal(comp.limit,ignore?undefined:cap,actor+'/'+hps.join(',')+'/'+ignore);
   assert.equal(comp.multiplier,ignore?ratio:1);
   assert.equal(evalCond(ctx,{c:'roster_relation',p:{relation:'adjacent',state:'alive',side:'self',match:'all'}} as any,{} as any),hps.length>0&&hps.every(hp=>hp>0));
 }
}
console.log('萬象相鄰分支：雙側、存活/混合/全死亡/無鄰位、260/250上限、被無視時減半1/2次互斥通過');
