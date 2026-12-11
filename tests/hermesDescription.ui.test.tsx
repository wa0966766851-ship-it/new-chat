import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import {EffectDescription} from '../src/components/EffectDescription';
import {HERMES_SEED} from '../src/data/hermes';
import {FATAL_SEAL_DESCRIPTION} from '../src/data/fatalSealDescription';
const soul=HERMES_SEED.soulMark!;
const doc=new JSDOM(renderToStaticMarkup(<EffectDescription description={soul.description} definition={soul}/>)).window.document;
assert.equal(doc.querySelector('[data-description-policy="verbatim"]')!.textContent,soul.description.replace(/\r/g,''));
assert.ok([...doc.querySelectorAll('aside')].some(x=>x.textContent===`幻滅：${FATAL_SEAL_DESCRIPTION}`));
for(const skill of HERMES_SEED.skillPool!){const d=new JSDOM(renderToStaticMarkup(<EffectDescription skill={skill}/>)).window.document;assert.ok(![...d.querySelectorAll('aside')].some(x=>x.textContent?.startsWith('幻滅：')));}
// 2026-12-04：技能 verbatim 仍標角色（data-marker，CSS ::before 顯示），魂印只用階層不標記（對齊圖1「山」）。
const skillDoc=new JSDOM(renderToStaticMarkup(<EffectDescription skill={HERMES_SEED.skills[0]}/>)).window.document;
assert.ok(skillDoc.querySelector('[data-description-policy="verbatim"] [data-marker]'),'技能須有角色標記');
assert.ok(skillDoc.querySelector('[data-description-policy="verbatim"] [data-marker][data-effect-role]'),'技能標記帶角色標籤');
const soulDoc2=new JSDOM(renderToStaticMarkup(<EffectDescription definition={soul} description={soul.description}/>)).window.document;
assert.equal(soulDoc2.querySelectorAll('[data-description-policy="verbatim"] [data-marker]').length,0,'魂印不得有角色標記');
assert.equal(soulDoc2.querySelector('[data-description-policy="verbatim"]')!.textContent,soul.description.replace(/\r/g,''),'魂印逐字保留');
// 摩哥斯式「積木／實裝核對」對應：verbatim 技能／魂印走 registry，仍有可見的登錄來源（不是空白）。
const { usesAuthoredSkill, usesAuthoredSoul } = await import('../src/effects/effectDefinitionPolicy');
const { hasRegisteredSkill, hasRegisteredSoul } = await import('../src/effects/registryMetadata');
const { HERMES_SEED: seed } = await import('../src/data/hermes');
assert.ok(usesAuthoredSkill(seed.skills[0], hasRegisteredSkill(seed.skills[0].name), seed as any), 'verbatim 技能走 EffectConnectionInspector（摩哥斯式對應）');
assert.ok(usesAuthoredSoul(seed as any, hasRegisteredSoul(seed.name)), 'verbatim 魂印走 EffectConnectionInspector（摩哥斯式對應）');
console.log('Hermes description UI: soul hierarchy without role markers, skills keep role markers, registry inspection path available, exact text retained.');
