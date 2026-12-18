import assert from 'node:assert/strict';
import {effectDefinitionEntries} from '../src/battle/effectSources';
import {exclusiveTraitGlyph,EXCLUSIVE_TRAIT_BADGES,withExclusiveTraitBadge} from '../src/battle/exclusiveTraitPresentation';
import {TRAIT_CATEGORIES,TRAIT_CATEGORY_ORDER,TRAIT_TAXONOMY_MNEMONIC,traitCategoryLabel} from '../src/battle/traitTaxonomy';

// 分類的唯一來源必須標出「判定用的資料欄位」，否則只寫「特性／特質」會被誤讀。
assert.deepEqual(TRAIT_CATEGORY_ORDER,['exclusive_ability','general_ability','general_trait','exclusive_trait','gen2_trait'],'五類固定順序');
assert.equal(TRAIT_CATEGORIES.exclusive_ability.sourceField,'soulMark','專屬特性＝魂印');
assert.ok(TRAIT_CATEGORIES.general_ability.sourceField.includes('alienTraits.generalTrait'),'通用特性含歷史欄位 generalTrait');
assert.ok(TRAIT_CATEGORIES.general_ability.sourceField.includes('trait'),'通用特性也含 trait');
assert.equal(TRAIT_CATEGORIES.general_trait.sourceField,'alienTraits.alienTrait','通用特質＝alienTrait');
assert.ok(TRAIT_CATEGORIES.exclusive_trait.sourceField.includes('exclusiveTrait'),'專屬特質含 exclusiveTrait');
assert.ok(TRAIT_CATEGORIES.exclusive_trait.sourceField.includes('exclusiveTraits'),'專屬特質含多項 exclusiveTraits');
assert.equal(TRAIT_CATEGORIES.gen2_trait.sourceField,'alienTraits.gen2Trait','二代特質＝gen2Trait');
assert.equal(traitCategoryLabel('general_ability'),'通用特性');
assert.equal(traitCategoryLabel(undefined),'','沒有分類不回猜');
assert.ok(TRAIT_TAXONOMY_MNEMONIC.includes('只有魂印'),'記法要寫明只有魂印用單字');
assert.ok(TRAIT_TAXONOMY_MNEMONIC.includes('generalTrait＝通用特性'),'記法要寫明 generalTrait 是通用特性');

const elf:any={id:'fixture',name:'分類測試',groupIds:['alien'],soulMark:{name:'原登記專屬特性',badgeChar:'印',description:'魂印原文'},
 trait:{name:'亂舞',description:'配置舊欄位'},alienTraits:{generalTrait:{name:'會心',description:'配置新欄位'},alienTrait:{name:'重傷',description:'異能原文'},gen2Trait:{name:'無我 / 戰士',description:'二代原文'},exclusiveTrait:{name:'無序星魂使徒',description:'專屬原文'}}};
const before=structuredClone(elf),entries=effectDefinitionEntries(elf);
assert.deepEqual(entries.map(e=>e.categoryId),['exclusive_ability','general_ability','gen2_trait','exclusive_trait','general_trait','general_ability']);
for(const e of entries)assert.equal(e.kind,TRAIT_CATEGORIES[e.categoryId!].label);
assert.deepEqual(elf,before,'分類不得改寫特性／特質與描述');
const collision=effectDefinitionEntries({...elf,trait:{name:'相同名稱',description:'相同內容'},alienTraits:{...elf.alienTraits,exclusiveTrait:{name:'相同名稱',description:'相同內容'},generalTrait:undefined}});
assert.equal(collision.filter(e=>e.name==='相同名稱').length,2,'不同分類不得因同名同文被去重');
const alias=effectDefinitionEntries({...elf,alienTraits:{...elf.alienTraits,generalTrait:elf.trait}});
assert.equal(alias.filter(e=>e.categoryId==='general_ability').length,1,'同類別的兩個歷史欄位仍可去重');
for(const [id,{name,glyph}] of Object.entries(EXCLUSIVE_TRAIT_BADGES)){
 const source={...elf,id,name,soulMark:{name:'原名不動',badgeChar:'舊',description:'原文不動'}};
 const next=withExclusiveTraitBadge(source);
 assert.equal(next.soulMark.badgeChar,glyph);assert.equal(exclusiveTraitGlyph(source.soulMark,source),glyph);
 assert.equal(next.soulMark.name,'原名不動');assert.equal(next.soulMark.description,'原文不動');
 assert.equal(next.alienTraits,source.alienTraits,'全部特質不改');assert.equal(next.trait,source.trait,'通用特性不改');
 assert.equal(Array.from(glyph).length,1);assert.equal(source.soulMark.badgeChar,'舊');
}
assert.equal(exclusiveTraitGlyph({name:'薇'},{id:'5058',name:'幻世·海瑟薇'}),'薇');
assert.equal(exclusiveTraitGlyph({name:'名字',badgeChar:'自'},{id:'5058',name:'自訂精靈'}),'自','不同身分不套海瑟薇對照');
console.log('五類來源、資料欄位對照、跨類同名、歷史欄位去重、22隻指定代表字與非專屬特性完整保留通過');
