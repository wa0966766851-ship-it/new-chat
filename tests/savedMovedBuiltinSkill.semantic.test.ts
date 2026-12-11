/**
 * 2026-12-01：備選技能換到主列（pool: → skill:）後，未改過的舊版內建定義仍要升級。
 * 案例：王.黎明前奏 1.3.2（df461fa）的攜帶封印條件是「此技能不為混沌.暗影系時」，布萊克自身就是混沌.暗影，
 * 存檔停在這版時攜帶效果永遠不觸發；最新版為「在場期間每回合開始時」。
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DEFAULT_ELVES} from '../src/data/defaultElves';
import {applySavedSkillCorrections} from '../src/data/savedSkillCorrections';

const canon: any = (DEFAULT_ELVES as any[]).find(e => e.id === '5053');
const latest = [...canon.skills, ...canon.skillPool].find((s: any) => s.name === '王.黎明前奏');
const legacy = JSON.parse(readFileSync(new URL('./fixtures/legacy_5053_dawn_df461fa.json', import.meta.url), 'utf8'));
const dawnOf = (elf: any) => [...elf.skills, ...(elf.skillPool || [])].find((s: any) => s.name === '王.黎明前奏');
const base = () => structuredClone({...canon, builtinEffectBindings: undefined});
let checks = 0;
// 1) 舊版仍在替換池
{
  const e = base(); e.skillPool = e.skillPool.map((s: any) => s.name === latest.name ? structuredClone(legacy) : s);
  assert.deepEqual(dawnOf(applySavedSkillCorrections(e, DEFAULT_ELVES as any)).kit, latest.kit, '池中舊版升級'); checks++;
}
// 2) 舊版已換到主列（存檔沒有主列鍵的基準）
{
  const e = base(); e.skillPool = e.skillPool.filter((s: any) => s.name !== latest.name); e.skills = [...e.skills.slice(0, 2), structuredClone(legacy), ...e.skills.slice(3)];
  const fixed: any = applySavedSkillCorrections(e, DEFAULT_ELVES as any);
  assert.deepEqual(dawnOf(fixed).kit, latest.kit, '換到主列的舊版升級');
  assert.ok(dawnOf(fixed).kit.some((k: any) => k.role === 'carried' && k.node === 'round_start' && /每回合開始時/.test(k.customText)), '攜帶效果為每回合開始時'); checks++;
}
// 3) 基準記在替換池鍵，換到主列後再被使用者改過：保留使用者版本
{
  const e = base(); const mine = {...structuredClone(latest), power: 999};
  e.skillPool = e.skillPool.filter((s: any) => s.name !== latest.name); e.skills = [...e.skills.slice(0, 2), mine, ...e.skills.slice(3)];
  const once: any = applySavedSkillCorrections(base(), DEFAULT_ELVES as any);
  e.builtinEffectBindings = once.builtinEffectBindings;
  assert.ok(Object.keys(e.builtinEffectBindings?.definitions || {}).some(k => k.startsWith('pool:"王.黎明前奏"')), '基準記在替換池鍵');
  assert.equal(dawnOf(applySavedSkillCorrections(e, DEFAULT_ELVES as any)).power, 999, '使用者改過的定義不覆寫'); checks++;
}
console.log(`✓ 搬移後的內建技能升級 ${checks} 項`);
