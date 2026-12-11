/**
 * V2 診斷（2026-12-10）：4 隻精靈切 kit 後，handler 的 GLOBAL_LIFECYCLES 仍由
 * battleEventRegistry.sharedSoulLifecycle（L438，無 effectMode 守衛）無條件執行，
 * 可能與 Kit 條目雙重結算。本檔記錄 kit-only 下的效果日誌次數作為基線，不強制 assert
 * （避免時點差異造成 flaky），供下一階段「讓 global lifecycle 認 effectMode」的引擎改動評估。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
// marker 隨機制演進更新（2026-12-11）：5060 的神照/神諭已改為 team_entrance +
// shield.fromOwner 與抵擋/免疫等日誌，舊「神照|神諭」regex 已過時造成假 FAIL。
const targets = [
  { id: '5059', name: '赫爾墨斯', skill: '夢隱天幕', marker: /免疫並反彈|噩夢/ },
  { id: '5060', name: '啟靈元神', skill: '神話歸來', marker: /免疫異常|抵擋下|回合類效果無法被消除|攻擊\+/ },
  { id: '5061', name: '薇爾詩', skill: '樂園初誕', marker: /先制|攻擊\+/ },
  { id: '5058', name: '海瑟薇', skill: '仙元返照', marker: /免疫下|噩夢|特攻\+|能力/ },
];
try {
  for (const t of targets) {
    const elf: any = DEFAULT_ELVES.find((e: any) => String(e.id) === t.id);
    const sk: any = [...elf.skills, ...(elf.skillPool || [])].find((s: any) => s.name === t.skill);
    const self = h.unit(t.id, 10000, [{ ...structuredClone(sk), effectMode: 'kit' }]);
    (self as any).soulMark = { ...structuredClone(elf.soulMark), effectMode: 'kit' };
    const opp = h.unit('foe', 20000, [h.wait()], { speed: 100 });
    const r = await h.play('p1', { self, opp, turns: () => [0, 0] }, 2);
    const logs = r.flatMap((x: any) => x.logs).filter((l: string) => t.marker.test(l));
    assert.ok(logs.length > 0, `${t.name} 核心效果須出現（非靜默失效）`);
    console.log(`  ${t.id} ${t.name}: kit-only 核心效果日誌 ${logs.length} 次（2 回合基線）`);
  }
  console.log('V2 診斷完成：kit-only 無崩潰、核心效果皆出現；雙重結算次的精確判定列為引擎改動另案');
} finally { await h.close(); }
process.exit(0);
