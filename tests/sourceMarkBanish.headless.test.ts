import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {QILING_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/qilingKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const kit=QILING_SOUL_KIT.filter((e:any)=>e.params.clause.body.some((s:any)=>s.acts.some((a:any)=>['roster_banish_mark','source_mark_active','source_mark_round_drain','clear_roster_banish'].includes(a.op))));
 assert.equal(kit.length,4);for(const e of kit)assert.equal(kitEntryIssue(e),null);
 const soul={name:'測試神印',description:'測試神印',effectMode:'kit',effectType:'none',kit};
 for(const side of ['p1','p2'] as const)for(const offField of [false,true]){
   const other=side==='p1'?'p2':'p1';
   const owner=h.unit('5060',4000,[{...h.wait(),pp:4,maxPp:10}],{maxHp:8000,extra:{soulMark:soul}});
   const field=offField?h.unit('ally',10000,[h.wait()]):owner;
   const opp=h.unit('O',10000,[{...h.wait(),pp:10,maxPp:10}]);
   const reserve=['r1','r2','r3','r4'].map(id=>h.unit(id,10000,[h.wait()]));
   let before:any;
   const [r]=await h.play(side,{self:field,selfBench:offField?[owner]:[],opp,oppBench:reserve,turns:(eng)=>{before=eng.getState();return ['pass','pass']}});
   const marks=r.state[other+'Marks'].filter((m:any)=>m.id==='qiling_divine_seal');
   const activeMark=marks.find((m:any)=>m.ownerBattleId===r.opp.battleId);
   if(!activeMark)console.log(JSON.stringify({side,offField,marks,before:before?.[other+'Marks'],logs:r.logs.slice(-20),hp:r.opp.currentHp}));
   assert.equal(activeMark?.count,1,side+'/'+offField+' 場上神印');
   assert.equal(r.opp.currentHp,9000,side+'/'+offField+' 汲取1/8來源最大體力');
   assert.equal(r.opp.skills[0].pp,9);
   if(!offField){assert.equal(r.self.currentHp,5000);assert.equal(r.self.skills[0].pp,5);assert.ok(marks.length>=2&&marks.length<=4);}
   else {assert.equal(r.self.currentHp,10000);assert.equal(marks.length,1);}
   assert.ok(!r.state[other+'RegistryState']?.banishedElves?.ids?.length,'回合末解除');
 }
 console.log('神印與神秘結界：正式雙側、在場／場下來源、汲取基數與槽PP、結界解除通過');
}finally{await h.close();}
