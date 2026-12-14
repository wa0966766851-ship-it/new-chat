import React from 'react';
import type { Elf } from '../types';
import { elfPoints, poolBadge, poolUsage, type PeakRuleSet, type PoolKind } from '../battle/peakRuleSet';
import { getElfDisplayRank } from '../utils/elfDisplayRank';

/** 限制池配色：禁止＝紅、限二＝琥珀、限三＝天藍。 */
export const POOL_KIND_CLASS: Record<PoolKind, string> = {
  banned: 'bg-rose-600/90 text-white border-rose-300/60',
  limit2: 'bg-amber-500/90 text-slate-950 border-amber-200/60',
  limit3: 'bg-sky-500/90 text-slate-950 border-sky-200/60',
};

/** 背包格內的限制池圖標；不在任何池子時不顯示。 */
export function PoolBadge({ elf, rules, over, className = '' }: { elf: Elf; rules: PeakRuleSet; over?: boolean; className?: string }) {
  const b = poolBadge(elf, rules); if (!b) return null;
  return <span data-pool-badge={b.group.kind} data-pool-group={b.group.id} title={b.title}
    className={`inline-flex items-center rounded border px-1 text-[10px] font-black leading-4 shrink-0 ${POOL_KIND_CLASS[b.group.kind]} ${over ? 'ring-2 ring-rose-400 animate-pulse' : ''} ${className}`}>{b.text}</span>;
}

/** 各池使用量：禁止池帶了就紅、限二／限三超過上限就紅。 */
export function PoolUsageBar({ team, rules, label }: { team: Elf[]; rules: PeakRuleSet; label?: string }) {
  // 只列出有攜帶的池＋禁止池（7 個池全列太擠）。
  const usage = poolUsage(team.filter(Boolean), rules).filter(u => u.count || u.group.kind === 'banned');
  if (!usage.length) return null;
  const bad = usage.some(u => u.over);
  return <div className="flex flex-wrap items-center gap-1 text-[11px]" data-pool-usage={bad ? 'over' : 'ok'} role="status" aria-label={`${label ?? ''}限制池${bad ? '超過' : '符合'}`}>
    {label && <span className="text-slate-400">{label}</span>}
    {usage.map(u => <span key={u.group.id} data-pool-usage-group={u.group.id} title={u.names.join('、') || '尚未攜帶'}
      className={`rounded px-1.5 py-0.5 border ${u.over ? 'border-rose-400 bg-rose-500/20 text-rose-200 font-bold' : u.count ? 'border-white/15 bg-white/5 text-slate-100' : 'border-white/10 text-slate-500'}`}>
      {u.group.name} {u.group.kind === 'banned' ? (u.count ? `✕${u.count}` : '0') : `${u.count}/${u.limit}`}</span>)}
    <span className={bad ? 'text-rose-300 font-bold' : 'text-emerald-300'}>{bad ? '超過限制' : '符合'}</span>
  </div>;
}

/** 等級色塊（命運之輪 S／A／B／C）。 */
export const RANK_CLASS: Record<string, string> = { S: 'bg-amber-400 text-amber-950', A: 'bg-purple-500 text-white', B: 'bg-blue-500 text-white', C: 'bg-slate-500 text-white' };
/** 倉庫／選擇精靈卡片：等級＋（套用時）限制池與競技點。 */
export function ElfTierTags({ elf, rules, className = '' }: { elf: Elf; rules?: PeakRuleSet; className?: string }) {
  const rank = getElfDisplayRank(elf), b = rules?.usePool ? poolBadge(elf, rules) : null;
  return <span className={`inline-flex items-center gap-0.5 shrink-0 ${className}`} data-elf-tier-tags>
    <span data-elf-rank={rank} title={`命運之輪等級 ${rank}`} className={`rounded px-1 text-[10px] font-black leading-4 ${RANK_CLASS[rank] ?? RANK_CLASS.C}`}>{rank}</span>
    {b && <span data-pool-badge={b.group.kind} title={b.title} className={`rounded border px-1 text-[10px] font-black leading-4 ${POOL_KIND_CLASS[b.group.kind]}`}>{b.text}</span>}
    {rules?.usePoints && <span data-elf-points title="競技點" className="rounded border border-amber-300/40 bg-amber-500/15 px-1 text-[10px] font-bold leading-4 text-amber-100">{elfPoints(elf, rules)}點</span>}
  </span>;
}

/** 隊伍中「超過所在池上限」的精靈（圖標閃紅）。 */
export function overPoolIds(team: Elf[], rules: PeakRuleSet): Set<string> {
  const bad = new Set(poolUsage(team.filter(Boolean), rules).filter(u => u.over).map(u => u.group.id)), out = new Set<string>();
  for (const e of team) { const b = e && poolBadge(e, rules); if (b && bad.has(b.group.id)) out.add(String(e.battleId || e.id)); }
  return out;
}
