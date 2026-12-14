import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Elf } from '../types';
import { ElfAvatar, ImageLoadingContext } from './SeerImages';
import { getElfDisplayRank } from '../utils/elfDisplayRank';
import {
  DEFAULT_BUDGET, POINT_TIERS, POOL_LIMIT, PEAK_PRESETS, baseElfId, decodePoolCode, elfPoints, encodePoolCode, poolGroupOf, poolGroups, poolShort, poolUsage,
  setElvesPoints, setElvesPool, splitPools, BANNED_DEFAULT, teamPoints, type PeakRuleSet, type PoolGroup,
} from '../battle/peakRuleSet';
import { X, Search, Share2, RotateCcw, Check, MousePointerClick, Wand2 } from 'lucide-react';

/**
 * 限制池與競技點管理介面（2026-12-06）：全螢幕、圖像化、分級表（tier list）式操作。
 * - 限制池：禁止池、限二 A／B／C、限三 A／B／C、不限，每列一個池；競技點：35／20／10／6／0 與自訂。
 * - 操作：點精靈選取（可多選）→ 點列首移入；或直接拖曳（拖已選的精靈會一起移動）。
 * - 右側即時檢查 P1／P2 背包：各池攜帶數／上限、競技點總和／預算。
 * 參考 tier list 編輯器的版面：左側色塊標示等級，精靈頭像磚可拖曳；分享碼可匯出／匯入整份設定。
 */
