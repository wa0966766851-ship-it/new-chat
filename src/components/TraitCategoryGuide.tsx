import React from 'react';
import {TRAIT_CATEGORIES,TRAIT_CATEGORY_ORDER,TRAIT_TAXONOMY_MNEMONIC} from '../battle/traitTaxonomy';
/**
 * 特性與特質怎麼分（2026-12-03）。
 * 除了顏色與說明，直接把「判定用的資料欄位」攤在畫面上 —— 只寫「特質」兩個字很容易被誤讀，
 * 實際要看的是 soulMark／trait／alienTraits.* 哪一個欄位有值。
 */
export function TraitCategoryGuide(){
 return <details className="rounded-xl border border-white/10 p-3 text-xs">
  <summary className="cursor-pointer text-slate-300">特性與特質怎麼分？</summary>
  <p className="mt-2 rounded-lg bg-white/5 px-2 py-1.5 text-slate-200" data-trait-mnemonic>{TRAIT_TAXONOMY_MNEMONIC}</p>
  <div className="mt-3 grid gap-2 sm:grid-cols-2">{TRAIT_CATEGORY_ORDER.map(id=>{const c=TRAIT_CATEGORIES[id];return <div key={id} className={`rounded-lg border p-2 ${c.color}`} data-trait-guide={id}>
   <strong>{c.label}</strong><p className="mt-1 text-slate-300">{c.description}</p>
   <p className="mt-1.5 text-[11px] text-slate-400"><span className="text-slate-500">資料欄位：</span><code className="rounded bg-black/30 px-1 py-0.5" data-trait-source-field>{c.sourceField}</code></p>
   {'sourceNote' in c && <p className="mt-1 text-[11px] text-amber-300/90" data-trait-source-note>{c.sourceNote}</p>}
   <p className="mt-1 text-[11px] text-slate-500">例：{c.example}</p>
  </div>;})}</div>
 </details>;
}
