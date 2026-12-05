import React from 'react';
import { baseElfCatalog } from '../../data/defaultElfSeedsSource';

/** 原始內建基底清單（2026-12-05 效能）：完整種子原碼約 90 kB，只在展開這一區時才載入。 */
const BASE_ELVES = baseElfCatalog();
export default function BaseElfCatalogList() {
  return <>
    <p className="mt-2 text-[11px] text-slate-400" data-base-elf-count={BASE_ELVES.length}>共 {BASE_ELVES.length} 隻。即內建基底（SEED_ELVES），在玩家覆寫、刪除隱藏與封裝校正之前；提供預設值與舊存檔校正，不能出戰也不進存檔。</p>
    <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-2">
      {BASE_ELVES.map(base => <div key={base.key} data-base-elf={base.id} className="rounded-lg border border-white/10 bg-white/[0.02] p-2 text-xs">
        <div className="font-semibold text-slate-200">{base.name} <span className="text-slate-500">#{base.id}・{base.type}</span></div>
        <div className="text-slate-400 mt-1">技能：{base.skillNames.length ? base.skillNames.join('、') : '—'}</div>
        <div className="text-slate-500 mt-0.5">魂印 {base.hasSoulMark ? '有' : '無'}・種族 {Object.values(base.baseStats).reduce((a, b) => a + b, 0)}</div>
      </div>)}
    </div>
  </>;
}
