/**
 * 幻世·海瑟薇逐字描述的呈現投影（2026-12-03）。
 *
 * verbatim 模式原文必須逐字保留，但不能因此少了其他技能都有的呈現：
 *  1. 無條件先制補行（■ 先制+3）—— 前兩招 priority=3，原文沒寫，要補在描述外。
 *  2. 角色標記（■固有／🎯附加／◇攜帶）—— 用 CSS ::before 顯示，不進 textContent。
 *  3. 階層化（> 縮排、section/note）—— 由 descriptionStructure 提供 role/depth。
 * 精靈詳情／圖鑑（ElfReadOnlyProfile）與戰鬥中技能提示框（BattleScreen）都走同一個 EffectDescription。
 */
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { EffectDescription } from '../src/components/EffectDescription';
import { DEFAULT_ELVES } from '../src/data/defaultElves';
import { verbatimDescriptionLines, verbatimPriorityLine, ROLE_MARKER, ROLE_LABEL } from '../src/utils/verbatimDescription';

const elf = DEFAULT_ELVES.find(e => e.id === '5058')!;
assert.ok(elf, '需有幻世·海瑟薇');

// 1. 先制補行：只有無條件基礎先制非零的技能才補，條件先制留在原句。
assert.equal(verbatimPriorityLine({ priority: 3 }), '先制+3');
assert.equal(verbatimPriorityLine({ priority: 0 }), null);
assert.equal(verbatimPriorityLine({ priority: -1 }), '先制-1');
const firstTwo = elf.skills.slice(0, 2);
for (const skill of firstTwo) {
  assert.equal(skill.priority, 3, `${skill.name} 應為先制+3`);
  const doc = new JSDOM(renderToStaticMarkup(React.createElement(EffectDescription, { skill }))).window.document;
  const prio = doc.querySelector('[data-verbatim-priority]')!;
  assert.ok(prio, `${skill.name} 需有先制補行`);
  assert.equal(prio.textContent, '■先制+3');
  assert.equal(prio.getAttribute('data-effect-role'), '固有');
}

// 2. 2026-12-04：技能 verbatim 仍要標註角色（使用者澄清「技能還是要標註」），
//    但標記用 CSS ::before（不進 textContent）、明確前綴不重複、原文逐字保留、階層 depth 仍在。
for (const skill of elf.skills) {
  const doc = new JSDOM(renderToStaticMarkup(React.createElement(EffectDescription, { skill }))).window.document;
  const container = doc.querySelector('[data-description-policy="verbatim"]')!;
  assert.equal(container.textContent, skill.description.replace(/\r\n/g, '\n'), `${skill.name} 原文逐字保留`);
  const lines = [...container.querySelectorAll('[data-verbatim-line]')];
  assert.ok(lines.length >= 1, `${skill.name} 需有逐行包裹供標記與階層`);
  for (const line of lines) {
    const text = line.textContent!;
    if (/^\s*[■◇🎯]/.test(text)) {
      assert.ok(!line.hasAttribute('data-marker'), `${skill.name} 明確前綴不重複加標記`);
    } else {
      const marker = line.getAttribute('data-marker');
      assert.ok(marker && Object.values(ROLE_MARKER).includes(marker as any), `${skill.name} 無前綴行應有推定標記`);
      assert.ok(!text.includes(marker!), `${skill.name} 標記不進文字`);
    }
  }
}

// 3. 階層化：> 縮排行需有 depth > 0，由 descriptionStructure 提供。
const layered = verbatimDescriptionLines('消除對手回合類效果\n> 消除成功則吸取對手最大體力的1/3', { priority: 0 });
assert.ok(layered.some(l => l.depth > 0 && l.text.includes('消除成功')), '階層行需有 depth');

// 4. 三種角色標記常數齊全（海瑟薇本身未必用到 ◇ 攜帶，但全文具備）。
assert.deepEqual(ROLE_MARKER, { innate: '■', attached: '🎯', carried: '◇' });
assert.deepEqual(ROLE_LABEL, { innate: '固有', attached: '附加', carried: '攜帶' });

// 5. 兩處呈現入口都用 EffectDescription：精靈詳情與戰鬥技能提示。
const detailSrc = await (await import('node:fs/promises')).readFile('src/components/ElfReadOnlyProfile.tsx', 'utf8');
const battleSrc = await (await import('node:fs/promises')).readFile('src/components/BattleScreen.ui.tsx', 'utf8');
assert.ok(detailSrc.includes('<EffectDescription skill={skill}'), '精靈詳情走 EffectDescription');
assert.ok(battleSrc.includes('<EffectDescription skill={hoveredSkill}'), '戰鬥技能提示走 EffectDescription');

console.log('幻世·海瑟薇描述：先制+3 固行、三角色標記、階層化、原文逐字保留與兩處入口通過');
