/**
 * 防止回歸守護（2026-12-10）：Lock 住 4 隻精靈已「徹底 kit 化」——
 * 技能與魂印 effectMode 皆為 'kit'（handler 不再執行），effectRoute 必回 'kit'。
 * 任何人若把 effectMode 改回 registry、或引入 legacy_handler 包裝讓 route 被拉回 registry，
 * 此測試立刻失敗，防止過去「雙軌／專屬註冊表」舊做法回歸。
 */
import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
const { effectRoute, kitEntryIssue } = await h.server.ssrLoadModule('/src/effects/effectConnection.ts');
const { hasSkillHandler } = await h.server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');

const ids = ['5059', '5060', '5061', '5058'];
try {
  for (const id of ids) {
    const elf: any = DEFAULT_ELVES.find((e: any) => String(e.id) === id);
    assert.ok(elf, `${id} 存在`);
    // 魂印：effectMode 必須 kit，且 route 不能被 legacy_handler 拉回 registry。
    assert.equal(elf.soulMark.effectMode, 'kit', `${id} 魂印 effectMode='kit'`);
    assert.equal(effectRoute(elf.soulMark, true), 'kit', `${id} 魂印 effectRoute='kit'（不得回 registry）`);
    assert.ok(elf.soulMark.kit?.length, `${id} 魂印有 kit`);
    // 技能（含技能池）：每一招都要 kit。
    const skills = [...elf.skills, ...(elf.skillPool || [])];
    for (const sk of skills) {
      assert.equal(sk.effectMode, 'kit', `${id}/${sk.name} effectMode='kit'`);
      assert.equal(effectRoute(sk, hasSkillHandler(sk.name)), 'kit', `${id}/${sk.name} effectRoute='kit'（不得回 registry）`);
    }
  }
  console.log('kitOnlyGuard：4 隻魂印＋全部技能的 effectMode/effectRoute 皆為 kit，無 registry 回歸');
} finally { await h.close(); }
process.exit(0);
