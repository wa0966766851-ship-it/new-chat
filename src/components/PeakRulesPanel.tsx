import React, { useMemo, useState } from 'react';
import type { Elf } from '../types';
import { DEFAULT_BUDGET, PEAK_PRESETS, POOL_LABEL, POOL_TIERS, baseElfId, defaultElfPoints, defaultPoolTier, elfPoints, poolTierOf, withPreset, type PeakPreset, type PeakRuleSet, type PoolTier } from '../battle/peakRuleSet';
import { readSeriesPref, writeSeriesPref, type BestOf } from '../battle/matchSession';

/** 巔峰規則：狂野／競技／自訂＋限制池（逐隻調整）。 */
export function PeakRulesPanel({ rules, onChange, elves, onPreset, readOnly, format = 'peak_6v6', showSeries = true }: { rules: PeakRuleSet; onChange: (r: PeakRuleSet) => void; elves: Elf[]; onPreset?: (p: PeakPreset) => void; readOnly?: boolean; format?: string; showSeries?: boolean }) {
  const [query, setQuery] = useState(''), [series, setSeries] = useState(readSeriesPref);
  const setBo = (bestOf: BestOf) => { const next = { ...series, bestOf }; setSeries(next); writeSeriesPref(next); };
  const setPoints = (e: Elf, v: number) => { const points = { ...(rules.points ?? {}) }; if (v === defaultElfPoints(e)) delete points[baseElfId(e)]; else points[baseElfId(e)] = Math.max(0, Math.min(100, Math.round(v))); onChange({ ...rules, points }); };
  const list = useMemo(() => {
    const seen = new Set<string>();
    return elves.filter(e => e && !e.isExtra && !seen.has(baseElfId(e)) && seen.add(baseElfId(e)));
  }, [elves]);
  const shown = list.filter(e => !query || e.name.includes(query));
  const setTier = (e: Elf, t: PoolTier) => {
    const pool = { ...rules.pool };
    if (t === defaultPoolTier(e)) delete pool[baseElfId(e)]; else pool[baseElfId(e)] = t;
    onChange({ ...rules, pool });
  };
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
    {rules.preset !== 'custom' && <p className="text-slate-400 text-[12px]">{PEAK_PRESETS[rules.preset].detail}</p>}
    {rules.usePoints && <div className="flex flex-wrap items-center gap-2"><label>競技點預算 <input type="number" min={0} max={300} disabled={readOnly} className="bg-slate-900 rounded px-2 py-1 w-20" value={rules.budget ?? DEFAULT_BUDGET} onChange={e => onChange({ ...rules, budget: Math.max(0, Math.min(300, Math.round(Number(e.target.value) || 0))) })} /></label><span className="text-slate-400 text-[12px]" title="預設依命運之輪等級：S 35／A 20／B 10／C 0">大師算出戰 6 隻、專家算選用 7 隻</span></div>}
    {rules.preset === 'custom' && <div className="flex flex-wrap gap-4">
      <label><input type="checkbox" disabled={readOnly} checked={rules.unique} onChange={e => onChange({ ...rules, unique: e.target.checked })} /> 不可重複</label>
      <label><input type="checkbox" disabled={readOnly} checked={rules.usePool} onChange={e => onChange({ ...rules, usePool: e.target.checked })} /> 限制池</label>
      <label><input type="checkbox" disabled={readOnly} checked={!!rules.usePoints} onChange={e => onChange(e.target.checked ? { ...rules, usePoints: true, budget: rules.budget ?? DEFAULT_BUDGET } : { ...rules, usePoints: undefined, budget: undefined })} /> 競技點</label>
    </div>}
    {rules.usePool && <details><summary className="cursor-pointer text-cyan-200" title="預設：S 級＝限制、A 級＝准限制">限制池 · 已調整 {Object.keys(rules.pool).length} 隻</summary>
      <div className="flex gap-2 py-2"><input aria-label="搜尋限制池" className="bg-slate-900 rounded px-2 py-1 flex-1" placeholder="精靈名稱" value={query} onChange={e => setQuery(e.target.value)} />
        {!readOnly && <button type="button" onClick={() => onChange({ ...rules, pool: {} })}>恢復預設</button>}</div>
      <div className="grid gap-1 max-h-64 overflow-auto" aria-label="限制池清單">{shown.map(e => <label key={baseElfId(e)} className="flex items-center justify-between gap-2"><span>{e.name}</span>
        <select aria-label={`${e.name} 限制池`} disabled={readOnly} value={poolTierOf(e, rules)} onChange={ev => setTier(e, ev.target.value as PoolTier)}>{POOL_TIERS.map(t => <option key={t} value={t}>{POOL_LABEL[t]}</option>)}</select></label>)}</div>
    </details>}
    {rules.usePoints && <details><summary className="cursor-pointer text-cyan-200" title="預設依命運之輪等級：S 35／A 20／B 10／C 0">競技點 · 已調整 {Object.keys(rules.points ?? {}).length} 隻</summary>
      <div className="flex gap-2 py-2"><input aria-label="搜尋競技點" className="bg-slate-900 rounded px-2 py-1 flex-1" placeholder="精靈名稱" value={query} onChange={e => setQuery(e.target.value)} />
        {!readOnly && <button type="button" onClick={() => onChange({ ...rules, points: undefined })}>恢復預設</button>}</div>
      <div className="grid gap-1 max-h-64 overflow-auto" aria-label="競技點清單">{shown.map(e => <label key={baseElfId(e)} className="flex items-center justify-between gap-2"><span>{e.name}</span>
        <input type="number" min={0} max={100} aria-label={`${e.name} 競技點`} disabled={readOnly} className="bg-slate-900 rounded px-2 py-1 w-16" value={elfPoints(e, rules)} onChange={ev => setPoints(e, Number(ev.target.value))} /></label>)}</div>
    </details>}
  </div>;
}
