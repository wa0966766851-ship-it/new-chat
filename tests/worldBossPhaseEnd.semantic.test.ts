/** 2026-12-14：共鬥兩隊依序與首領交手，首領的「戰鬥階段結束時」與回合結束每回合只結算一次。 */
import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
try{
  const {openRaid,resolveNative}=await server.ssrLoadModule('/src/battle/raidEngine.ts') as any;
  const {startRaid}=await server.ssrLoadModule('/src/battle/worldBoss.ts') as any;
  const {getSoulMarkRegistry}=await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  const {EffectTiming}=await server.ssrLoadModule('/src/effects/types.ts');
  const registry=getSoulMarkRegistry();
  const stats={hp:950,atk:310,def:300,spatk:300,spdef:300,speed:400};
  const team=(id:string)=>Array.from({length:6},(_,i)=>({id:id+i,name:id+i,type:'普通',baseStats:stats,calculatedStats:stats,
    skills:[{name:'測試攻擊',category:'物理',type:'普通',power:80,pp:30,maxPp:30,isSureHit:true,description:''}]} as any));
  const leader={...team('boss')[0],name:'階段探針首領'};
  const seen:Record<string,number>={};
  registry[leader.name]=(_:unknown,t:any)=>{seen[t]=(seen[t]||0)+1;};
  const r0=await openRaid(startRaid([team('a'),team('b')],'hunt',{},leader));
  for(const k in seen)delete seen[k];
  await resolveNative({...r0,intent:{slot:0,target:0}},[{kind:'skill',slot:0},{kind:'skill',slot:0}],[]);
  assert.equal(seen[EffectTiming.BATTLE_PHASE_END],1,'首領戰鬥階段結束只觸發一次');
  assert.equal(seen[EffectTiming.ROUND_END],1,'首領回合結束只觸發一次');
  console.log('共鬥首領階段節點只結算一次通過');
}finally{await server.close();}
process.exit(0);
