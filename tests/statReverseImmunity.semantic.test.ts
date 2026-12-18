import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

const h = await createHarness();
let checks = 0;
const ok = (label: string) => { checks++; console.log(`✓ ${label}`); };

try {
  const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const puni = DEFAULT_ELVES.find((e: any) => String(e.id) === '5000');
  assert.ok(puni, '找不到 5000 聖靈譜尼');

  const immuneTrait = (turns = 3) => ({
    name: '能力下降免疫測試特質',
    description: '測試',
    effectMode: 'kit',
    kit: [{
      codeId: 'effect_sequence',
      node: 'on_entered',
      source: 'mechanic',
      role: 'innate',
      order: 0,
      params: {
        clause: {
          raw: '登場免疫能力下降',
          trig: 'entrance',
          parsed: true,
          body: [{ acts: [{ op: 'immune_statdown_turns', p: { turns }, label: '免疫能力下降' }] }],
        },
      },
    }],
  });

  const stageGuardUpTrait = (turns = 3) => ({
    name: '能力提升保護測試特質',
    description: '測試',
    effectMode: 'kit',
    kit: [{
      codeId: 'effect_sequence',
      node: 'on_entered',
      source: 'mechanic',
      role: 'innate',
      order: 0,
      params: {
        clause: {
          raw: '登場能力保護',
          trig: 'entrance',
          parsed: true,
          body: [{ acts: [{ op: 'stage_guard_turns', p: { turns, kind: 'up' }, label: '能力保護' }] }],
        },
      },
    }],
  });

  for (const side of ['p1', 'p2'] as const) {
    // 1. 對手 atk=+2 且 immuneStatDownTurns=3，用 stat_steal {mode:'吸取', reverse:true} → 對手維持 +2，自身 +2，log 含「能力下降免疫」
    {
      const stealRev = h.kitSkill('吸取並反轉', [{ op: 'stat_steal', p: { mode: '吸取', reverse: true } }]);
      const [r] = await h.play(side, {
        self: h.unit('S', 10000, [stealRev], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 }, extra: { trait: immuneTrait(3) } }),
      });
      assert.equal(r.opp.statStages.atk, 2, `${side} stat_steal(reverse) 下免疫方維持 +2`);
      assert.equal(r.self.statStages.atk, 2, `${side} stat_steal(reverse) 自身仍吸取 +2`);
      assert.ok(r.logs.some((l: string) => l.includes('能力下降免疫')), `${side} stat_steal(reverse) 輸出能力下降免疫日誌`);
      ok(`${side} stat_steal(reverse) 尊重 immuneStatDownTurns`);
    }

    // 2. 同上用 stat_reverse {side:'opp', kind:'up'} → 對手維持 +2，log 含「能力下降免疫」
    {
      const revUp = h.kitSkill('反轉提升', [{ op: 'stat_reverse', p: { side: 'opp', kind: 'up' } }]);
      const [r] = await h.play(side, {
        self: h.unit('S', 10000, [revUp], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 }, extra: { trait: immuneTrait(3) } }),
      });
      assert.equal(r.opp.statStages.atk, 2, `${side} stat_reverse(up) 下免疫方維持 +2`);
      assert.ok(r.logs.some((l: string) => l.includes('能力下降免疫')), `${side} stat_reverse(up) 輸出能力下降免疫日誌`);
      ok(`${side} stat_reverse(up) 尊重 immuneStatDownTurns`);
    }

    // 3. 無免疫時，兩者都能正常反轉 (+2 → -2)，且 stat_steal(reverse) 自身獲得 +2
    {
      const stealRev = h.kitSkill('吸取並反轉', [{ op: 'stat_steal', p: { mode: '吸取', reverse: true } }]);
      const [r1] = await h.play(side, {
        self: h.unit('S', 10000, [stealRev], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 } }),
      });
      assert.equal(r1.opp.statStages.atk, -2, `${side} 無免疫 stat_steal(reverse) 對手 +2 → -2`);
      assert.equal(r1.self.statStages.atk, 2, `${side} 無免疫 stat_steal(reverse) 自身獲得 +2`);

      const revUp = h.kitSkill('反轉提升', [{ op: 'stat_reverse', p: { side: 'opp', kind: 'up' } }]);
      const [r2] = await h.play(side, {
        self: h.unit('S', 10000, [revUp], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 } }),
      });
      assert.equal(r2.opp.statStages.atk, -2, `${side} 無免疫 stat_reverse(up) 對手 +2 → -2`);
      ok(`${side} 無免疫時正常反轉`);
    }

    // 4. stat_reverse {kind:'down'} 對 -2 在免疫下降下仍能反轉成 +2（提升不受影響）；kind:'all' 只反轉負項
    {
      const revDown = h.kitSkill('反轉下降', [{ op: 'stat_reverse', p: { side: 'opp', kind: 'down' } }]);
      const [rDown] = await h.play(side, {
        self: h.unit('S', 10000, [revDown], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: -2 }, extra: { trait: immuneTrait(3) } }),
      });
      assert.equal(rDown.opp.statStages.atk, 2, `${side} stat_reverse(down) 在免疫下降下仍將 -2 反轉為 +2`);

      const revAll = h.kitSkill('反轉全部', [{ op: 'stat_reverse', p: { side: 'opp', kind: 'all' } }]);
      const [rAll] = await h.play(side, {
        self: h.unit('S', 10000, [revAll], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2, def: -2 }, extra: { trait: immuneTrait(3) } }),
      });
      assert.equal(rAll.opp.statStages.atk, 2, `${side} stat_reverse(all) 在免疫下降下保留 +2`);
      assert.equal(rAll.opp.statStages.def, 2, `${side} stat_reverse(all) 在免疫下降下將 -2 反轉為 +2`);
      ok(`${side} stat_reverse(down / all) 提升不受免疫下降阻擋`);
    }

    // 5. failClear 在 stageGuard:up 保護下不清除對手提升
    {
      const revFailClear = h.kitSkill('反轉失敗清除', [{ op: 'stat_reverse', p: { side: 'opp', kind: 'up', failClear: true } }]);
      const [r] = await h.play(side, {
        self: h.unit('S', 10000, [revFailClear], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 }, extra: { trait: immuneTrait(3) } }),
      });
      // 先確認無 stageGuard:up 時 failClear 會清除（對照組）
      assert.equal(r.opp.statStages.atk, 0, `${side} 無 stageGuard:up 時 failClear 清除提升`);

      const dualProtectedTrait = {
        name: '免疫下降與提升保護測試特質',
        description: '測試',
        effectMode: 'kit',
        kit: [{
          codeId: 'effect_sequence',
          node: 'on_entered',
          source: 'mechanic',
          role: 'innate',
          order: 0,
          params: {
            clause: {
              raw: '登場雙保護',
              trig: 'entrance',
              parsed: true,
              body: [{
                acts: [
                  { op: 'immune_statdown_turns', p: { turns: 3 }, label: '免疫能力下降' },
                  { op: 'stage_guard_turns', p: { turns: 3, kind: 'up' }, label: '能力保護' },
                ],
              }],
            },
          },
        }],
      };
      const [rGuarded] = await h.play(side, {
        self: h.unit('S', 10000, [revFailClear], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 }, extra: { trait: dualProtectedTrait } }),
      });
      assert.equal(rGuarded.opp.statStages.atk, 2, `${side} failClear 在 stageGuard:up 保護下不清除對手提升`);
      assert.ok(!rGuarded.logs.some((l: string) => l.includes('反轉失敗：消除對手能力提升')), `${side} 被 stageGuard:up 擋下時不輸出消除日誌`);

      // 純 stageGuardUpTrait（沒有 immuneStatDown）：reverse 不受 stageGuard('up') 阻擋（stageOperationBlocked 允許 reverse），此為對照檢查
      const [rGuardOnly] = await h.play(side, {
        self: h.unit('S', 10000, [revFailClear], { speed: 200 }),
        opp: h.unit('E', 10000, [h.wait()], { statStages: { atk: 2 }, extra: { trait: stageGuardUpTrait(3) } }),
      });
      assert.equal(rGuardOnly.opp.statStages.atk, -2, `${side} 只有 stageGuard:up 時仍可反轉`);
      ok(`${side} failClear 尊重 stageGuard:up`);
    }

    // 6. 聖靈譜尼 5000 在場且有提升時，對手用吸取並反轉 → 譜尼的提升不被翻成下降
    {
      const puniUnit = structuredClone(puni);
      puniUnit.id = '5000';
      puniUnit.battleId = '5000';
      puniUnit.name = '聖靈譜尼';
      puniUnit.level = 100;
      puniUnit.currentHp = 100000;
      puniUnit.maxHp = 100000;
      puniUnit.baseStats = { hp: 100, atk: 100, def: 100, spatk: 100, spdef: 100, speed: 100 };
      puniUnit.calculatedStats = { hp: 100000, atk: 300, def: 300, spatk: 300, spdef: 300, speed: 100 };
      puniUnit.skills = [h.wait()];
      puniUnit.statStages = { atk: 2 };
      puniUnit.shield = 0;
      puniUnit.barrier = 0;

      const stealRev = h.kitSkill('吸取並反轉', [{ op: 'stat_steal', p: { mode: '吸取', reverse: true } }]);
      const [r] = await h.play(side, {
        self: h.unit('S', 10000, [stealRev], { speed: 200 }),
        opp: puniUnit,
      });
      assert.equal(r.opp.statStages.atk, 2, `${side} 聖靈譜尼 5000 面對吸取並反轉維持 +2`);
      assert.equal(r.self.statStages.atk, 2, `${side} 聖靈譜尼 5000 對手仍可吸取增益`);
      assert.ok(r.logs.some((l: string) => l.includes('能力下降免疫')), `${side} 聖靈譜尼 5000 輸出能力下降免疫日誌`);
      ok(`${side} 聖靈譜尼 5000 在場不被吸取並反轉翻成下降`);
    }
  }

  console.log(`能力反轉與下降免疫：${checks} 項通過`);
} finally {
  await h.close();
}
process.exit(0);