const CSS = `.pps{position:fixed;inset:0;z-index:10050;display:flex;flex-direction:column;color:#eef5ff;font-size:13px;
 --cut:polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px);--gold:#ffd27a;--line:rgba(130,196,255,.55);
 background:radial-gradient(70% 55% at 80% 0,rgba(60,130,230,.28),transparent 60%),linear-gradient(180deg,#0a1f45,#06132e 55%,#040c20)}
.pps header{display:flex;flex-wrap:wrap;align-items:center;gap:10px;padding:8px 16px;border-bottom:1px solid var(--line);background:linear-gradient(180deg,rgba(20,52,108,.9),rgba(8,22,52,.92))}
.pps header h2{position:relative;font-size:17px;font-weight:900;margin:0 6px 0 0;padding-left:18px;letter-spacing:.12em;text-shadow:0 2px 0 #1a4c9e}
.pps header h2::before{content:"";position:absolute;left:2px;top:50%;width:9px;height:9px;margin-top:-5px;background:var(--gold);transform:rotate(45deg);box-shadow:0 0 8px #ffd27a99}
.pps-tabs{display:flex;gap:2px}
.pps-tabs button{padding:5px 18px;font-weight:900;letter-spacing:.1em;color:#b9cbe6;background:rgba(4,14,36,.6);clip-path:polygon(10px 0,100% 0,calc(100% - 10px) 100%,0 100%)}
.pps-tabs button[aria-pressed=true]{background:linear-gradient(180deg,#6fb6ff,#2a6fd0 55%,#1a4c9e);color:#fff;text-shadow:0 1px 2px #0008}
.pps-btn{display:inline-flex;align-items:center;gap:4px;padding:5px 11px;border:1px solid var(--line);background:rgba(4,14,36,.6);color:#dbe9fb;white-space:nowrap;clip-path:var(--cut)}
.pps-btn:hover{border-color:var(--gold);filter:brightness(1.15)}
.pps-btn[data-on=true]{background:linear-gradient(180deg,#4f9be8,#1b4f9a);color:#fff;border-color:#bfe4ff}
.pps-btn.pps-cmd{background:linear-gradient(180deg,#6fb6ff,#2a6fd0 55%,#1a4c9e);border:1px solid rgba(190,228,255,.85);color:#fff;font-weight:900;letter-spacing:.08em}
.pps-tool{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 16px;border-bottom:1px solid rgba(130,196,255,.22)}
.pps-search{display:flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid var(--line);background:rgba(4,14,36,.7);min-width:12rem;clip-path:var(--cut)}
.pps-search input{background:transparent;outline:none;width:100%}
.pps-main{flex:1;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) 280px}
.pps-rows{overflow:auto;padding:8px 14px 30px}
.pps-row{position:relative;display:grid;grid-template-columns:132px minmax(0,1fr);min-height:76px;margin-bottom:5px;background:linear-gradient(90deg,rgba(20,52,108,.55),rgba(8,22,52,.5));border:1px solid rgba(130,196,255,.25);clip-path:polygon(0 0,100% 0,100% calc(100% - 10px),calc(100% - 10px) 100%,0 100%)}
.pps-row[data-over=true]{border-color:#f43f5e;background:linear-gradient(90deg,rgba(120,20,40,.45),rgba(8,22,52,.5))}
.pps-row[data-target=true]{border-color:var(--gold);background:linear-gradient(90deg,rgba(60,110,200,.55),rgba(20,52,108,.5))}
.pps-label{position:relative;display:grid;grid-template-columns:30px 1fr;grid-template-rows:auto auto;align-content:center;column-gap:8px;padding:6px 22px 6px 10px;text-align:left;color:#fff;cursor:pointer;clip-path:polygon(0 0,100% 0,calc(100% - 16px) 100%,0 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.25)}
.pps-label:hover{filter:brightness(1.15)}
.pps-label b{grid-row:1/3;align-self:center;display:grid;place-items:center;width:28px;height:28px;font-size:11px;font-weight:900;line-height:1;background:rgba(0,0,0,.35);border:1px solid rgba(255,255,255,.55);clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.pps-label span{font-size:13px;font-weight:900;letter-spacing:.06em;text-shadow:0 1px 2px #0009}
.pps-label small{font-size:10px;opacity:.88;white-space:nowrap}
.pps-tiles{display:flex;flex-wrap:wrap;align-content:flex-start;gap:5px;padding:6px}
.pps-empty{align-self:center;color:#7f9cc0;font-size:12px}
.pps-tile{position:relative;width:66px;display:flex;flex-direction:column;align-items:center;gap:1px;padding:5px 2px 3px;background:linear-gradient(180deg,rgba(52,110,196,.85),rgba(22,58,122,.88) 50%,rgba(10,30,70,.92));cursor:grab;user-select:none;clip-path:var(--cut);box-shadow:inset 0 0 0 1px rgba(150,210,255,.45)}
.pps-tile:hover{filter:brightness(1.18)}
.pps-tile[data-sel=true]{background:linear-gradient(180deg,rgba(92,160,255,.98),rgba(30,80,170,.97));box-shadow:inset 0 0 0 2px var(--gold),0 0 12px #ffd27a88}
.pps-tile .av{width:44px;height:44px;overflow:hidden;background:#06121b;clip-path:polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)}
.pps-tile .av img{width:100%;height:100%;object-fit:cover}
.pps-tile .nm{width:100%;font-size:10px;font-weight:700;line-height:1.2;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 1px 2px #000a}
.pps-rank{position:absolute;left:3px;top:3px;display:grid;place-items:center;width:17px;height:17px;font-size:9.5px;font-weight:900;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.pps-tag{position:absolute;right:2px;top:2px;padding:0 4px;font-size:9.5px;font-weight:900;line-height:14px;background:rgba(4,14,36,.85);color:#fff;clip-path:polygon(4px 0,100% 0,calc(100% - 4px) 100%,0 100%)}
.pps-team{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);padding:0 5px;font-size:9px;font-weight:800;line-height:13px;background:var(--gold);color:#2a1300;clip-path:polygon(4px 0,calc(100% - 4px) 0,100% 50%,calc(100% - 4px) 100%,4px 100%,0 50%)}
.pps-side{border-left:1px solid var(--line);overflow:auto;padding:10px 12px;background:linear-gradient(180deg,rgba(20,52,108,.6),rgba(8,22,52,.7))}
.pps-side h3{position:relative;font-size:13px;font-weight:900;margin:10px 0 6px;padding-left:14px;color:#dbeaff;letter-spacing:.06em}
.pps-side h3::before{content:"";position:absolute;left:1px;top:50%;width:7px;height:7px;margin-top:-4px;background:var(--gold);transform:rotate(45deg)}
.pps-chk{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 10px;margin-bottom:3px;background:rgba(4,14,36,.6);clip-path:polygon(6px 0,100% 0,calc(100% - 6px) 100%,0 100%)}
.pps-chk[data-over=true]{background:linear-gradient(90deg,#8a2030,#4c0519);color:#ffe4e6;font-weight:800}
.pps-ok{color:#86efac;font-weight:800}.pps-bad{color:#fda4af;font-weight:800}
.pps-note{font-size:11px;color:#b9cbe6;line-height:1.5}
.pps-mini{display:flex;flex-wrap:wrap;gap:3px;margin-top:4px}
.pps-mini span{display:inline-flex;align-items:center;gap:2px;padding:1px 5px;background:rgba(4,14,36,.6);font-size:10px;clip-path:polygon(3px 0,100% 0,calc(100% - 3px) 100%,0 100%)}
@media(max-width:860px){.pps-main{grid-template-columns:1fr}.pps-side{border-left:0;border-top:1px solid var(--line);max-height:38dvh}.pps-row{grid-template-columns:96px minmax(0,1fr)}}`;

