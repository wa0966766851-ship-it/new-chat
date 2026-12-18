import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Crown, ShieldCheck, ShieldOff, Swords, Undo2 } from 'lucide-react';
import type { Elf } from '../../types';
import { ElfAvatar, TypeIcon } from '../../components/SeerImages';
import { ElfCardSheet } from '../art/ElfCardSheet';
import { peakId, type DraftSide, type PeakSelection } from '../peakDraft';
import * as X from '../../battle/expertDraft';
import { evaluateElfStrength } from '../../utils/elfStrength';
import { DEFAULT_BUDGET, elfPoints, type PeakRuleSet } from '../../battle/peakRuleSet';
import { useAIName } from '../../components/AIIdentity';
// @ts-ignore 純樣式模組（由 Vite 處理）
const loadCss = () => { void import('../art/aegisPeakDraft.css').catch(() => {}); };

const STEPS = [...X.FIRST_BANS.map((b, i) => ({ key: `ban1-${i}`, label: `${b.side.toUpperCase()} 禁 ${b.count}` })), { key: 'pick', label: '選 7' }, ...X.SECOND_BANS.map((b, i) => ({ key: `ban2-${i}`, label: `${b.side.toUpperCase()} 禁 1` })), { key: 'starter', label: '首發' }];
const stepKey = (d: X.ExpertDraft) => (d.phase === 'ban1' ? `ban1-${d.step}` : d.phase === 'ban2' ? `ban2-${d.step}` : d.phase);

