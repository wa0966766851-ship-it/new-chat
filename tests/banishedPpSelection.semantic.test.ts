import assert from 'node:assert/strict';
import { QILING_SKILL_KITS } from '../src/data/qilingKits';
import { runStmts } from '../src/blocks/runtime';
import { getMaxPp } from '../src/utils/battleHelpers';
import { switchTargetRestriction } from '../src/battle/actionRestrictions';
const entry=QILING_SKILL_KITS['神遊·眾生歸渺'].find(e=>String(e.params?.clause?.raw).includes('上限-1'));
assert.ok(entry);
const make=(id:string,hp=1000,isExtra=false)=>({id,battleId:id,maxHp:1000,currentHp:hp,isExtra,effects:[],battleStatuses:{},
 skills:[{name:'a',pp:3,maxPp:10},{name:'b',pp:0,maxPp:5},{name:'c',pp:5,maxPp:5}]});
for(const actor of ['p1','p2'] as const)for(const ids of [['A','B','dead','extra'],['dead','extra'],[]]){
 const targetSide=actor==='p1'?'p2':'p1';
 const self=make('self'),active=make('active'),a=make('A'),b=make('B'),dead=make('dead',0),extra=make('extra',1000,true);
 const team=[active,a,b,dead,extra];
 const ctx:any={actor,targetSide,self,target:active,activeP1:actor==='p1'?self:active,activeP2:actor==='p2'?self:active,
  getFullTeam:(s:string)=>s===actor?[self]:team,
  getPlayerState:()=>undefined,getOpponentState:(key:string)=>key==='banishedElves'?{ids}:undefined,
  rng:()=>.75,getMarks:()=>[],updateAnyElf:(s:string,id:string,patch:any)=>{assert.equal(s,targetSide);Object.assign(team.find(e=>e.id===id)!,patch);}};
 runStmts(ctx,entry.params.clause.body,{last:null,lastAmount:0,sourceKind:'skill'} as any);
 const chosen=ids.includes('B')?b:active;
 for(const e of team){
   assert.equal(e===chosen?(e as any).globalPpMaxOffset||0:0,e===chosen?-1:0);
   assert.deepEqual(e.skills.map(s=>s.pp),e===chosen?[2,0,4]:[3,0,5],e.id);
   assert.deepEqual(e.skills.map(s=>getMaxPp(s as any,e as any)),e===chosen?[9,4,4]:[10,5,5]);
 }
 const st:any={ [targetSide+'RegistryState']:{banishedElves:{ids}} };
 assert.equal(!!switchTargetRestriction(st,targetSide,b),ids.includes('B'));
 assert.equal(switchTargetRestriction(st,targetSide,b,{forcedReplace:true}),null);
}
console.log('放逐目標PP：雙側、隨機一隻、排除陣亡/額外精靈、無候選時在場、目前與上限各-1、強制換人不受限通過');
