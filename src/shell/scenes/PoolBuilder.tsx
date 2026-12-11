import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Plus, Swords, X } from 'lucide-react';
import type { Elf } from '../../types';
import { ElfAvatar, TypeIcon } from '../../components/SeerImages';
import { createBattleInstance } from '../teamDraft';
import { peakId, type DraftSide } from '../peakDraft';
import { baseElfId, elfPoints, peakTeamIssues, type PeakRuleSet } from '../../battle/peakRuleSet';
import { evaluateElfStrength } from '../../utils/elfStrength';
// @ts-ignore 純樣式模組（由 Vite 處理）
const loadCss = () => { void import('../art/aegisPeakDraft.css').catch(() => {}); };

/** 大師／專家的候選池（6–30／20–30）：本局要帶的精靈。額外加入的精靈記在本機，下次沿用。 */
export const PEAK_POOL_KEY = 'seer_peak_pool_v1';
type Saved = Partial<Record<DraftSide, string[]>>;
const readSaved = (): Saved => { try { return JSON.parse(localStorage.getItem(PEAK_POOL_KEY) || '{}') || {}; } catch { return {}; } };
const writeSaved = (s: Saved) => { try { localStorage.setItem(PEAK_POOL_KEY, JSON.stringify(s)); } catch { /* 下次重選 */ } };

/** 依背包＋上次加入的精靈組出初始候選；對戰 AI 的一方自動補到下限（強度高者優先、不重複）。 */
export function initialPool(team: Elf[], library: Elf[], side: DraftSide, limits: { min: number; max: number }, ai: boolean, saved: Saved = readSaved()): Elf[] {
  const out: Elf[] = [], ids = new Set<string>();
  const push = (e: Elf) => { const id = baseElfId(e); if (ids.has(id) || out.length >= limits.max) return; ids.add(id); out.push(e); };
  team.forEach(push);
  for (const id of saved[side] ?? []) { const e = library.find(x => baseElfId(x) === id); if (e) push(createBattleInstance(e)); }
  if (ai && out.length < limits.min) for (const e of [...library].filter(e => !e.isExtra).sort((a, b) => evaluateElfStrength(b).score - evaluateElfStrength(a).score)) { if (out.length >= limits.min) break; push(createBattleInstance(e)); }
  return out;
}

export function PoolBuilder({ teams, library, rules, limits, mode, title, onBack, onDone }: {
  teams: Record<DraftSide, Elf[]>; library: Elf[]; rules: PeakRuleSet; limits: { min: number; max: number }; mode: string; title: string;
  onBack: () => void; onDone: (teams: Record<DraftSide, Elf[]>) => void;
}) {
  useEffect(loadCss, []);
  const ai = mode === 'PVE';
  const [pools, setPools] = useState<Record<DraftSide, Elf[]>>(() => ({ p1: initialPool(teams.p1, library, 'p1', limits, false), p2: initialPool(teams.p2, library, 'p2', limits, ai) }));
  const [side, setSide] = useState<DraftSide>('p1'), [query, setQuery] = useState('');
  const editable = (s: DraftSide) => s === 'p1' || !ai;
  const candidates = useMemo(() => {
    const ids = new Set(pools[side].map(baseElfId));
    return library.filter(e => !e.isExtra && !ids.has(baseElfId(e)) && (!query || e.name.includes(query.trim()))).slice(0, 60);
  }, [library, pools, side, query]);
  const add = (e: Elf) => setPools(p => p[side].length >= limits.max ? p : { ...p, [side]: [...p[side], createBattleInstance(e)] });
  const remove = (s: DraftSide, id: string) => setPools(p => ({ ...p, [s]: p[s].filter(e => peakId(e) !== id) }));
  const issues = (['p1', 'p2'] as const).flatMap(s => [
    ...(pools[s].length < limits.min || pools[s].length > limits.max ? [`${s.toUpperCase()} 候選 ${pools[s].length} 隻（需 ${limits.min}–${limits.max}）`] : []),
    ...peakTeamIssues(pools[s], rules).map(t => `${s.toUpperCase()} ${t}`),
  ]);
  const done = () => {
    const saved = readSaved();
    for (const s of ['p1', 'p2'] as const) if (editable(s)) { const own = new Set(teams[s].map(baseElfId)); saved[s] = pools[s].map(baseElfId).filter(id => !own.has(id)); }
    writeSaved(saved); onDone(pools);
  };
  return <section className="apd-root" data-pool-builder>
    <header className="apd-header"><button type="button" className="atr-icon" aria-label="返回編成" onClick={onBack}><ArrowLeft size={18} /></button>
      <div><small>{title} · 候選池</small><h1>選擇本局要帶的精靈（{limits.min}–{limits.max} 隻）</h1></div>
      <div className="apd-steps">{(['p1', 'p2'] as const).map(s => <span key={s} data-active={s === side} role="button" tabIndex={0} onClick={() => setSide(s)} onKeyDown={e => e.key === 'Enter' && setSide(s)}>{s.toUpperCase()}{s === 'p2' && ai ? ' · AI' : ''} {pools[s].length}</span>)}</div></header>
    {issues.length > 0 && <p role="alert" className="apd-error" data-pool-issues>{issues.join('；')}</p>}
    <p className="apd-help">背包的精靈已在池中；從右側加入更多精靈。{rules.usePoints ? `競技點只算之後選用的精靈（預算 ${rules.budget}）。` : ''}</p>
    <div className="apd-columns">
      <section className="apd-team" data-draft-side={side}><header><h2>{side.toUpperCase()} 候選</h2><b>{pools[side].length}/{limits.max}</b></header>
        <div className="apd-grid">{pools[side].map(e => <article className="apd-card" key={peakId(e)}>
          {editable(side) && <button type="button" className="apd-details" aria-label={`移出${e.name}`} onClick={() => remove(side, peakId(e))}><X size={11} /></button>}
          <div className="apd-select" style={{ cursor: 'default' }}><ElfAvatar elf={e} kind="head" className="apd-avatar" /><strong>{e.name}</strong><span><TypeIcon type={e.type} size={14} />{e.type}</span>{rules.usePoints && <i>{elfPoints(e, rules)} 點</i>}</div>
        </article>)}</div></section>
      <section className="apd-team"><header><h2>加入精靈</h2><input aria-label="搜尋精靈" placeholder="精靈名稱" value={query} onChange={e => setQuery(e.target.value)} style={{ background: '#0c2638', border: '1px solid #639ab644', padding: '4px 8px', borderRadius: 4, color: '#d7edf6' }} /></header>
        <div className="apd-grid">{candidates.map(e => <article className="apd-card" key={baseElfId(e)}>
          <button type="button" className="apd-select" disabled={!editable(side) || pools[side].length >= limits.max} aria-label={`加入${e.name}`} onClick={() => add(e)}>
            <ElfAvatar elf={e} kind="head" className="apd-avatar" /><strong>{e.name}</strong><span><TypeIcon type={e.type} size={14} />{e.type}</span><i><Plus size={12} />{rules.usePoints ? `${elfPoints(e, rules)} 點` : '加入'}</i></button>
        </article>)}</div></section>
    </div>
    <footer className="apd-footer"><span>候選池可每局調整，額外加入的精靈會記住</span><button type="button" disabled={issues.length > 0} onClick={done}><Swords size={18} />確認候選，進入選禁</button></footer>
  </section>;
}