const RANK_STYLE: Record<string, string> = { S: 'background:#f59e0b;color:#1c1100', A: 'background:#a855f7;color:#fff', B: 'background:#3b82f6;color:#fff', C: 'background:#64748b;color:#fff' };
const KIND_COLOR: Record<string, string> = { banned: 'linear-gradient(180deg,#e0525c,#8a2030)', limit2: 'linear-gradient(180deg,#ffb347,#c2620a)', limit3: 'linear-gradient(180deg,#4fc3f7,#1b5fae)', free: 'linear-gradient(180deg,#5b6b86,#2c3850)' };
const KIND_INK: Record<string, string> = { banned: '#ff8a8e', limit2: '#ffc061', limit3: '#7cd4ff', free: '#b9cbe6' };
const POINT_COLOR: Record<number, string> = { 35: 'linear-gradient(180deg,#ffb347,#b45309)', 20: 'linear-gradient(180deg,#c084fc,#7e22ce)', 10: 'linear-gradient(180deg,#60a5fa,#1d4ed8)', 6: 'linear-gradient(180deg,#2dd4bf,#0f766e)', 0: 'linear-gradient(180deg,#5b6b86,#2c3850)' };
const css = (s: string): React.CSSProperties => Object.fromEntries(s.split(';').filter(Boolean).map(kv => { const [k, v] = kv.split(':'); return [k.trim().replace(/-([a-z])/g, (_, c) => c.toUpperCase()), v.trim()]; }));
const RANKS = ['S', 'A', 'B', 'C'] as const;
const getStatsTotal = (s: Elf['baseStats'] | undefined) => s ? s.hp + s.atk + s.def + s.spatk + s.spdef + s.speed : 0;

export type StudioTab = 'pool' | 'points';
type Row = { id: string; label: string; short: string; sub: string; color: string; group?: PoolGroup; points?: number };

