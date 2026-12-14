import React from 'react';
import { Ban, Check, Fuel, Gem, Skull, Sparkles, X, Plus, Gauge } from 'lucide-react';
import BeanIcon from './BeanIcon';
import type { Elf } from '../../../types';
import { ElfAvatar } from '../../SeerImages';
import { ElfPicker } from '../../shared/ElfPicker';
import { getElfDisplayRank } from '../../../utils/elfDisplayRank';
import { VOYAGE_MAX_LEVEL, voyageLevelInfo, elfBaseId } from '../../../modes/interstellar/legacy/voyageLevels';
import { RECRUIT_DIAMOND_PRICE, START_TEAM_BUDGET, START_TEAM_MAX, startTeamCost, usableRecruit } from '../../../modes/interstellar/legacy/management';

/** 出航步驟條：01 裝備 → 02 航道 → 03 初始隊伍（在這頁啟航）。點已完成的步驟可回去。 */
export type VoyageStep = 1 | 2 | 3;
export function VoyageSteps({ step, onStep }: { step: VoyageStep; onStep: (s: VoyageStep) => void }) {
  const items = [['01', '出戰裝備'], ['02', '航道設定'], ['03', '初始隊伍']] as const;
  return <ol className="voyage-steps" aria-label="出航步驟">
    {items.map(([n, t], i) => { const idx = (i + 1) as VoyageStep, state = idx < step ? 'done' : idx === step ? 'now' : 'next';
      return <li key={n} data-step-state={state}>
        <button type="button" disabled={state !== 'done'} onClick={() => onStep(idx)} aria-current={state === 'now' ? 'step' : undefined}>
          <span className="voyage-step-no">{state === 'done' ? <Check size={14} /> : n}</span><span>{t}</span>
        </button>
      </li>; })}
  </ol>;
}

