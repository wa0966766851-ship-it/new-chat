/**
 * 星蝕迴廊藏品第二批（2026-12-05）：魔盒之匙、時空沙漏、妖精王冠、永恆沙漏、空之王者的王冠。
 * 強力效果每隻精靈每場一次；王冠為條件增傷。P1／P2 各跑一次。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHarness} from './helpers/migrationHarness';
const h=await createHarness();
try {
  const {createBattleEngine}=await h.server.ssrLoadModule('/src/engine/battleEngine.ts');
  const {RELIC_BY_ID,relicPool}=await h.server.ssrLoadModule('/src/modes/interstellar/v2/relics.ts');
  const {runRelicEffects}=await h.server.ssrLoadModule('/src/effects/relicEffectRegistry.ts');
  const {EffectTiming}=await h.server.ssrLoadModule('/src/effects/types.ts');
  for(const id of ['box_key','time_hourglass','fairy_crown','eternal_hourglass','sky_king_crown']){
    assert.ok(RELIC_BY_ID[id],id);assert.ok(fs.existsSync(`public/eclipse/relic/${id}.webp`),id+' 官方道具圖');
    assert.ok(relicPool(RELIC_BY_ID[id].rarity).some((r:any)=>r.id===id),id+' 進隨機池');
  }
  const play=async(holder:'p1'|'p2',relics:string[],own:any,foe:any,turns=2)=>{
    const p1=holder==='p1'?own:foe,p2=holder==='p2'?own:foe;
    const e=createBattleEngine({initialP1Team:[p1],initialP2Team:[p2],p1StarterId:p1.id,p2StarterId:p2.id,preparedTeams:true,battleMode:'PVP',isFast:()=>true,
      interstellarOptions:{relics:holder==='p1'?relics:[],enemyRelics:holder==='p2'?relics:[]}});
    e.mount();e.start();const hist:any[]=[];
    try{for(let t=0;t<turns;t++){await e.idle();const s=e.getState();e.onSkillSelect('p1',s.p1.skills[0]);e.onSkillSelect('p2',s.p2.skills[0]);await e.idle();hist.push(structuredClone(e.getState()));}}
    finally{e.unmount();}
    return hist;
  };
  for(const holder of ['p1','p2'] as const){
    const own=h.unit('沙漏',1000,[{...h.wait(),pp:1,maxPp:10}]);own.currentHp=400;
    const r=await play(holder,['time_hourglass'],own,h.unit('敵',10000,[h.wait()]));
    assert.equal(r[0][holder].currentHp,700,`${holder} 時空沙漏恢復30%`);
    assert.equal(r[0][holder].skills[0].pp,10,`${holder} 時空沙漏恢復PP`);
    assert.equal(r[1].logs.filter((l:any)=>String(l.text??l.message??'').includes('時空沙漏')).length,1,`${holder} 每場一次`);
  }
  // 單元：王冠、永恆沙漏、魔盒之匙（每隻精靈一次記在持有者個體銀行）
  const state:Record<string,any>={};
  const ctx:any={actor:'p1',targetSide:'p2',self:{battleId:'a',currentHp:1000,maxHp:1000},target:{fatalResistSeal:'armed'},addLog:()=>{},
    getPlayerState:(k:string)=>state[k],setPlayerState:(k:string,v:any)=>{state[k]=v;}};
  const out=()=>({isIncoming:false,damageCategory:'skill_attack',increasePercent:0,decreasePercent:0});
  let c:any=out();runRelicEffects(['sky_king_crown'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.ok(Math.abs(c.increasePercent-.4)<1e-9,'王者王冠：對幻滅 +40%');
  c=out();runRelicEffects(['sky_king_crown'],{...ctx,target:{}},EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.equal(c.increasePercent,0);
  c=out();runRelicEffects(['fairy_crown:1'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.ok(Math.abs(c.increasePercent-.35)<1e-9,'妖精王冠：夢魘／首領');
  c=out();runRelicEffects(['fairy_crown:0'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.equal(c.increasePercent,0,'一般戰不生效');
  const inc=(base:number)=>({isIncoming:true,damageCategory:'skill_attack',base,multiplier:1,increasePercent:0,decreasePercent:0});
  c=inc(400);runRelicEffects(['eternal_hourglass'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.equal(c.decreasePercent,0);
  c=inc(600);runRelicEffects(['eternal_hourglass'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.equal(c.decreasePercent,.5,'永恆沙漏減半');
  c=inc(900);runRelicEffects(['eternal_hourglass'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:c});assert.equal(c.decreasePercent,0,'每場一次');
  runRelicEffects(['box_key'],ctx,EffectTiming.BATTLE_PHASE_END,{killedOpponent:true});
  const hits=[out(),out(),out()];for(const x of hits)runRelicEffects(['box_key'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:x});
  assert.deepEqual(hits.map(x=>x.increasePercent),[.5,.5,0],'魔盒之匙：擊敗後下2次 +50%');
  runRelicEffects(['box_key'],ctx,EffectTiming.BATTLE_PHASE_END,{killedOpponent:true});
  const again=out();runRelicEffects(['box_key'],ctx,EffectTiming.BEFORE_DAMAGE,{damageComp:again});assert.equal(again.increasePercent,0,'每場一次');
  console.log('藏品第二批：每場一次限次、條件增傷與 P1/P2 實戰通過');
} finally {await h.close();}
process.exit(0);
