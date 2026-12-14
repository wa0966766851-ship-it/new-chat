/**
 * 2026-12-14：共鬥時首領在本路被打倒，仍要跑完該回合的回合結束（含重生前的計時扣減）。
 * 回歸：P1 直接打倒首領時，引擎原本會直接以 game_over 中斷，首領的 ROUND_END 少結算一次，
 * 帶復活（不滅星心）的首領重生後計時效果會多撐一回合。
 */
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
    skills:[{name:'測試攻擊',category:'物理',type:'普通',power:80,pp:1,maxPp:1,isSureHit:true,description:''}]} as any));
  const a=team('a'),b=team('b');
  const leader={...team('boss')[0],name:'重構首領'};
  const seen:unknown[]=[];
  registry[leader.name]=(_:unknown,t:unknown)=>{seen.push(t);};

  const raid=await openRaid(startRaid([a,b],'hunt',{revive:3},leader));
  seen.length=0;
  // P1 這一刀就把首領打到 0：舊行為會在這裡 game_over，跳過回合結束。
  const rebuilt=await resolveNative({...raid,hp:1},[{kind:'skill',slot:0},{kind:'skill',slot:0}],[]);

  assert.equal(rebuilt.revived,true,'P3 應進入不滅星心重構');
  assert.ok(rebuilt.hp>0,'重構後 P3 應恢復體力');
  assert.ok(rebuilt.log.some((l:string)=>l.includes('不滅星心 · 重構')),'重構應寫入 log');
  assert.equal(seen.filter(t=>t===EffectTiming.ROUND_END).length,1,'首領倒下後回合結束仍要恰好結算一次');
  console.log('共鬥首領倒下仍跑完回合結束 通過');
}finally{await server.close();}
process.exit(0);
