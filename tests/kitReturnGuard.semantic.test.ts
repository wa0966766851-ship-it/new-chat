/**
 * 防止舊做法回歸（補強 kitOnlyGuard 的 V1/V3/V4 漏洞）：
 * V1 — 即使 handler 被重新註冊（植入會 throw 的 handler），kit-only 對戰也不得呼叫它。
 * V3 — 4 隻 kit 不得含 legacy_handler 包裝（effectConnection L78 會強制拉回 registry）。
 * V4 — effectMode 必須嚴格為 'kit'（不得 auto/unset/registry 造成 authored 判定漂移）。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const { getBattleSkillRegistry } = await h.server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
const { effectRoute } = await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
const { isLegacyWrappedKit } = await h.server.ssrLoadModule('/src/blocks/ops/legacyHandler.ts');
const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');

const targets = [
  { id: '5059', name: '赫爾墨斯', skill: '夢隱天幕' },
  { id: '5060', name: '啟靈元神', skill: '神話歸來' },
  { id: '5061', name: '薇爾詩', skill: '樂園初誕' },
  { id: '5058', name: '海瑟薇', skill: '仙元返照' },
];

const registry = getBattleSkillRegistry();
const calls: Record<string, number> = {};
const originals: Record<string, any> = {};
try {
  // V1 準備：植入會 throw 的 handler；若 kit 意外呼叫 handler，測試立刻失敗。
  for (const t of targets) {
    originals[t.skill] = registry[t.skill];
    calls[t.skill] = 0;
    registry[t.skill] = ((..._a: any[]) => { calls[t.skill]++; throw Error(`舊 handler 復活：${t.skill}`); }) as any;
  }
  // V3/V4：靜態斷言
  for (const t of targets) {
    const elf: any = DEFAULT_ELVES.find((e: any) => String(e.id) === t.id);
    assert.ok(elf, `${t.name} 存在`);
    assert.equal(elf.soulMark.effectMode, 'kit', `${t.name} 魂印 effectMode 嚴格 kit`);
    assert.ok(!isLegacyWrappedKit(elf.soulMark.kit), `${t.name} 魂印不得有 legacy_handler 包裝`);
    for (const sk of [...elf.skills, ...(elf.skillPool || [])]) {
      assert.equal(sk.effectMode, 'kit', `${t.name}/${sk.name} effectMode 嚴格 kit`);
      assert.ok(!isLegacyWrappedKit(sk.kit || []), `${t.name}/${sk.name} 不得有 legacy_handler 包裝`);
      assert.equal(effectRoute(sk, true), 'kit', `${t.name}/${sk.name} 即使 hasHandler=true 仍須回 kit`);
    }
  }

  // V1 實戰：4 隻各跑 2 回合，植入的 handler 呼叫次數必須全為 0
  for (const t of targets) {
    const elf: any = DEFAULT_ELVES.find((e: any) => String(e.id) === t.id);
    const skill: any = [...elf.skills, ...(elf.skillPool || [])].find((s: any) => s.name === t.skill);
    const self = h.unit(t.id, 10000, [{ ...structuredClone(skill), effectMode: 'kit' }]);
    (self as any).soulMark = { ...structuredClone(elf.soulMark), effectMode: 'kit' };
    const opp = h.unit('foe', 20000, [h.wait()], { speed: 100 });
    await h.play('p1', { self, opp, turns: () => [0, 0] }, 2);
  }
  for (const t of targets) assert.equal(calls[t.skill], 0, `${t.skill} 舊 handler 不得被呼叫（V1）`);

  console.log('kitReturnGuard：V1 handler 重註冊不被呼叫 + V3 無 legacy_handler + V4 effectMode 嚴格 kit，全數通過');
} finally {
  // 還原 registry，避免污染同進程其他測試
  for (const t of targets) if (originals[t.skill] !== undefined) getBattleSkillRegistry()[t.skill] = originals[t.skill];
  await h.close();
}
process.exit(0);
