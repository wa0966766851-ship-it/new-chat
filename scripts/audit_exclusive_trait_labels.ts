import {writeFileSync} from 'node:fs';
import {DEFAULT_ELVES,loadImportedElves} from '../src/data/defaultElvesLoaded';
import {effectDefinitionEntries} from '../src/battle/effectSources';
import {exclusiveTraitGlyph} from '../src/battle/exclusiveTraitPresentation';
import {GENERAL_TRAITS} from '../src/data/generalTraits';
import {TRAIT_CATEGORIES,TRAIT_CATEGORY_ORDER,TRAIT_TAXONOMY_MNEMONIC,type TraitCategoryId} from '../src/battle/traitTaxonomy';

await loadImportedElves();
const check=process.argv.includes('--check');

const rows=DEFAULT_ELVES.flatMap(elf=>effectDefinitionEntries(elf)
 .filter(e=>e.categoryId==='exclusive_ability')
 .map(entry=>{const name=String(entry.name||''),badge=String((entry as any).badgeChar||'');return {
  elfId:elf.id,elfName:elf.name,kind:entry.kind,name,nameCharacters:Array.from(name).length,
  configuredBadge:badge,badgeCharacters:Array.from(badge).length,displayGlyph:exclusiveTraitGlyph(entry as any,entry.sourceElf),
 };}));
const multiName=rows.filter(r=>r.nameCharacters>1),multiBadge=rows.filter(r=>r.badgeCharacters>1);

const otherKinds=DEFAULT_ELVES.flatMap(elf=>effectDefinitionEntries(elf)
 .filter(e=>e.categoryId&&e.categoryId!=='exclusive_ability')
 .map(e=>({elfId:elf.id,elfName:elf.name,categoryId:e.categoryId as TraitCategoryId,category:e.categoryId,kind:e.kind,name:e.name,description:e.description})));

/** 通用特性名稱被放進「特質」欄位（名稱層級）。 */
const possibleMisplacements=otherKinds.filter(e=>['exclusive_trait','gen2_trait','general_trait'].includes(e.category!)&&Object.hasOwn(GENERAL_TRAITS,e.name));

/** 顯示標籤與分類不符（例：kind 寫「特質」但欄位其實是通用特性）。幻化前綴不影響判定。 */
const labelMismatch=otherKinds
 .map(e=>({...e,label:String(e.kind||'').replace(/^幻化取得・/,'')}))
 .filter(e=>e.label!==TRAIT_CATEGORIES[e.categoryId]?.label);

/**
 * 文字層級：特質類條目的描述裡「指名」通用特性。
 * 只認明確寫法（【名稱】、「名稱」、通用特性：名稱、特性：名稱），
 * 避免把「忽略對手50%雙防值」這種動詞用法誤報成通用特性名稱。
 */
const generalTraitNames=Object.keys(GENERAL_TRAITS);
const namedTraitMention=(text:string,name:string)=>new RegExp(`【${name}】|「${name}」|通用特性[:：]\\s*${name}|特性[:：]\\s*${name}`).test(text);
const traitEntries=otherKinds.filter(e=>['exclusive_trait','gen2_trait','general_trait'].includes(e.category!));
const generalTraitMentionsInTraits=traitEntries
 .map(e=>({elfId:e.elfId,elfName:e.elfName,categoryId:e.categoryId,name:e.name,mentions:generalTraitNames.filter(t=>t!==e.name&&namedTraitMention(String(e.description||''),t))}))
 .filter(e=>e.mentions.length);
/** 只以字面出現（沒有【】／「」／冒號）的疑似動詞用法，供人工複核，不算誤放。 */
const verbOnlyHits=traitEntries
 .map(e=>({elfName:e.elfName,name:e.name,hits:generalTraitNames.filter(t=>t!==e.name&&String(e.description||'').includes(t)&&!namedTraitMention(String(e.description||''),t))}))
 .filter(e=>e.hits.length);

const out={
 schemaVersion:3,source:'current DEFAULT_ELVES + imported elves',scope:'只有專屬特性使用單字；所有特質保持完整名稱',
 mnemonic:TRAIT_TAXONOMY_MNEMONIC,
 categoryFields:Object.fromEntries(TRAIT_CATEGORY_ORDER.map(id=>[id,TRAIT_CATEGORIES[id].sourceField])),
 rows,multiName,multiBadge,otherKinds,possibleMisplacements,labelMismatch,generalTraitMentionsInTraits,verbOnlyHits,
};
writeFileSync('docs/audits/2026-12-03_exclusive_trait_labels.json',JSON.stringify(out,null,2)+'\n');