export function PeakPoolStudio({ rules, onChange, elves, teams, initialTab = 'pool', readOnly, onClose }: {
  rules: PeakRuleSet; onChange: (r: PeakRuleSet) => void; elves: Elf[]; teams?: { p1?: Elf[]; p2?: Elf[] }; initialTab?: StudioTab; readOnly?: boolean; onClose: () => void;
}) {
  const [tab, setTab] = useState<StudioTab>(initialTab);
  const [query, setQuery] = useState(''), [ranks, setRanks] = useState<string[]>([]), [onlyTeam, setOnlyTeam] = useState(false);
  const [sel, setSel] = useState<string[]>([]), [dragOver, setDragOver] = useState<string | null>(null), [customPts, setCustomPts] = useState(15);
  const [share, setShare] = useState<string | null>(null), [shareMsg, setShareMsg] = useState('');
  const dragging = useRef<string[]>([]);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => { closeRef.current?.focus(); const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (sel.length) setSel([]); else onClose(); } }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose, sel.length]);
  const list = useMemo(() => { const seen = new Set<string>(); return elves.filter(e => e && !e.isExtra && !seen.has(baseElfId(e)) && seen.add(baseElfId(e))).sort((a, b) => getStatsTotal(b.baseStats) - getStatsTotal(a.baseStats)); }, [elves]);
  const byId = useMemo(() => new Map(list.map(e => [baseElfId(e), e])), [list]);
  const teamIds = useMemo(() => new Set([...(teams?.p1 ?? []), ...(teams?.p2 ?? [])].filter(Boolean).map(baseElfId)), [teams]);
  const shown = list.filter(e => (!query || e.name.includes(query) || String(e.id) === query) && (!ranks.length || ranks.includes(getElfDisplayRank(e))) && (!onlyTeam || teamIds.has(baseElfId(e))));
  const rows: Row[] = tab === 'pool'
    ? [...poolGroups(rules).map(g => ({ id: g.id, label: g.name, short: poolShort(g), sub: g.kind === 'banned' ? '不可攜帶' : `每隊 ≤${POOL_LIMIT[g.kind]}`, color: KIND_COLOR[g.kind], group: g })),
      { id: 'free', label: '不限', short: '—', sub: '不受限制', color: KIND_COLOR.free }]
    : [...POINT_TIERS.map(p => ({ id: `p${p}`, label: `${p} 點`, short: String(p), sub: p === 35 ? '頂級' : p === 0 ? '免費' : '競技點', color: POINT_COLOR[p], points: p })),
      { id: 'pother', label: '自訂', short: '…', sub: '其他點數', color: 'linear-gradient(180deg,#64748b,#334155)' }];
  const rowOf = (e: Elf): string => tab === 'pool' ? poolGroupOf(e, rules)?.id ?? 'free' : (() => { const p = elfPoints(e, rules); return (POINT_TIERS as readonly number[]).includes(p) ? `p${p}` : 'pother'; })();
  const members = useMemo(() => { const m = new Map<string, Elf[]>(); for (const e of shown) { const r = rowOf(e); m.set(r, [...(m.get(r) ?? []), e]); } return m; }, [shown, rules, tab]);
  const apply = (rowId: string, ids: string[]) => {
    if (readOnly || !ids.length) return;
    const targets = ids.map(id => byId.get(id)).filter(Boolean) as Elf[];
    if (tab === 'pool') onChange(setElvesPool(rules, targets, rowId));
    else onChange(setElvesPoints(rules, targets, rowId === 'pother' ? customPts : Number(rowId.slice(1))));
    setSel([]);
  };
  const toggle = (id: string, additive: boolean) => setSel(s => s.includes(id) ? s.filter(x => x !== id) : additive || s.length ? [...s, id] : [id]);
  const tag = (e: Elf) => tab === 'pool' ? (rules.usePoints ? `${elfPoints(e, rules)}` : '') : (() => { const g = poolGroupOf(e, rules); return g ? poolShort(g) : ''; })();
  const sideCheck = (label: string, team: Elf[] | undefined) => {
    const t = (team ?? []).filter(Boolean); if (!t.length) return null;
    const usage = poolUsage(t, rules).filter(u => u.count || u.group.kind === 'banned'), bad = rules.usePool && usage.some(u => u.over);
    const total = teamPoints(t, rules), budget = rules.budget ?? DEFAULT_BUDGET, overPts = !!rules.usePoints && total > budget && rules.preset !== 'master' && rules.preset !== 'expert';
    return <section aria-label={`${label}檢查`} data-studio-check={label}>
      <h3>{label} 背包 · {t.length} 隻 <span className={bad ? 'pps-bad' : 'pps-ok'}>{rules.usePool ? (bad ? '超過限制' : '符合') : ''}</span></h3>
      {usage.map(u => <div key={u.group.id} className="pps-chk" data-over={rules.usePool && u.over} title={u.names.join('、') || '尚未攜帶'}>
        <span><b style={{ color: KIND_INK[u.group.kind] }}>{poolShort(u.group)}</b> {u.group.name}</span><span className="tabular-nums">{u.group.kind === 'banned' ? (u.count ? `✕ ${u.count}` : '0') : `${u.count} / ${u.limit}`}</span></div>)}
      <div className="pps-chk" data-over={overPts}><span>競技點總和</span><span className="tabular-nums">{total}{rules.usePoints ? ` · 預算 ${budget}` : ''}</span></div>
      {rules.usePoints && (rules.preset === 'master' || rules.preset === 'expert') && <p className="pps-note">{rules.preset === 'master' ? '大師：只計算實際出戰的 6 隻' : '專家：計算選用的 7 隻'}，選人時會即時檢查。</p>}
      <div className="pps-mini">{t.map((e, i) => { const g = poolGroupOf(e, rules); return <span key={i} title={e.name}><span style={css(RANK_STYLE[getElfDisplayRank(e)] ?? RANK_STYLE.C)} className="px-1 rounded">{getElfDisplayRank(e)}</span>{e.name.slice(0, 5)}{g ? <b style={{ color: KIND_INK[g.kind] }}>{poolShort(g)}</b> : null}{rules.usePoints ? <i className="not-italic opacity-70">{elfPoints(e, rules)}</i> : null}</span>; })}</div>
    </section>;
  };
  const inactive = tab === 'pool' ? !rules.usePool : !rules.usePoints;
  return createPortal(<div className="pps" role="dialog" aria-modal="true" aria-label="限制池與競技點" data-pool-studio={tab}>
    <style>{CSS}</style>
    <header>
      <h2>限制池與競技點</h2>
      <div className="pps-tabs" role="tablist">{([['pool', '限制池'], ['points', '競技點']] as const).map(([t, l]) => <button key={t} type="button" role="tab" aria-pressed={tab === t} onClick={() => { setTab(t); setSel([]); }}>{l}</button>)}</div>
      <span className="pps-note">目前規則：{rules.preset === 'custom' ? '自訂' : PEAK_PRESETS[rules.preset].label}{inactive ? `（不套用${tab === 'pool' ? '限制池' : '競技點'}，設定會保留）` : ''}</span>
      <span style={{ flex: 1 }} />
      {!readOnly && <>
        <button type="button" className="pps-btn" onClick={() => { setShare(encodePoolCode(rules)); setShareMsg(''); }} title="匯出／匯入整份限制池與競技點"><Share2 size={14} />分享碼</button>
        {tab === 'pool'
          ? <button type="button" className="pps-btn pps-cmd" data-testid="studio-split" title={`依強度評分重新拆池：最強 ${BANNED_DEFAULT} 隻 S 進禁止池，其餘 S 三等分到限二 A／B／C，A 級三等分到限三 A／B／C`} onClick={() => onChange(splitPools({ ...rules, pools: undefined }, elves, false))}><Wand2 size={14} />一鍵拆池</button>
          : <button type="button" className="pps-btn" title="恢復預設：S 35／A 20／B 10／C 0" onClick={() => onChange({ ...rules, points: undefined })}><RotateCcw size={14} />恢復預設</button>}
      </>}
      <button ref={closeRef} type="button" className="pps-btn" aria-label="關閉限制池與競技點" onClick={onClose}><X size={16} /></button>
    </header>
    {share !== null && <div className="pps-tool" role="group" aria-label="分享碼">
      <input aria-label="分享碼內容" className="pps-search" style={{ flex: 1 }} value={share} onChange={e => setShare(e.target.value)} onFocus={e => e.target.select()} />
      <button type="button" className="pps-btn" onClick={async () => { try { await navigator.clipboard.writeText(share); setShareMsg('已複製'); } catch { setShareMsg('請手動複製'); } }}>複製</button>
      <button type="button" className="pps-btn" onClick={() => { const next = decodePoolCode(share, rules); if (next) { onChange(next); setShareMsg('已套用'); } else setShareMsg('分享碼格式不正確'); }}>套用</button>
      <button type="button" className="pps-btn" onClick={() => setShare(null)}>收起</button>
      {shareMsg && <span role="status" className="pps-note">{shareMsg}</span>}
    </div>}
    <div className="pps-tool">
      <label className="pps-search"><Search size={14} /><input aria-label="搜尋精靈" placeholder="名稱或編號" value={query} onChange={e => setQuery(e.target.value)} /></label>
      <span className="pps-note">等級</span>
      {RANKS.map(r => <button key={r} type="button" className="pps-btn" data-on={ranks.includes(r)} aria-pressed={ranks.includes(r)} onClick={() => setRanks(v => v.includes(r) ? v.filter(x => x !== r) : [...v, r])}><span style={css(RANK_STYLE[r])} className="px-1 rounded font-black">{r}</span></button>)}
      {teamIds.size > 0 && <button type="button" className="pps-btn" data-on={onlyTeam} aria-pressed={onlyTeam} onClick={() => setOnlyTeam(v => !v)}>只看背包</button>}
      <span className="pps-note">{shown.length} / {list.length}</span>
      <span style={{ flex: 1 }} />
      {tab === 'points' && <label className="pps-note">自訂 <input aria-label="自訂點數" type="number" min={0} max={100} value={customPts} onChange={e => setCustomPts(Math.max(0, Math.min(100, Number(e.target.value) || 0)))} className="pps-search" style={{ minWidth: 0, width: 64 }} /></label>}
      {sel.length > 0
        ? <><span role="status" className="pps-note" style={{ color: '#9fe7f7' }}><Check size={12} className="inline" /> 已選 {sel.length} 隻：點左側列首移入</span><button type="button" className="pps-btn" onClick={() => setSel(shown.map(baseElfId))}>全選目前篩選</button><button type="button" className="pps-btn" onClick={() => setSel([])}>取消選取</button></>
        : <span className="pps-note"><MousePointerClick size={12} className="inline" /> 點選精靈（可多選）再點列首，或直接拖曳</span>}
    </div>
    <div className="pps-main">
      <ImageLoadingContext.Provider value="lazy">
        <div className="pps-rows" aria-label={tab === 'pool' ? '限制池列表' : '競技點列表'}>
          {rows.map(row => {
            const ms = members.get(row.id) ?? [], inTeam = ms.filter(e => teamIds.has(baseElfId(e))).length;
            const over = !!row.group && rules.usePool && [teams?.p1, teams?.p2].some(t => (t ?? []).filter(e => e && poolGroupOf(e, rules)?.id === row.id).length > POOL_LIMIT[row.group!.kind]);
            return <section key={row.id} className="pps-row" data-studio-row={row.id} data-over={over} data-target={dragOver === row.id}
              onDragOver={e => { if (!readOnly) { e.preventDefault(); setDragOver(row.id); } }} onDragLeave={() => setDragOver(d => d === row.id ? null : d)}
              onDrop={e => { e.preventDefault(); setDragOver(null); apply(row.id, dragging.current); dragging.current = []; }}>
              <button type="button" className="pps-label" style={{ background: row.color }} aria-label={`移入${row.label}`} disabled={readOnly} onClick={() => apply(row.id, sel)} title={sel.length ? `把已選的 ${sel.length} 隻移入${row.label}` : row.sub}>
                <b>{row.short.replace(/^限[23]/, '')}</b><span>{row.label}</span><small>{row.sub}{teamIds.size ? ` · 帶 ${inTeam}` : ''}</small>
              </button>
              <div className="pps-tiles">
                {ms.map(e => { const id = baseElfId(e), rank = getElfDisplayRank(e), t = tag(e);
                  return <div key={id} role="button" tabIndex={0} className="pps-tile" data-studio-elf={id} data-sel={sel.includes(id)} draggable={!readOnly} title={`${e.name}（${rank}）`}
                    onClick={ev => toggle(id, ev.shiftKey || ev.ctrlKey || ev.metaKey)} onKeyDown={ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); toggle(id, true); } }}
                    onDragStart={ev => { dragging.current = sel.includes(id) ? sel : [id]; ev.dataTransfer.effectAllowed = 'move'; ev.dataTransfer.setData('text/plain', id); }}>
                    <span className="av"><ElfAvatar elf={e} kind="head" /></span>
                    <span className="pps-rank" style={css(RANK_STYLE[rank] ?? RANK_STYLE.C)}>{rank}</span>
                    {t && <span className="pps-tag" style={tab === 'points' ? { background: KIND_COLOR[poolGroupOf(e, rules)?.kind ?? 'free'] } : undefined}>{t}</span>}
                    {teamIds.has(id) && <span className="pps-team">背包</span>}
                    <span className="nm">{e.name}</span>
                  </div>; })}
                {!ms.length && <span className="pps-empty">拖曳精靈到這裡</span>}
              </div>
            </section>;
          })}
        </div>
      </ImageLoadingContext.Provider>
      <aside className="pps-side" aria-label="背包檢查">
        <h3 style={{ marginTop: 0 }}>即時檢查</h3>
        {sideCheck('P1', teams?.p1)}{sideCheck('P2', teams?.p2)}
        {!teams?.p1?.length && !teams?.p2?.length && <p className="pps-note">背包是空的。</p>}
        <h3>規則</h3>
        <p className="pps-note">禁止池：不可攜帶。限二：同一池最多 2 隻；限三：同一池最多 3 隻；A／B／C 各自計算。<br />競技點官方檔位 35／20／10／6／0；大師出戰 ≤ 90、專家選用 ≤ 100（可在規則面板調整）。<br />雙人連線以房主的設定為準。</p>
      </aside>
    </div>
  </div>, document.body);
}
