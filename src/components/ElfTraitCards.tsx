import React,{useState} from "react";
import type { Elf } from "../types";
import { EffectDescription } from './EffectDescription';
import { EffectBlockToggle } from './EffectBlockToggle';
import { effectDefinitionEntries } from '../battle/effectSources';
import {exclusiveTraitGlyph} from '../battle/exclusiveTraitPresentation';
import {TRAIT_CATEGORIES,TRAIT_CATEGORY_ORDER,type TraitCategoryId} from '../battle/traitTaxonomy';
import {TraitCategoryGuide} from './TraitCategoryGuide';

/** 五類來源各自標示；只有可配置的通用特性可由介紹頁選擇隱藏。 */
export function getElfTraitEntries(elf: Elf, { includeConfigurable = true } = {}) {
  return effectDefinitionEntries(elf).filter(entry => includeConfigurable || !entry.configurable);
}

export function ElfTraitCards({ elf }: { elf: Elf }) {
  const entries = getElfTraitEntries(elf);
  const [filter,setFilter]=useState<TraitCategoryId|'all'>('all');
  const visible=filter==='all'?entries:entries.filter(e=>e.categoryId===filter);
  return <section className="space-y-3" aria-label="特性與特質">
    <TraitCategoryGuide/>
    <div role="group" aria-label="特性與特質分類" className="flex flex-wrap gap-2">
      <button type="button" aria-pressed={filter==='all'} onClick={()=>setFilter('all')} className="rounded-lg border border-white/20 px-2 py-1 text-xs text-slate-200">全部（{entries.length}）</button>
      {TRAIT_CATEGORY_ORDER.map(id=>{const n=entries.filter(e=>e.categoryId===id).length;return <button type="button" key={id} disabled={!n} aria-pressed={filter===id} onClick={()=>setFilter(id)} className={`rounded-lg border px-2 py-1 text-xs disabled:opacity-40 ${TRAIT_CATEGORIES[id].color}`}>{TRAIT_CATEGORIES[id].label}（{n}）</button>;})}
    </div>
    {visible.length ? visible.map((entry, i) => <details key={`${entry.kind}-${entry.name}`} data-trait-category={entry.categoryId} className="ios-card p-4" open={i === 0}>
      <summary className="cursor-pointer text-[15px] font-semibold text-blue-200 leading-6">
        <span className={`inline-block rounded border px-2 py-0.5 text-xs font-normal mr-2 ${entry.categoryId?TRAIT_CATEGORIES[entry.categoryId].color:'text-slate-400 border-white/10'}`}>{entry.kind}</span><span title={entry.soul?`原登記名稱：${entry.name}`:undefined}>{entry.soul?exclusiveTraitGlyph(entry,entry.sourceElf):entry.name}</span>
      </summary>
      {entry.displayOnly ? <EffectDescription description={entry.description} className="text-sm leading-7 text-slate-200" /> : <EffectBlockToggle {...(entry.soul ? { elf: entry.sourceElf } : { trait: entry })}><EffectDescription definition={entry.soul?entry.sourceElf.soulMark:undefined} description={entry.description || "尚無描述"} className="text-sm leading-7 text-slate-200" /></EffectBlockToggle>}
    </details>) : <p className="text-sm text-slate-400">此分類尚無已登記的效果。</p>}
  </section>;
}
