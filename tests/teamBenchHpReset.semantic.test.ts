import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h=await createHarness();
try{
 const {QILING_SOUL_KIT}=await h.server.ssrLoadModule('/src/data/qilingKits.ts');
 const {kitEntryIssue}=await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
 const kit=QILING_SOUL_KIT.filter((e:any)=>String(e.params?.clause?.raw).includes('重置該精靈當前體力'));
 assert.equal(kit.length,2);
 for(const e of kit)assert.equal(kitEntryIssue(e),null);
 const soulMark={name:'神諭體力重置',description:'測試',effectMode:'kit',effectType:'none',kit};
 for(const side of ['p1','p2'] as const)for(const bench of [false,true]){
   const owner=h.unit(bench?'5060':'neutral',400,[h.wait()],{maxHp:1001,extra:{soulMark}});
   const active=bench?h.unit('active',400,[h.wait()],{maxHp:1001}):owner;
   const low=h.unit('low',400,[h.wait()],{maxHp:1001});
   const half=h.unit('half',500,[h.wait()],{maxHp:1000});
   const healthy=h.unit('healthy',501,[h.wait()],{maxHp:1000});
   const dead=h.unit('dead',0,[h.wait()],{maxHp:1000});
   const [r]=await h.play(side,{self:active,selfBench:[...(bench?[owner]:[]),low,half,healthy,dead],
     opp:h.unit('foe',400,[h.wait()],{maxHp:1000}),oppBench:[h.unit('enemyLow',400,[h.wait()],{maxHp:1000})],turns:()=>[0,0]});
   const teams=r.state[side+'Team'];const by=(id:string)=>teams.find((e:any)=>e.id===id)?.currentHp;
   assert.equal(r.self.currentHp,400,side+'不可重置在場者');
   assert.equal(by('low'),601,side+'向上取整');
   assert.equal(by('half'),600);
   assert.equal(by('healthy'),501);
   assert.equal(by('dead'),0);
   if(bench)assert.equal(by('5060'),601);
   assert.equal(r.state[(side==='p1'?'p2':'p1')+'Team'].find((e:any)=>e.id==='enemyLow').currentHp,400);
   assert.ok(!r.logs.some((l:string)=>l.includes('【神諭】：')&&l.includes('體力重置')));
 }
 console.log('神諭場下重置：雙側、魂印持有者在場/場下、半血界線、向上取整、死亡排除、舊路徑停用通過');
}finally{await h.close();}
