// 5058 仙元返照「免疫下1次受到的攻擊」時點驗證（work list P0）：
// 使用者曾回報「先出手卻延至下回合」。本測試重現：海瑟薇先手使用仙元返照後，
// 對手在同回合的攻擊應被免疫（技能命中但造成傷害為 0 / 攻擊免疫），而非延至下回合。
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
let checks = 0;
const ok = (c: any, m: string) => { assert.ok(c, m); checks++; };
try {
  const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const e: any = DEFAULT_ELVES.find((x: any) => String(x.id) === '5058');
  ok(e, '有幻世·海瑟薇');
  // 用空魂印隔離，避免歸魂血光／噩夢／永久免疫干擾「技能免疫攻擊」時點判定。
  const ha = (skills: any[], o: any = {}) => h.unit('ha', o.hp ?? 5000, skills, {
    maxHp: o.maxHp ?? 5000, speed: o.speed ?? 500, type: '超能',
    extra: { id: '5058', name: '幻世·海瑟薇', gender: '雌性', soulMark: { ...structuredClone(e.soulMark), kit: [] }, ...(o.extra || {}) },
  });
  // 只保留「免疫下1次受到的攻擊」單一 clause，隔離仙元返照的回血／噩夢等附加效果。
  const skill = h.kitSkill('防', [{ op: 'immune_attack_count', p: { count: 1 } }]);
  // 對手用一般技能攻擊（固定傷害，避免護盾干擾）
  const hit = h.kitSkill('擊', [{ op: 'dmg', p: { type: '固定', flat: 800 } }], { category: '特殊', power: 90, pp: 99, maxPp: 99 });

  for (const side of ['p1', 'p2'] as const) {
    const self = ha([{ ...structuredClone(skill), effectMode: 'kit' }, h.wait()], { speed: 500 });
    // turn1：先手用「免疫下1次攻击」；對手同回合攻擊 → 應被免疫（不扣血）
    // turn2：改等待；對手再攻擊 → 免疫已用掉，應扣血（800）
    const r = await h.play(side, {
      self, opp: h.unit('foe', 30000, [hit], { speed: 100 }),
      turns: (engine, turn) => turn === 1 ? [0, 0] : [1, 0],
    }, 2);
    ok(r.length === 2, `${side} 2 回合正常推進`);
    const t1hp = r[0].self.currentHp, t2hp = r[1].self.currentHp;
    ok(t1hp === 5000, `${side} turn1 同回合攻擊被免疫（HP=${t1hp}）`);
    const dealt = 5000 - t2hp;
    ok(dealt > 0 && dealt < 1200, `${side} turn2 免疫已用掉、攻擊命中扣血（實扣 ${dealt}，HP=${t2hp}）`);
    console.log(`  ${side}：turn1 HP=${t1hp}（免疫）、turn2 HP=${t2hp}（命中）`);
  }
  console.log(`免疫下1次攻击時點：${checks} 項通過（同回合生效、用掉後下一回合命中，P1/P2 雙側）`);
} finally { await h.close(); }
process.exit(0);