const LV_HUE = (lv: number) => `hsl(${190 - lv * 19} 85% ${58 - lv * 1.5}%)`;
/** 航道等級：11 格色階（青 → 紅），選中格展開說明。 */
export function VoyageLevelPicker({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const info = voyageLevelInfo(value);
  return <div className="voyage-level" data-testid="voyage-level">
    <div className="voyage-section-heading"><h2><Gauge size={18} />航道等級</h2><span>越深越強，經驗越多</span></div>
    <div className="voyage-level-track" role="radiogroup" aria-label="航道等級">
      {Array.from({ length: VOYAGE_MAX_LEVEL + 1 }, (_, lv) => <button key={lv} type="button" role="radio" aria-checked={lv === info.level} aria-label={`航道等級 ${lv}`}
        data-voyage-level={lv} className="voyage-level-cell" style={{ ['--lv' as any]: LV_HUE(lv) }} onClick={() => onChange(lv)}
        onKeyDown={e => { if (e.key === 'ArrowRight') onChange(Math.min(VOYAGE_MAX_LEVEL, info.level + 1)); if (e.key === 'ArrowLeft') onChange(Math.max(0, info.level - 1)); }}>
        <b>{lv}</b>{lv === info.level && <i />}
      </button>)}
    </div>
    <div className="voyage-level-card" style={{ ['--lv' as any]: LV_HUE(info.level) }}>
      <div className="voyage-level-badge"><small>LV</small><b>{info.level}</b></div>
      <div className="min-w-0">
        <div className="voyage-level-name">{info.name}航道<span>經驗 ×{info.exp.toFixed(1)}</span></div>
        <ul>{info.detail.map(d => <li key={d}>{d}</li>)}{info.level === 0 && <li>沒有額外加成</li>}</ul>
      </div>
    </div>
  </div>;
}

const RANK_BG: Record<string, string> = { S: '#f59e0b', A: '#a855f7', B: '#3b82f6', C: '#64748b' };
/** 禁用精靈：頭像格；點「＋」開啟挑選，點頭像取消。 */
export function VoyageBanPicker({ bans, pool, cap, onChange }: { bans: string[]; pool: Elf[]; cap: number; onChange: (ids: string[]) => void }) {
  const [open, setOpen] = React.useState(false);
  const byId = React.useMemo(() => new Map(pool.map(e => [elfBaseId(e), e])), [pool]);
  const candidates = React.useMemo(() => pool.filter(e => !e.isExtra && !bans.includes(elfBaseId(e))), [pool, bans]);
  React.useEffect(() => { if (!open) return; const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); }; window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k); }, [open]);
  return <div className="voyage-bans" data-testid="voyage-bans">
    <div className="voyage-section-heading" title="被禁用的精靈本局不會出現在招募與敵方；每 3 級航道多 1 個名額"><h2><Ban size={18} />禁用精靈</h2><span className="tabular-nums">{bans.length} / {cap}</span></div>
    <div className="voyage-ban-slots">
      {Array.from({ length: cap }, (_, i) => { const id = bans[i], e = id ? byId.get(id) : undefined;
        return id ? <button key={id} type="button" className="voyage-ban-slot" data-filled aria-label={`取消禁用 ${e?.name ?? id}`} title={`${e?.name ?? id}（點擊取消）`} onClick={() => onChange(bans.filter(x => x !== id))}>
          {e ? <ElfAvatar elf={e} kind="head" className="w-full h-full object-cover" /> : <span>{id}</span>}<i><X size={12} /></i><em>{e?.name ?? id}</em>
        </button> : <button key={`empty-${i}`} type="button" className="voyage-ban-slot" aria-label="新增禁用" onClick={() => setOpen(true)}><Plus size={18} /></button>; })}
    </div>
    {open && <div className="voyage-dialog-backdrop" onClick={() => setOpen(false)}>
      <section className="bt-panel voyage-dialog voyage-ban-dialog" role="dialog" aria-modal="true" aria-label="選擇禁用精靈" onClick={e => e.stopPropagation()}>
        <div className="voyage-section-heading"><h2>選擇禁用精靈<span className="tabular-nums">　{bans.length} / {cap}</span></h2><button type="button" className="bt-btn" onClick={() => setOpen(false)}>完成</button></div>
        <ElfPicker<Elf> variant="slate" elves={candidates} getKey={elfBaseId}
          onPick={e => { const next = [...bans, elfBaseId(e)]; onChange(next); if (next.length >= cap) setOpen(false); }}
          gridClassName="grid grid-cols-3 sm:grid-cols-5 lg:grid-cols-7 gap-2 max-h-[58vh] overflow-y-auto pr-1"
          itemClassName="voyage-ban-pick"
          renderItem={e => { const r = getElfDisplayRank(e); return <>
            <span className="voyage-ban-av"><ElfAvatar elf={e} kind="head" className="w-full h-full object-cover" /></span>
            <span className="voyage-ban-rank" style={{ background: RANK_BG[r] ?? RANK_BG.C }}>{r}</span>
            <span className="voyage-ban-name">{e.name}</span>
          </>; }} />
      </section>
    </div>}
  </div>;
}

/** 出航摘要：資源以圖示呈現。 */
export function VoyageSummary({ equip, start, level, modifiers, multiplier, bans }: { equip: string; start: { diamonds: number; beans: number; fuel: number; maxFuel: number }; level: number; modifiers: number; multiplier: number; bans: number }) {
  const info = voyageLevelInfo(level);
  const cells: [React.ReactNode, string, React.ReactNode][] = [
    [<Gem size={18} />, '鑽石', start.diamonds], [<BeanIcon size={20} />, '賽爾豆', start.beans], [<Fuel size={18} />, '燃料', `${start.fuel}/${start.maxFuel}`],
    [<Skull size={18} />, '首領加成', `×${info.boss.toFixed(2)}`], [<Ban size={18} />, '禁用', bans], [<Sparkles size={18} />, '經驗', `×${multiplier.toFixed(2)}`],
  ];
  return <div className="voyage-summary">
    <div className="voyage-summary-equip"><small>裝備</small><b>{equip}</b><span>航道 LV {info.level} · {info.name} · 挑戰 {modifiers} 項</span></div>
    <div className="voyage-summary-grid">{cells.map(([icon, label, v]) => <div key={label}><span className="voyage-summary-ic">{icon}</span><small>{label}</small><b className="tabular-nums">{v}</b></div>)}</div>
  </div>;
}