const md=['# 專屬特性代表字與分類盤點','',
 '只有專屬特性（魂印）使用一字代表；通用特性、通用特質、專屬特質與二代特質保留完整名稱。原登記名稱保留供查對與執行；描述不改。','',
 `> ${TRAIT_TAXONOMY_MNEMONIC}`,'',
 '## 判定用的資料欄位','',
 '| 分類 | 資料欄位 | 例子 |','|---|---|---|',
 ...TRAIT_CATEGORY_ORDER.map(id=>`| ${TRAIT_CATEGORIES[id].label} | \`${TRAIT_CATEGORIES[id].sourceField}\`${'sourceNote' in TRAIT_CATEGORIES[id]?`（${(TRAIT_CATEGORIES[id] as any).sourceNote}）`:''} | ${TRAIT_CATEGORIES[id].example} |`),'',
 '## 專屬特性代表字','',
 '| 精靈 | 類型 | 原名稱 | 原徽章設定 | 一字顯示 |','|---|---|---|---|---|',
 ...rows.map(r=>`| ${r.elfName} | ${r.kind} | ${r.name} | ${r.configuredBadge||'未另設'} | ${r.displayGlyph} |`),'',
 `共${rows.length}筆專屬特性；${multiName.length}筆多字原登記名稱；${multiBadge.length}筆明確設定的多字徽章。`,'',
 '## 其餘分類（不縮名）','',
 '| 精靈 | 分類 | 完整名稱 |','|---|---|---|',...otherKinds.map(r=>`| ${r.elfName} | ${r.kind} | ${r.name} |`),'',
 `通用特性名稱疑似誤放特質欄位：${possibleMisplacements.length}筆。此為精確名稱盤點，不代表所有描述語意均已自動驗證。`,
 `顯示標籤與分類不符：${labelMismatch.length}筆（kind 文字與 categoryId 對不上）。`,
 `特質類描述明確指名通用特性（【】／「」／冒號）：${generalTraitMentionsInTraits.length}筆。`,
 ...(generalTraitMentionsInTraits.length?['','| 精靈 | 分類 | 條目 | 描述中指名的通用特性 |','|---|---|---|---|',
  ...generalTraitMentionsInTraits.map(r=>`| ${r.elfName} | ${TRAIT_CATEGORIES[r.categoryId]?.label||r.categoryId} | ${r.name} | ${r.mentions.join('、')} |`)]:[]),
 `字面出現但沒有【】／「」／冒號（多為動詞用法，人工複核用，不算誤放）：${verbOnlyHits.length}筆。`,
 ...(verbOnlyHits.length?['','| 精靈 | 條目 | 字面出現的名稱 |','|---|---|---|',
  ...verbOnlyHits.map(r=>`| ${r.elfName} | ${r.name} | ${r.hits.join('、')} |`)]:[]),'',
 '已修正顯示上的混稱：HUD將通用特性稱作「特性」、通用特質稱作「特質」；詳細頁原先將異能通用特質僅標為「異能」。',
 '資料的alienTraits.generalTrait是歷史命名，實際歸通用特性；alienTraits.alienTrait才是異能通用特質。分類依欄位，不依名稱長短推定。'].join('\n')+'\n';
writeFileSync('docs/audits/2026-12-03_專屬特性多字盤點.md',md);

const summary={exclusiveAbilities:rows.length,multiName:multiName.length,multiBadge:multiBadge.length,otherKinds:otherKinds.length,
 possibleMisplacements:possibleMisplacements.length,labelMismatch:labelMismatch.length,
 generalTraitMentionsInTraits:generalTraitMentionsInTraits.length,verbOnlyHits:verbOnlyHits.length};
console.log(JSON.stringify(summary));
if(check&&(multiBadge.length||possibleMisplacements.length||labelMismatch.length)){
 console.error('分類稽核未通過：多字徽章、通用特性誤放特質、顯示標籤不符任一非零');
 process.exit(1);
}
