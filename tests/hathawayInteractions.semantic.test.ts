import assert from 'node:assert/strict';
import {handleHathawaySoulMark,HATHAWAY_SKILLS,HATHAWAY_DAMAGE_TRANSFORMS,HATHAWAY_GLOBAL_LIFECYCLES} from '../src/effects/hathawayRegistry';
import {EffectTiming as E} from '../src/effects/types';
import {HATHAWAY_SEED} from '../src/data/hathaway';
import {createDamageComp} from '../src/battle/damagePipeline';
const hooks=HATHAWAY_GLOBAL_LIFECYCLES.held;
let checks=0;
function fixture(){
 const self:any={...structuredClone(HATHAWAY_SEED),battleId:'self',currentHp:300,maxHp:300,statStages:{}},target:any={id:'target',battleId:'target',name:'target',currentHp:100,maxHp:1000,skills:[],statStages:{}};
 const bank:any={},enemyBank:any={},marks:any={p1:[],p2:[]},calls:any[]=[],timers:any[]=[];
 const c:any={actor:'p1',targetSide:'p2',roundNumber:1,self,target,activeP1:self,activeP2:target,p1Timers:timers,p2Timers:[],rng:()=>0,
  getPlayerState:(k:string)=>bank[k],setPlayerState:(k:string,v:any)=>bank[k]=v,getOpponentState:(k:string)=>enemyBank[k],setOpponentState:(k:string,v:any)=>enemyBank[k]=v,
  getFullTeam:(s:string)=>s==='p1'?[self]:[target],getMarks:(s:string)=>marks[s],getAllMarks:(s:string)=>marks[s],
  setMark:(m:any,s='p1')=>{marks[s]=[...marks[s].filter((x:any)=>x.id!==m.id),m];},clearMark:(id:string,s='p1')=>marks[s]=marks[s].filter((x:any)=>x.id!==id),
  updateElf:(s:string,p:any)=>Object.assign(s==='p1'?self:target,p),updateAnyElf:(s:string,_id:string,p:any)=>Object.assign(s==='p1'?self:target,p),
  applyStatChange:(s:string,p:any)=>{calls.push(['stat',s,p]);return {success:true,applied:p};},
  applyPinkDamage:(s:string,n:number,label:any,_a:any,_b:any,type:string,opts:any)=>{calls.push(['damage',s,n,type,label]);opts?.onSettled?.({targetBattleId:s==='p1'?'self':'target',settledAmount:n,hpLost:n,hpAfter:100});return n;},
  applyTrueDamage:(s:string,n:number)=>{calls.push(['true',s,n]);return n;},applyHeal:()=>{},applyHealToElf:()=>{},
  applyDamageToElf:(...args:any[])=>calls.push(['targeted',...args]),
  applyStatusWithImmunityCheck:(...args:any[])=>{calls.push(['status',...args]);return {success:true,immune:false};},
  addTimerTo:(s:string,t:any)=>{(s==='p1'?timers:c.p2Timers).push(t);},consumeTimer:()=>{},addLog:()=>{},emitElfEvent:()=>{},hasTurnEffectOn:()=>true,clearTurnEffectsOf:()=>false,queueExtraAction:(...args:any[])=>calls.push(['extra',...args]),
 };c.contextForElf=()=>c;
 return {c,self,target,bank,enemyBank,marks,calls,timers};
}
{
 const {c,calls}=fixture();
 for(let n=0;n<5;n++)HATHAWAY_SKILLS['王.夢蝕神律'](c);
 assert.deepEqual(calls.filter(x=>x[0]==='damage').map(x=>x[2]),[250,350,450,550,600]);checks++;
}
for(const active of [false,true]){
 const {c,self,calls}=fixture();
 self.skills[0].battleAttachment={id:'hathaway_gear_0',active};c.skill={...self.skills[0],battleSlot:0};
 handleHathawaySoulMark(c,E.AFTER_ACTION,{hit:true,skill:c.skill});
 assert.equal(calls.find(x=>x[0]==='status')?.[3],active?1:2);checks++;
}
{
 const {c,self,calls}=fixture();self.skills[2].battleAttachment={id:'hathaway_gear_2',active:true};c.skill={...self.skills[2],battleSlot:2};
 handleHathawaySoulMark(c,E.AFTER_ACTION,{hit:true,skill:c.skill});assert.equal(calls.find(x=>x[0]==='extra')?.[2].amount,100);checks++;
}
{
 const {c,self,enemyBank}=fixture();self.skills[1].battleAttachment={id:'hathaway_gear_1',active:true};c.skill={...self.skills[1],battleSlot:1};
 handleHathawaySoulMark(c,E.AFTER_ACTION,{hit:true,skill:c.skill});assert.equal(enemyBank.percentEchoUntilBattleEnd.ratio,.01);
 for(let i=0;i<20;i++)handleHathawaySoulMark(c,E.ROUND_END,{});
 assert.equal(enemyBank.percentEchoUntilBattleEnd.ratio,.01);checks++;
}
function putBlood(f:ReturnType<typeof fixture>){f.self.maxHp=350;f.marks.p1=[{id:'hathaway_returning_blood',ownerBattleId:'self',count:1650,effects:{sourceSide:'p2',sourceId:'target'}}];}
{
 const f=fixture();putBlood(f);const request:any={status:'燒傷',duration:1,targetSide:'p2'};hooks(f.c,E.BEFORE_STATUS_INFLICT,request);
 assert.deepEqual([request.status,request.duration,request.targetSide,request.targetBattleId],['沉睡',3,'p1','self']);assert.deepEqual(f.calls[0],['true','p1',50]);checks++;
}
{
 const f=fixture();putBlood(f);const comp:any=createDamageComp({base:35,damageCategory:'percent',isIncoming:true,sourceSide:'p2',multiplier:1,increasePercent:0,decreasePercent:0});
 hooks(f.c,E.BEFORE_DAMAGE,{damageComp:comp});assert.equal(comp.base,200,'(350+1650)×10%');
 comp.afterDamage({hpLost:100,settledAmount:100});assert.equal(f.self.maxHp,350,'傷害當下不提前恢復上限');
 hooks(f.c,E.ROUND_END,{});assert.equal(f.self.maxHp,350,'回合末不是戰鬥階段結束');
 hooks(f.c,E.BATTLE_PHASE_END,{});assert.equal(f.self.maxHp,2000);assert.equal(f.marks.p1.length,0);checks++;
}
{
 const f=fixture();putBlood(f);
 const comp:any=createDamageComp({base:16,percentBase:50,percentRatio:1/3,damageCategory:'percent',isIncoming:true,multiplier:1,increasePercent:0,decreasePercent:0});
 hooks(f.c,E.BEFORE_DAMAGE,comp);assert.equal(comp.base,(50+1650)/3,'保留原百分比基數與比例，不以受方上限或已取整傷害反推');checks++;
}
{
 const f=fixture();putBlood(f);f.self.currentHp=200;f.target.currentHp=1000;
 hooks(f.c,E.OPPONENT_AFTER_ACTION,{skill:{category:'特殊'}});
 assert.ok(f.calls.some(x=>x[0]==='true'&&x[2]===1900));assert.equal(f.bank.noHealTurns,1);checks++;
}
{
 const f=fixture();f.bank.percentEchoUntilBattleEnd={ratio:.01,sourceSide:'p2',sourceId:'target'};
 const comp:any=createDamageComp({base:1000,damageCategory:'percent',isIncoming:true,multiplier:1,increasePercent:0,decreasePercent:0});hooks(f.c,E.BEFORE_DAMAGE,comp);comp.afterDamage({settledAmount:1000,hpLost:1000});
 const extra=f.calls.find(x=>x[0]==='targeted');assert.equal(extra?.[3],10);assert.equal(extra?.[4],'percent');assert.equal(extra?.[5].reaction,true);
 const echo:any=createDamageComp({base:10,damageCategory:'percent',reaction:true,isIncoming:true,multiplier:1,increasePercent:0,decreasePercent:0});hooks(f.c,E.BEFORE_DAMAGE,echo);assert.equal(echo.afterDamage,undefined,'額外1%不反覆觸發自身');checks++;
}
{
 const f=fixture();f.marks.p2=[{id:'hathaway_returning_blood',count:700}];const s=f.self.skills[0];assert.equal(HATHAWAY_DAMAGE_TRANSFORMS['歸魂天裁'](f.c,s).power,360);f.self.currentHp=f.target.currentHp;assert.equal(HATHAWAY_DAMAGE_TRANSFORMS['歸魂天裁'](f.c,s).power,90);checks++;
}
console.log(`✓ 海瑟薇進階互動 ${checks} 項：階段效果、成長吸取、血光計算／時點、仙衣非遞迴`);
