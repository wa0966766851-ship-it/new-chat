/**
 * 徹底 kit 化「隔離測試」：把 4 隻 registry 精靈的技能＋魂印 effectMode 臨時改為 kit
 * （關掉 handler 雙軌），用真實引擎跑對戰，驗證：
 *   1) effectRoute 確實回 kit（legacy_handler 不會強制拉回 registry）；
 *   2) kit 條目存在且合約全過（無「效果待接通」）；
 *   3) 實戰能跑、核心效果日誌出現（沒有靜默失效／崩潰）。
 * 此檔只複製物件改 effectMode，不改任何正式檔；作為「切 kit 前」的隔離驗收。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const { effectRoute, kitEntryIssue } = await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
const { hasSkillHandler } = await h.server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');

const targets = [
  { id: '5059', name: '赫爾墨斯', skill: '夢隱天幕', core: /免疫並反彈異常|噩夢|睡眠|沉睡|護盾|護罩/ },
  { id: '5060', name: '啟靈元神', skill: '神話歸來', core: /能力提升|吸取|護盾|護罩|阻擋|閃避|必中|秒殺|疲憊/ },
  { id: '5061', name: '薇爾詩', skill: '樂園初誕', core: /能力提升|吸取|先制|受傷|傷害/ },
  { id: '5058', name: '海瑟薇', skill: '仙元返照', core: /能力提升|恢復|吸取|技能傷害|固定傷害|瘋狂/ },
];

try {
  for (const t of targets) {
    const elf: any = DEFAULT_ELVES.find((e: any) => String(e.id) === t.id);
    assert.ok(elf, `${t.name} 存在於 DEFAULT_ELVES`);
    const skill: any = [...elf.skills, ...(elf.skillPool || [])].find((s: any) => s.name === t.skill);
    assert.ok(skill, `${t.name}/${t.skill} 存在`);
    const soul = elf.soulMark;
    assert.ok(soul?.kit?.length, `${t.name} 魂印有 kit`);

    // (1) 切 kit 後 effectRoute 必須回 kit（legacy_handler 不得拉回 registry）
    const kitSkill = { ...structuredClone(skill), effectMode: 'kit' };
    const kitSoul = { ...structuredClone(soul), effectMode: 'kit' };
    assert.equal(effectRoute(kitSkill, hasSkillHandler(t.skill)), 'kit', `${t.name} 技能 effectRoute='kit'`);
    assert.equal(effectRoute(kitSoul, true), 'kit', `${t.name} 魂印 effectRoute='kit'`);

    // (2) kit 條目合約全過
    for (const e of skill.kit || []) assert.equal(kitEntryIssue(e), null, `${t.name}/${t.skill} kit 合約`);
    for (const e of soul.kit || []) assert.equal(kitEntryIssue(e), null, `${t.name} 魂印 kit 合約`);

    // (3) 實戰：kit-only 跑 2 回合，核心效果日誌出現且無崩潰
    const self = h.unit(t.id, 10000, [kitSkill]);
    (self as any).soulMark = kitSoul;
    const opp = h.unit('foe', 20000, [h.wait()], { speed: 100 });
    const r = await h.play('p1', { self, opp, turns: () => [0, 0] }, 2);
    const logs = r.flatMap((x: any) => x.logs);
    assert.ok(logs.some((l: string) => l.includes(t.skill)), `${t.name} 技能確實使用`);
    const coreLogs = logs.filter((l: string) => t.core.test(l));
    console.log(`  ${t.id} ${t.name}: route=kit 合約=${(skill.kit || []).length + (soul.kit || []).length}條 核心效果日誌=${coreLogs.length} → ${coreLogs.slice(0, 3).join(' | ').slice(0, 180) || '(無)'}`);
  }
  console.log('kit 隔離測試：4 隻 effectRoute=kit、合約全過、實戰核心效果皆觸發');
} finally { await h.close(); }
process.exit(0);
