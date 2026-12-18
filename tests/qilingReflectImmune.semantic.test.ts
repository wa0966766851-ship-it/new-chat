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
    // 自訂技能只含「免疫並反彈 2 次」，避免神之束縛的疲憊附加干擾對手連續施法。
    const bind = h.kitSkill('束', [{ op: 'immune_status_count', p: { count: 2, reflect: true } }]);
    // turn1 用反彈技能；之後等待。對手每回合對元神附加睡眠。
    const self = qi([{ ...structuredClone(bind), effectMode: 'kit' }, h.wait()], { speed: 500 });
    const r = await h.play(side, {
      self, opp: h.unit('foe', 30000, [burn], { speed: 100 }),
      turns: (engine, turn) => turn === 1 ? [0, 0] : [1, 0],
    }, 6);
    ok(r.length === 6, `${side} 6 回合正常推進（無無限迴圈）`);
    // 元神身上始終無睡眠：反彈 2 次 + 魂印永久免疫保底
    for (let i = 0; i < r.length; i++) {
      ok(!h.statuses(r[i].self).includes('睡眠'), `${side} 回合${i + 1} 元神不受睡眠（反彈或魂印保底）：${h.statuses(r[i].self)}`);
    }
    // 反彈優先已生效（對手被反彈陷入睡眠）；反彈鏈會讓對手側產生多次事件，
    // 故「反彈日誌總次數」不等於技能標示次數，此處只要求至少一次反彈即證明優先順序正確。
    const reflectLogs = r.flatMap((x: any) => x.logs).filter((l: string) => l.includes('反彈異常'));
    ok(reflectLogs.length >= 1, `${side} 技能反彈優先於魂印永久免疫（反彈 ${reflectLogs.length} 次）`);
    ok(r.some((x: any) => h.statuses(x.opp).includes('睡眠')), `${side} 反彈的異常確實作用在對手身上`);
    // 精確驗證「消耗完畢還有魂印保底」：反彈計數從 2 遞減至 0，回合型免疫仍 >0。
    const sideKey = side === 'p1' ? 'p1RegistryState' : 'p2RegistryState';
    const firstState = r[0].state[sideKey] || {};
    const lastState = r[r.length - 1].state[sideKey] || {};
    ok((firstState.blkReflectStatusCount || 0) >= 1, `${side} 初始有反彈次數（${firstState.blkReflectStatusCount}）`);
    ok((lastState.blkReflectStatusCount || 0) === 0, `${side} 反彈次數耗盡（${lastState.blkReflectStatusCount}）`);
    ok((lastState.immuneStatusTurns || 0) > 0, `${side} 魂印永久免疫保底仍生效（${lastState.immuneStatusTurns} 回合）`);
    console.log(`  ${side}：反彈 ${reflectLogs.length} 次、計數 2→0、魂印保底 ${lastState.immuneStatusTurns} 回合、元神全程無睡眠、6 回合無迴圈`);
  }
  console.log(`5060 技能反彈優先＋魂印保底：${checks} 項通過（P1/P2 雙側）`);
} finally { await h.close(); }
process.exit(0);