/**
 * 初始隊伍（2026-12-12）：開局不再隨機，自選最多 3 隻。點數＝鑽石招募價（C1／B2／A4／S8），總和 ≤ 6。
 * 例：3 隻 B、1 隻 A＋1 隻 B、6 隻 C 中選 3 隻……禁用的精靈不在名單內。
 */
export function VoyageStartTeam({ pool, bans, value, onChange }: { pool: Elf[]; bans: string[]; value: string[]; onChange: (ids: string[]) => void }) {
  const byId = React.useMemo(() => new Map(pool.map(e => [elfBaseId(e), e])), [pool]);
  const chosen = value.map(id => byId.get(id)).filter(Boolean) as Elf[];
  const used = startTeamCost(chosen), left = START_TEAM_BUDGET - used;
  const candidates = React.useMemo(() => pool.filter(e => !e.isExtra && usableRecruit(e) && !bans.includes(elfBaseId(e))), [pool, bans]);
  const why = (e: Elf) => value.includes(elfBaseId(e)) ? '已在隊伍' : value.length >= START_TEAM_MAX ? `最多 ${START_TEAM_MAX} 隻` : RECRUIT_DIAMOND_PRICE[getElfDisplayRank(e)] > left ? `點數不足（剩 ${left}）` : false;
  return <div className="voyage-start-team" data-testid="voyage-start-team">
    <div className="voyage-section-heading" title="點數＝鑽石招募價：C1／B2／A4／S8。開局後仍可用鑽石與招募令補人"><h2><Plus size={18} />初始隊伍</h2><span className="tabular-nums">{chosen.length} / {START_TEAM_MAX} 隻</span></div>
    <div className="voyage-start-top">
      <div className="voyage-start-slots">
        {Array.from({ length: START_TEAM_MAX }, (_, i) => { const e = chosen[i];
          return e ? <button key={elfBaseId(e)} type="button" className="voyage-start-slot" data-filled aria-label={`移除 ${e.name}`} title="點擊移除" onClick={() => onChange(value.filter(x => x !== elfBaseId(e)))}>
            <span className="voyage-start-av"><ElfAvatar elf={e} kind="head" className="w-full h-full object-cover" /></span>
            <span className="voyage-ban-rank" style={{ background: RANK_BG[getElfDisplayRank(e)] ?? RANK_BG.C }}>{getElfDisplayRank(e)}</span>
            <em>{e.name}</em><i><X size={12} /></i>
          </button> : <div key={`empty-${i}`} className="voyage-start-slot"><span>{i + 1}</span></div>; })}
      </div>
      <div className="voyage-start-budget" aria-label={`點數 ${used} / ${START_TEAM_BUDGET}`}>
        <small>點數</small>
        <div>{Array.from({ length: START_TEAM_BUDGET }, (_, i) => <i key={i} data-on={i < used} />)}</div>
        <b className="tabular-nums">{used} / {START_TEAM_BUDGET}</b>
        <span>C1 · B2 · A4 · S8</span>
      </div>
    </div>
    <ElfPicker<Elf> variant="slate" elves={candidates} getKey={elfBaseId} isDisabled={why}
      onPick={e => { if (!why(e)) onChange([...value, elfBaseId(e)]); }}
      gridClassName="voyage-start-grid"
      itemClassName="voyage-ban-pick"
      renderItem={e => { const r = getElfDisplayRank(e); return <>
        <span className="voyage-ban-av"><ElfAvatar elf={e} kind="head" className="w-full h-full object-cover" /></span>
        <span className="voyage-ban-rank" style={{ background: RANK_BG[r] ?? RANK_BG.C }}>{r}</span>
        <span className="voyage-start-cost">{RECRUIT_DIAMOND_PRICE[r]}</span>
        <span className="voyage-ban-name">{e.name}</span>
      </>; }} />
  </div>;
}