/** 專家模式選禁畫面（沿用巔峰選禁的版面與樣式）。完成後交給 onLaunch（與巔峰相同的開戰流程）。 */
export function ExpertDraftView({ mode, teams, rules, onBack, onLaunch }: { mode: string; teams: Record<DraftSide, Elf[]>; rules?: PeakRuleSet; onBack: () => void; onLaunch: (draft: PeakSelection, teams: Record<DraftSide, Elf[]>, count: number) => void }) {
  const aiLabel = useAIName();
  useEffect(loadCss, []);
  const ai = mode === 'PVE';
  const byId = useMemo(() => Object.fromEntries((['p1', 'p2'] as const).map(s => [s, Object.fromEntries(teams[s].map(e => [peakId(e), e]))])) as Record<DraftSide, Record<string, Elf>>, [teams]);
  const pools = useMemo(() => ({ p1: [...new Set(teams.p1.map(peakId))].slice(0, X.EXPERT_POOL_MAX), p2: [...new Set(teams.p2.map(peakId))].slice(0, X.EXPERT_POOL_MAX) }), [teams]);
  const poolError = X.expertPoolIssue(pools.p1) ? `P1 ${X.expertPoolIssue(pools.p1)}` : X.expertPoolIssue(pools.p2) ? `P2 ${X.expertPoolIssue(pools.p2)}` : '';
  const [draft, setDraft] = useState<X.ExpertDraft | null>(() => (poolError ? null : X.createExpertDraft(pools)));
  const [profile, setProfile] = useState<Elf>(), [error, setError] = useState('');
  const score = (owner: DraftSide, id: string) => { const e = byId[owner][id]; return e ? evaluateElfStrength(e).score : 0; };
  // 專家點數制：選用的 7 隻競技點合計 ≤ 預算（依命運之輪等級，見 peakRuleSet）。
  const points = rules?.usePoints ? { cost: (owner: DraftSide, id: string) => { const e = byId[owner][id]; return e ? elfPoints(e, rules) : 0; }, budget: rules.budget ?? DEFAULT_BUDGET } : undefined;
  const overBudget = (d: X.ExpertDraft, s: DraftSide) => !!points && X.pickCost(d, s, points.cost) > points.budget;
  // 對戰 AI：輪到 P2（或雙方同時）就自動完成 P2 的部分
  useEffect(() => {
    if (!ai || !draft) return;
    const t = X.currentTurn(draft); if (!t) return;
    if (t.actor === 'p2' || t.actor === 'both') {
      const next = X.expertAiAct(draft, 'p2', score, points);
      if (next !== draft) { setDraft(next); return; }
      if (t.actor === 'p2' && X.canAdvance(next)) setDraft(X.expertAdvance(next));
    }
  }, [draft, ai]);
  if (!draft) return <section className="apd-root" data-expert-draft><header className="apd-header"><button type="button" className="atr-icon" aria-label="返回編成" onClick={onBack}><ArrowLeft size={18} /></button><div><small>巔峰 · 專家</small><h1>候選不足</h1></div></header><p role="alert" className="apd-error">{poolError}。專家模式需要 {X.EXPERT_POOL_MIN}–{X.EXPERT_POOL_MAX} 隻候選，請返回編成。</p></section>;
  const turn = X.currentTurn(draft);
  const actorLabel = turn?.actor === 'both' ? '雙方' : turn?.actor === 'p2' && ai ? aiLabel : turn?.actor.toUpperCase();
  const title = draft.phase === 'ban1' || draft.phase === 'ban2' ? `${actorLabel} 禁用對手 ${turn!.need} 隻` : draft.phase === 'pick' ? '選擇 7 隻並排序（3 號位為防護位）' : draft.phase === 'starter' ? '指定首發' : '完成';
  const confirm = () => {
    if (draft.phase === 'starter') {
      const sel: PeakSelection = { phase: 'pick', banned: { p1: [...draft.banned.p1, ...draft.lateBanned.p1], p2: [...draft.banned.p2, ...draft.lateBanned.p2] }, picked: { p1: X.finalTeam(draft, 'p1'), p2: X.finalTeam(draft, 'p2') }, starters: draft.starters };
      try { onLaunch(sel, teams, 6); } catch (e) { setError((e as Error).message); }
      return;
    }
    setDraft(X.expertAdvance(draft));
  };
  const actorFor = (owner: DraftSide): DraftSide => (draft.phase === 'ban1' || draft.phase === 'ban2' ? (owner === 'p1' ? 'p2' : 'p1') : owner);
  const canAct = (owner: DraftSide) => { const a = actorFor(owner); return !!turn && (turn.actor === a || turn.actor === 'both') && !(ai && a === 'p2'); };
  const column = (side: DraftSide) => {
    const ids = draft.phase === 'ban2' || draft.phase === 'starter' ? draft.picks[side] : draft.pools[side];
    const status = draft.phase === 'pick' ? `已選 ${draft.picks[side].length}/7${points ? ` · ${X.pickCost(draft, side, points.cost)}/${points.budget} 點` : ''}` : draft.phase === 'ban1' ? `被禁 ${draft.banned[side].length}/3` : draft.phase === 'ban2' ? `被禁 ${draft.lateBanned[side].length}/1` : `出戰 ${X.finalTeam(draft, side).length}`;
    return <section className="apd-team" key={side} data-draft-side={side}>
      <header><h2>{side.toUpperCase()}{side === 'p2' && ai ? ' · AI' : ''}</h2><b>{status}</b></header>
      {draft.phase === 'pick' && <ol className="apd-equipment" aria-label={`${side.toUpperCase()} 選用順序`}>{draft.picks[side].map((id, i) => <li key={id} style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 11, padding: '3px 6px', border: '1px solid #639ab644', borderRadius: '2px 7px 2px 2px', background: i === X.EXPERT_PROTECTED_SLOT ? '#123a2e' : '#0c2638' }}>
        {canAct(side) && <button type="button" aria-label={`${byId[side][id]?.name} 前移`} disabled={i === 0} onClick={() => setDraft(X.expertMove(draft, side, id, i - 1))}><ChevronLeft size={12} /></button>}
        {i + 1}.{byId[side][id]?.name}{i === X.EXPERT_PROTECTED_SLOT && <ShieldCheck size={12} aria-label="防護位" />}
        {canAct(side) && <button type="button" aria-label={`${byId[side][id]?.name} 後移`} disabled={i === draft.picks[side].length - 1} onClick={() => setDraft(X.expertMove(draft, side, id, i + 1))}><ChevronRight size={12} /></button>}
      </li>)}</ol>}
      <div className="apd-grid">{ids.map((id, index) => {
        const elf = byId[side][id]; if (!elf) return null;
        const banned = draft.banned[side].includes(id) || draft.lateBanned[side].includes(id);
        const picked = draft.picks[side].includes(id), slot = draft.picks[side].indexOf(id), guarded = (draft.phase === 'ban2') && slot === X.EXPERT_PROTECTED_SLOT;
        const selected = draft.phase === 'starter' ? draft.starters[side] === id : draft.phase === 'pick' ? picked : banned;
        const hiddenPick = ai && side === 'p2' && draft.phase === 'pick';
        return <article className="apd-card" key={id} data-banned={banned || undefined} data-selected={(!hiddenPick && selected) || undefined}>
          <span className="apd-position">{draft.phase === 'ban2' || draft.phase === 'starter' ? `${slot + 1}號` : String(index + 1).padStart(2, '0')}</span>
          <button type="button" className="apd-details" aria-label={`查看${elf.name}`} onClick={() => setProfile(elf)}>詳</button>
          <button type="button" className="apd-select" disabled={!canAct(side) || guarded || (draft.phase !== 'ban1' && draft.phase !== 'ban2' && banned)} aria-pressed={selected}
            aria-label={`${draft.phase.startsWith('ban') ? '禁用' : draft.phase === 'starter' ? '首發' : '選用'} ${side.toUpperCase()} ${elf.name}`}
            onClick={() => setDraft(X.expertToggle(draft, actorFor(side), side, id))}>
            <ElfAvatar elf={elf} kind="head" className="apd-avatar" /><strong>{elf.name}</strong><span><TypeIcon type={elf.type} size={14} />{elf.type}{points && draft.phase === 'pick' ? ` · ${points.cost(side, id)}點` : ''}</span>
            {banned ? <i><ShieldOff size={13} />禁用</i> : guarded ? <i><ShieldCheck size={13} />防護位</i> : draft.phase === 'starter' && selected ? <i><Crown size={13} />首發</i> : selected && !hiddenPick && <i>已選</i>}
          </button>
        </article>;
      })}</div>
    </section>;
  };
  return <section className="apd-root" data-expert-draft data-phase={draft.phase}>
    <header className="apd-header"><button type="button" className="atr-icon" aria-label="返回編成" onClick={onBack}><ArrowLeft size={18} /></button>
      <div><small>巔峰 · 專家 · 6對6</small><h1>{title}</h1></div>
      <div className="apd-steps" aria-label="選禁流程">{STEPS.map(s => <span key={s.key} data-active={s.key === stepKey(draft)}>{s.label}</span>)}</div></header>
    {error && <p role="alert" className="apd-error">{error}</p>}
    <p className="apd-help">{draft.phase === 'pick' ? '點卡片選用；用順序列的箭頭調整位置，3 號位不會被第二輪禁用。' : draft.phase === 'starter' ? '從剩下的 6 隻點選首發。' : '點對手卡片禁用；可撤回本步。'}</p>
    <div className="apd-columns">{column('p1')}{column('p2')}</div>
    <footer className="apd-footer"><span>{turn ? `${actorLabel}：${turn.done}/${turn.need}` : ''}</span>
      <div style={{ display: 'flex', gap: 8 }}>
        {(draft.phase === 'ban1' || draft.phase === 'ban2') && turn && turn.actor !== 'both' && <button type="button" disabled={turn.done === 0 || (ai && turn.actor === 'p2')} onClick={() => setDraft(X.expertUndo(draft, turn.actor as DraftSide))}><Undo2 size={16} />撤回</button>}
        {draft.phase === 'pick' && (overBudget(draft, 'p1') || overBudget(draft, 'p2')) && <span role="alert" style={{ color: '#fecaca' }}>超出競技點預算</span>}
        <button type="button" disabled={!X.canAdvance(draft) || (draft.phase === 'pick' && (overBudget(draft, 'p1') || overBudget(draft, 'p2')))} onClick={confirm}><Swords size={18} />{draft.phase === 'starter' ? '確認陣容，進入對戰' : '確認'}</button>
      </div></footer>
    {profile && <ElfCardSheet elf={profile} onClose={() => setProfile(undefined)} />}
  </section>;
}
