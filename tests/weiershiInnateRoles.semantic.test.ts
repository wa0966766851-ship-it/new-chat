/**
 * 薇爾詩技能「固有效果」標記修正（2026-12-05）。
 * 三個效果原本誤標為 🎯（附加），應為 ■（固有）：
 *   1. 白皚紛爭：無視技能傷害限制效果
 *   2. 向未來祈願：以自然、光、冰、超能、輪迴系中的最優系別計算克制倍數
 *   3. 天輝聖印：若自身體力小於 1/2，則每次攻擊不消耗 PP 值
 * 角色標記只影響顯示（innate/attached/carried），不影響判定；
 * 判定由 registry 的 op 與 transform 獨立處理，本測試一併確認。
 */
import assert from 'node:assert/strict';
import { WEIERSHI_SEED } from '../src/data/weiershi.ts';
import { verbatimDescriptionLines } from '../src/utils/verbatimDescription.ts';

const targets = [
  ['白皚紛爭', '無視技能傷害限制效果'],
  ['向未來祈願', '最優系別計算克制倍數'],
  ['天輝聖印', '每次攻擊不消耗PP值'],
] as const;

for (const [skillName, keyword] of targets) {
  const skill = (WEIERSHI_SEED.skillPool || WEIERSHI_SEED.skills).find(s => s.name === skillName);
  assert.ok(skill, `找到技能 ${skillName}`);
  const lines = verbatimDescriptionLines(skill!.description, skill as any);
  const line = lines.find(l => l.text.includes(keyword));
  assert.ok(line, `${skillName} 找到描述行：${keyword}`);
  assert.equal(line!.role, 'innate', `${skillName}「${keyword}」應標為固有(■)，實際 ${line!.role}`);
  assert.ok(line!.text.startsWith('■'), `${skillName} 原文前綴應為 ■`);
}

// 其他行未被誤改：白皚紛爭的「附加170點冰系傷害」仍應是 🎯（附加）
{
  const skill = (WEIERSHI_SEED.skillPool || WEIERSHI_SEED.skills).find(s => s.name === '白皚紛爭')!;
  const lines = verbatimDescriptionLines(skill.description, skill as any);
  const line = lines.find(l => l.text.includes('附加170點冰系傷害'));
  assert.ok(line, '找到附加傷害行');
  assert.equal(line!.role, 'attached', '附加傷害仍為附加(🎯)，未被誤改為固有');
}

// 判定獨立於標記：確認 registry 的關鍵 op 存在（描述改動不影響判定）
const registry = await import('../src/effects/weiershiRegistry.ts');
assert.ok(registry.WEIERSHI_SKILLS['白皚紛爭'], '白皚紛爭判定 handler 存在');
assert.ok(registry.WEIERSHI_SKILL_TRANSFORMS['向未來祈願'], '向未來祈願 transform 存在');

console.log('薇爾詩三處固有效果標記（■）與判定獨立性通過');
