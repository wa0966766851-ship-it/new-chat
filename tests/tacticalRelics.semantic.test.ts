import assert from 'node:assert/strict';
import { runRelicEffects } from '../src/effects/relicEffectRegistry';
import { EffectTiming } from '../src/effects/types';
import { ownStageView } from '../src/battle/stageViewRules';

for (const actor of ['p1', 'p2'] as const) {
  const state = new Map<string, any>(), marks: any[] = [], stats: string[] = [], reflected: any[] = [];
  const self: any = { id: 'self', battleId: 'self', name: '持有者', currentHp: 100, maxHp: 100,
    skills: [{ name: 'A', pp: 2, maxPp: 5 }, { name: 'B', pp: 0, maxPp: 5 }], statStages: { atk: -2 } };
  const target: any = { id: 'target', battleId: 'target', name: '對手', currentHp: 100, maxHp: 100 };
  let clear = true, clears = 0;
  const ctx: any = { actor, targetSide: actor === 'p1' ? 'p2' : 'p1', self, target, p1Timers: [], p2Timers: [], addLog: () => {},
    getPlayerState: (key: string) => state.get(key), setPlayerState: (key: string, value: any) => state.set(key, value),
    clearTurnEffectsOf: (side: string, _elf: unknown, kind: string) => { assert.equal(side, actor); assert.equal(kind, 'negative'); clears++; return clear; },
    getFullTeam: (side: string) => side === actor ? [self] : [target],
    updateAnyElf: (side: string, _id: string, patch: any) => Object.assign(side === actor ? self : target, patch),
    setMark: (mark: any) => marks.push(mark), applyStatChange: (side: string) => stats.push(side),
    applyStatusWithImmunityCheck: (...args: any[]) => { reflected.push(args); return { success: false }; },
  };
  const incoming = (category = 'skill_attack') => ({ isIncoming: true, damageCategory: category, decreasePercent: 0 });
  const fixed = incoming('fixed');
  runRelicEffects(['breach_compass'], ctx, EffectTiming.BEFORE_DAMAGE, { damageComp: fixed });
  assert.equal(clears, 0);
  const hit = incoming(); runRelicEffects(['breach_compass'], ctx, EffectTiming.BEFORE_DAMAGE, { damageComp: hit });
  assert.equal(hit.decreasePercent, .5);
  const next = incoming(); runRelicEffects(['breach_compass'], ctx, EffectTiming.BEFORE_DAMAGE, { damageComp: next });
  assert.equal(next.decreasePercent, 0); assert.equal(clears, 1);
  state.clear(); clear = false;
  const noClear = incoming(); runRelicEffects(['breach_compass'], ctx, EffectTiming.BEFORE_DAMAGE, { damageComp: noClear });
  assert.equal(noClear.decreasePercent, 0);
  const status = { status: '害怕', duration: 3, prevented: false };
  runRelicEffects(['dawn_mantle', 'dawn_mantle'], ctx, EffectTiming.BEFORE_STATUS_APPLY, status);
  assert.equal(status.prevented, true);
  assert.deepEqual(reflected, [[ctx.targetSide, '害怕', 3]], '只反彈一次，對手免疫不反覆嘗試');
  assert.deepEqual(self.skills.map((s: any) => s.pp), [1, 0]);
  const later = { status: '害怕', duration: 3, prevented: false };
  runRelicEffects(['dawn_mantle'], ctx, EffectTiming.BEFORE_STATUS_APPLY, later);
  assert.equal(later.prevented, false);
  state.delete('relicOnce:dawn_mantle');
  const events:any[]=[];
  ctx.emitElfEvent=(...args:any[])=>events.push(args);
  ctx.applyStatusWithImmunityCheck=()=>({success:true});
  runRelicEffects(['dawn_mantle'],ctx,EffectTiming.BEFORE_STATUS_APPLY,{status:'害怕',duration:3});
  assert.equal(events.filter(e=>e[2]===EffectTiming.STATUS_REFLECTED).length,1,'成功反彈應派發既有反彈事件');
  runRelicEffects(['pandora_box', 'pandora_box'], ctx, EffectTiming.ROUND_START);
  assert.deepEqual(stats, [actor, ctx.targetSide]);
  assert.equal(ownStageView(self, -2), 4);
  assert.equal(ownStageView(self, -6), 6);
  assert.equal(self.statStages.atk, -2, '計算視圖不能把實際下降改成提升');
  assert.equal(self.stageViewRules.immuneDownChecks, undefined);
  assert.equal(self.skillRules, undefined);
  assert.equal(self.fatalResistSeal, undefined);
  assert.equal(marks.length, 1);
}
console.log('戰術藏品 P1/P2：一次限制、負面清除成功門檻、反彈與PP代價、逆災視圖且無幻滅通過');
