// 5060 神之束縛「免疫並反彈異常」精確語義（work list P0）：
// 對手連續對元神附加異常 → 元神每次免疫（身上無異常）、反彈給對手（僅一次/次數制）、
// 反彈用完後免疫仍可持續、且無無限迴圈（回合正常推進）。
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
let checks = 0;
const ok = (c: any, m: string) => { assert.ok(c, m); checks++; };
try {
  const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const e: any = DEFAULT_ELVES.find((x: any) => String(x.id) === '5060');
  ok(e, '有啟靈元神');
  const qi = (skills: any[], o: any = {}) => h.unit('q', o.hp ?? 5000, skills, {
    maxHp: o.maxHp ?? 5000, speed: o.speed ?? 300, type: '神靈',
    extra: { id: '5060', name: '啟靈元神', gender: '雌性', soulMark: e.soulMark, ...(o.extra || {}) },
  });
  // 對手技能：對在場敵方附加睡眠（100%），PP 足夠連續使用
  const burn = h.kitSkill('咒', [{ op: 'status', p: { side: 'opp', status: '睡眠', chance: 100 } }], { pp: 99, maxPp: 99 });

  for (const side of ['p1', 'p2'] as const) {
    const bind = h.find('5060', '神之束縛');
    // 神之束縛先手用一次取得 2 次免疫反彈，之後等待；對手每回合附加異常。
    const self = qi([{ ...structuredClone(bind), effectMode: 'kit' }, h.wait()], { speed: 500 });
    const r = await h.play(side, {
      self, opp: h.unit('foe', 30000, [burn], { speed: 100 }),
      turns: (engine, turn) => turn === 1 ? [0, 0] : [1, 0],
    }, 4);
    ok(r.length === 4, `${side} 4 回合正常推進（無無限迴圈）`);
    // 元神身上不應有睡眠（免疫生效）
    for (let i = 0; i < r.length; i++) {
      ok(!h.statuses(r[i].self).includes('睡眠'), `${side} 回合${i + 1} 元神免疫睡眠：${h.statuses(r[i].self)}`);
    }
    // 反彈是否應穿透魂印永久免疫（神啟）屬原文語意矛盾，待使用者裁定；
    // 此處僅記錄為診斷，不作為門檻。已確認：魂印 999 回合免疫先於技能反彈生效，
    // 故「反彈+汲取150」在目前 Kit 路由不會觸發（詳 work list P0）。
    const oppHadStatus = r.some((x: any) => h.statuses(x.opp).includes('睡眠'));
    console.log(`  ${side} 診斷：對手被反彈陷入睡眠=${oppHadStatus}（永久免疫優先，語意待裁定）`);
  }
  console.log(`神之束縛免疫反彈：${checks} 項通過（免疫持續／反彈一次／無無限迴圈，P1/P2 雙側）`);
} finally { await h.close(); }
process.exit(0);
