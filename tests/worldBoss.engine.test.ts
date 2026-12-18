import assert from 'node:assert/strict';
import {createServer} from 'vite';
import type {Raid,Order} from '../src/battle/worldBoss';
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
try{
  const {openRaid,resolveNative,spectate}=await server.ssrLoadModule('/src/battle/raidEngine.ts') as typeof import('../src/battle/raidEngine');
  const {startRaid,active,valid,forecast}=await server.ssrLoadModule('/src/battle/worldBoss.ts') as typeof import('../src/battle/worldBoss');
  const {DEFAULT_ELVES,loadImportedElves}=await server.ssrLoadModule('/src/data/defaultElves.ts') as typeof import('../src/data/defaultElves');
  const {getSoulMarkRegistry}=await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  const {EffectTiming}=await server.ssrLoadModule('/src/effects/types.ts');
  const events:string[]=[];
  const registry=getSoulMarkRegistry();
  const stats={hp:950,atk:310,def:300,spatk:300,spdef:300,speed:400};
  const team=(id:string)=>Array.from({length:6},(_,index)=>({
    id:id+index,name:id+index,type:'普通',baseStats:stats,calculatedStats:stats,
    skills:[{name:'測試攻擊',category:'物理',type:'普通',power:80,pp:1,maxPp:1,isSureHit:true,description:''}]
  } as any));
  const a=team('a'),b=team('b');
  for(const e of [...a,...b])registry[e.name]=(_:unknown,t:unknown)=>{if(t===EffectTiming.BATTLE_START||t===EffectTiming.SKILL_SELECTED)events.push(e.name)};
  const skill={kind:'skill',slot:0} as const,pass={kind:'pass'} as const;
  const initial=await openRaid(startRaid([a,b],'hunt',{}));
  assert.equal(events.length,12);
  const r=await resolveNative({...initial,intent:{slot:0,target:0}},[skill,skill],[]);
  assert.deepEqual(events.slice(12),['a0','b0']);
  for(const i of [0,1] as const){
    assert.ok(r.sides[i].total>0);
    assert.equal(active(r,i).elf.skills[0].pp,0);
    assert.equal(valid(r,i,skill),false);
    assert.equal(active(initial,i).elf.skills[0].pp,1);
    assert.equal(r.sides[i].state!.p2.battleId,'raid-p3');
    const alone=spectate(r,i);
    assert.deepEqual(forecast(alone).targets,[1-i]);
    const next=await resolveNative(alone,i?[pass,null]:[null,pass],[]);
    assert.equal(next.round,3);
    assert.equal(next.sides[i].retired,true);
  }
  assert.equal(r.hp,r.max-r.sides[0].total-r.sides[1].total);
  assert.equal(active(r,1).hp,active(initial,1).hp);
  const leader={...team('boss')[0],name:'自選首領'};
  const turns:unknown[]=[];
  registry[leader.name]=(_:unknown,t:unknown)=>{
    if([EffectTiming.BATTLE_START,EffectTiming.ROUND_START,EffectTiming.ROUND_END].includes(t))turns.push(t);
  };
  const custom=await openRaid(startRaid([a,b],'hunt',{},leader));
  const customTurn=await resolveNative({...custom,intent:{slot:0,target:1}},[pass,pass],[]);
  for(const s of customTurn.sides)assert.equal(s.state!.p2.skills[0].pp,0);
  assert.equal(active(customTurn,0).hp,active(custom,0).hp);
  assert.ok(active(customTurn,1).hp<active(custom,1).hp);
  assert.equal(leader.skills[0].pp,1);
  assert.deepEqual(turns,[EffectTiming.BATTLE_START,EffectTiming.ROUND_START,EffectTiming.ROUND_END]);
  await resolveNative(customTurn,[pass,pass],[]);
  assert.deepEqual(turns,[EffectTiming.BATTLE_START,EffectTiming.ROUND_START,EffectTiming.ROUND_END,EffectTiming.ROUND_START,EffectTiming.ROUND_END]);
  const potion={kind:'item',id:'pp_35'} as const;
  assert.ok(valid(r,0,potion));
  const recovered=await resolveNative(r,[potion,pass],[]);
  assert.equal(active(recovered,0).elf.skills[0].pp,1);
  assert.equal(active(recovered,1).elf.skills[0].pp,0);
  for(const side of r.sides)assert.equal(side.state!.p2.currentHp,r.hp);
  const lethal=await resolveNative({...initial,hp:1},[skill,skill],[]);
  assert.equal(lethal.hp,0);
  assert.equal(lethal.sides[0].total+lethal.sides[1].total,1);
  assert.equal(active(lethal,1).elf.skills[0].pp,1);
  // P1 擊破 P3 → P2 沒出手 → P3 觸發「不滅星心」重構（revive pact）。
  const rebuildLeader={...team('boss')[0],name:'重構首領'};
  const rebuildTurns:string[]=[];
  registry[rebuildLeader.name]=(_:unknown,t:unknown)=>{if(t===EffectTiming.ROUND_END)rebuildTurns.push(String(t));};
  const reviveRaid=await openRaid(startRaid([a,b],'hunt',{revive:3},rebuildLeader));
  const p2PpBefore=active(reviveRaid,1).elf.skills[0].pp;
  const rebuilt=await resolveNative({...reviveRaid,hp:1},[skill,skill],[]);
  // 先確認確實進入重構分支，否則視為「未重現」，不以架構差異帶過。
  assert.equal(rebuilt.revived,true,'P3 應進入不滅星心重構');
  assert.ok(rebuilt.hp>0,'重構後 P3 應恢復體力');
  assert.ok(rebuilt.log.some(l=>l.includes('不滅星心 · 重構')),'重構應寫入 log');
  // P2 因 P1 已擊破首領而沒出手，PP 不變；P3 ROUND_END 恰好一次。
  assert.equal(active(rebuilt,1).elf.skills[0].pp,p2PpBefore,'P2 沒出手，PP 不變');
  assert.equal(rebuildTurns.filter(t=>t===EffectTiming.ROUND_END).length,1,'P3 ROUND_END 恰好觸發一次');
  const fallen=await resolveNative({...initial,pacts:{pierce:3,wrath:3,doom:3,poison:3,fragile:3},round:7,intent:{slot:0,target:0}},[pass,pass],[]);
  assert.equal(fallen.sides[0].forced,true);
  const replaced=await resolveNative(fallen,[{kind:'switch',slot:2},null],[]);
  assert.equal(replaced.sides[0].active,2);
  assert.equal(replaced.round,fallen.round);
  const switched=await resolveNative(r,[{kind:'switch',slot:1},pass],[]);
  assert.equal(switched.sides[0].active,1);
  assert.equal(switched.sides[0].units[0].elf.skills[0].pp,0);
  assert.equal(active(switched,0).elf.skills[0].pp,1);
  console.log('雙隊開局、選招事件、同一首領、獨立 PP、換人與雙向觀戰通過');
  const faults:string[]=[];
  const report=console.error;
  console.error=(...args)=>{faults.push(args.map(String).join(' '));report(...args);};
  await loadImportedElves();
  const pool=DEFAULT_ELVES;
  let tested=0,skills=0;
  for(let n=0;n<pool.length;n+=2){
    const party=(offset:number)=>Array.from({length:6},(_,j)=>pool[(n+offset+j)%pool.length]);
    const battle:Raid=await openRaid(startRaid([party(0),party(1)],'endless',{}));
    for(let slot=0;slot<5;slot++){
      const act=(i:0|1):Order|null=>{
        const s=battle.sides[i];
        const cmd=s.choices.find(a=>a.kind==='skill'&&a.slot===slot)??s.choices.find(a=>a.kind==='pass')??s.choices[0]??null;
        if(cmd?.kind==='skill')skills++;
        return cmd;
      };
      const end=await resolveNative({...battle,intent:{slot:0,target:0}},[act(0),act(1)],[]);
      assert.ok(Number.isFinite(end.hp)&&end.hp>=0&&end.hp<=end.max,pool[n].name);
      assert.ok(end.round>1||end.result||end.between||battle.sides.some(s=>s.forced),pool[n].name);
    }
    tested+=Math.min(2,pool.length-n);
  }
  console.error=report;
  assert.equal(tested,pool.length);
  assert.deepEqual(faults,[]);
  console.log('全名冊首發冒煙測試',tested,'人次，技能指令',skills);
}finally{await server.close();}

