import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

const h = await createHarness();
try {
  const { authoredEntry: entry, actions, operation } = await h.server.ssrLoadModule('/src/data/authoredKitTools.ts');
  const { addBlockTimer } = await h.server.ssrLoadModule('/src/blocks/runtime.ts');
  for (const source of ['skill', 'soul', 'trait']) {
    for (const mode of ['turns', 'uses']) {
      let timer: any;
      addBlockTimer({ actor: 'p1', self: { name: '來源' }, skill: { name: '技能' }, recoveryOrigin: { kind: source },
        addTimerTo: (_side: string, value: any) => { timer = value; } }, 'p1', '保命', 2, mode, { survive: true });
      assert.equal(timer.kind, mode === 'uses' ? 'use_counter' : source === 'skill' ? 'turn_effect' : 'round_counter');
      assert.equal(timer.source, source === 'soul' ? 'soulmark' : source);
    }
  }
  for (const side of ['p1', 'p2'] as const) {
    for (const op of ['survive_turns', 'survive_uses']) {
      const soulMark = { name: '被動保命', effectMode: 'kit', kit: [entry('登場獲得保命', 'entrance',
        [actions(operation(op, op === 'survive_turns' ? { turns: 3 } : { uses: 2 }))], 0, 'soulmark', true)] };
      const attack = h.kitSkill('消回合後致死', [{ op: 'clear_turn', p: { side: 'opp' } },
        { op: 'dmg', p: { flat: 999999, type: '真實' } }], { priority: 5 });
      const result = await h.play(side, { self: h.unit('保命者', 10000, [h.wait()], { extra: { soulMark } }),
        opp: h.unit('消除者', 10000, [attack]) }, 1);
      assert.equal(result[0].self.currentHp, 1, `${side}/${op}: 消回合不能移除被動／次數保命`);
    }
  }
  console.log('被動回合計數、次數保命與消除回合：來源分類及 P1/P2 實戰通過');
} finally { await h.server.close(); }
