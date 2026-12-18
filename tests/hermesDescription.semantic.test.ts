import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {HERMES_SEED} from '../src/data/hermes';
import source from '../src/data/hermesSource.json';
import {verbatimDescriptionLines,verbatimPlainText} from '../src/utils/verbatimDescription';
import {FATAL_SEAL_DESCRIPTION} from '../src/data/fatalSealDescription';
assert.equal(createHash('sha256').update(fs.readFileSync('elf_source_files/elf_files/夢境之神.赫爾墨斯.txt')).digest('hex'),source.sourceSha256);
assert.equal(HERMES_SEED.soulMark?.description,source.soul);
assert.equal(Object.values(HERMES_SEED.baseStats).reduce((a,b)=>a+b),777);
const skills=HERMES_SEED.skillPool!;
assert.equal(skills.length,6);assert.equal(HERMES_SEED.skills.filter(s=>s.isFifthSkill).length,1);
assert.ok(HERMES_SEED.soulMark?.displayHints?.includes(`幻滅：${FATAL_SEAL_DESCRIPTION}`),'existing mark description belongs to soul-related explanations');
assert.ok(!skills.some(s=>s.displayHints?.some(h=>h.startsWith('幻滅：'))),'do not put the mark explanation in skill detail');
for(const s of skills){
 assert.equal(s.description,source.skills[s.name]);
 const lines=verbatimDescriptionLines(s.description,s);
 assert.equal(verbatimPlainText(lines),s.description.replace(/\r/g,''));
 // 技能仍推定角色（使用者：技能要標註，只有魂印不用）；創世殘卷第一行被 descriptionRoleRanges 明確標為攜帶。
 assert.ok(lines[0].role,'skill lines infer role for markers');
 if(s.name==='創世殘卷'){
  assert.equal(s.isSureHit,false);assert.equal(s.accuracy,0);assert.ok(!s.description.includes('必中'),'user removed sure hit');
 }
}
const first=verbatimDescriptionLines(skills[0].description,skills[0]);assert.ok(!first.some(l=>l.id==='priority'),'punctuation must not duplicate existing priority');
assert.ok(verbatimDescriptionLines(skills[1].description,skills[1]).some(l=>l.depth===2),'nested original hierarchy retained');
console.log('Hermes: original text, 777 stats, two fifth skills, explicit-marker-only roles and nested hierarchy passed.');
