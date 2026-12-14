import { RankedCard } from './RankedCard';
import React, { Suspense, lazy, useState } from 'react';
import { PoolUsageBar } from './PoolBadges';
const PeakPoolStudio = lazy(() => import('./PoolManager').then(m => ({ default: m.PeakPoolStudio })));
import type { Elf } from '../types';
import { DEFAULT_BUDGET, PEAK_PRESETS, withPreset, type PeakPreset, type PeakRuleSet } from '../battle/peakRuleSet';
import { readSeriesPref, writeSeriesPref, type BestOf } from '../battle/matchSession';

/** 巔峰規則：狂野／競技／自訂＋限制池（逐隻調整）。 */
export function PeakRulesPanel({ rules, onChange, elves, onPreset, readOnly, team, teams, format = 'peak_6v6', showSeries = true }: { rules: PeakRuleSet; onChange: (r: PeakRuleSet) => void; elves: Elf[]; onPreset?: (p: PeakPreset) => void; readOnly?: boolean; team?: Elf[]; teams?: { p1?: Elf[]; p2?: Elf[] }; format?: string; showSeries?: boolean }) {
  const [series, setSeries] = useState(readSeriesPref), [studio, setStudio] = useState<'pool' | 'points' | null>(null);
  const setBo = (bestOf: BestOf) => { const next = { ...series, bestOf }; setSeries(next); writeSeriesPref(next); };
  const presets: [PeakPreset, string, string][] = [
    ...(['wild', 'competitive', 'expert', 'master'] as const).filter(id => id !== 'expert' || format === 'peak_6v6').map(id => [id, PEAK_PRESETS[id].label, PEAK_PRESETS[id].detail] as [PeakPreset, string, string]),
    ['custom', '自訂', '自行設定'],
  ];
  return <div className="peak-rules space-y-2 text-[13px]" data-peak-rules={rules.preset}>
    <div className="flex flex-wrap items-center gap-2"><span className="text-slate-100">規則</span><div className="ios-segment">
      {presets.map(([id, label, tip]) => <button type="button" key={id} title={tip} disabled={readOnly} data-active={rules.preset === id} aria-pressed={rules.preset === id} onClick={() => { onChange(withPreset(rules, id)); onPreset?.(id); }}>{label}</button>)}
    </div></div>
    {showSeries && <div className="flex flex-wrap items-center gap-2"><span className="text-slate-100" title="系列賽：先贏過半者勝出">賽制</span><div className="ios-segment">
      {([1, 3, 5] as BestOf[]).map(n => <button type="button" key={n} data-active={series.bestOf === n} aria-pressed={series.bestOf === n} onClick={() => setBo(n)}>BO{n}</button>)}
    </div><label className="flex items-center gap-1" title="只限巔峰對戰 AI；結果計入段位"><input type="checkbox" checked={series.ranked} onChange={e => { const next = { ...series, ranked: e.target.checked }; setSeries(next); writeSeriesPref(next); }} /> 計入天梯</label></div>}
    {showSeries && series.ranked && <RankedCard compact format={format} preset={rules.preset} />}
    {rules.preset !== 'custom' && <p className="text-slate-400 text-[12px]">{PEAK_PRESETS[rules.preset].detail}</p>}
    {rules.usePoints && <div className="flex flex-wrap items-center gap-2"><label>競技點預算 <input type="number" min={0} max={300} disabled={readOnly} className="bg-slate-900 rounded px-2 py-1 w-20" value={rules.budget ?? DEFAULT_BUDGET} onChange={e => onChange({ ...rules, budget: Math.max(0, Math.min(300, Math.round(Number(e.target.value) || 0))) })} /></label><span className="text-slate-400 text-[12px]" title="預設依命運之輪等級：S 35／A 20／B 10／C 0">大師算出戰 6 隻、專家算選用 7 隻</span></div>}
    {rules.preset === 'custom' && <div className="flex flex-wrap gap-4">
      <label><input type="checkbox" disabled={readOnly} checked={rules.unique} onChange={e => onChange({ ...rules, unique: e.target.checked })} /> 不可重複</label>
      <label><input type="checkbox" disabled={readOnly} checked={rules.usePool} onChange={e => onChange({ ...rules, usePool: e.target.checked })} /> 限制池</label>
      <label><input type="checkbox" disabled={readOnly} checked={!!rules.usePoints} onChange={e => onChange(e.target.checked ? { ...rules, usePoints: true, budget: rules.budget ?? DEFAULT_BUDGET } : { ...rules, usePoints: undefined, budget: undefined })} /> 競技點</label>
    </div>}
    {(rules.usePool || rules.usePoints) && <div className="flex flex-wrap items-center gap-2" data-pool-entry>
      {rules.usePool && <button type="button" className="rounded border border-cyan-400/40 bg-cyan-500/10 px-2 py-1 text-cyan-100 hover:bg-cyan-500/20" onClick={() => setStudio('pool')} title="禁止池、限二 A／B／C、限三 A／B／C">管理限制池</button>}
      {rules.usePoints && <button type="button" className="rounded border border-amber-400/40 bg-amber-500/10 px-2 py-1 text-amber-100 hover:bg-amber-500/20" onClick={() => setStudio('points')} title="35／20／10／6／0 與自訂">管理競技點{Object.keys(rules.points ?? {}).length ? ` · 已調整 ${Object.keys(rules.points ?? {}).length}` : ''}</button>}
    </div>}
    {rules.usePool && team && team.length > 0 && <PoolUsageBar team={team} rules={rules} label="背包" />}
    {studio && <Suspense fallback={null}><PeakPoolStudio rules={rules} onChange={onChange} elves={elves} teams={teams ?? { p1: team }} initialTab={studio} readOnly={readOnly} onClose={() => setStudio(null)} /></Suspense>}
  </div>;
}
