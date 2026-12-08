import React, { useMemo, useState } from 'react';
import type { Elf } from '../types';
import { ElfAvatar, TypeIcon } from './SeerImages';
import { getElfDisplayRank } from '../utils/elfDisplayRank';
import { POOL_BADGE, POOL_LIMIT, POOL_CAPACITY, addPoolGroup, autoSplitPools, baseElfId, movePoolGroup, poolGroupOf, poolGroups, removePoolGroup, renamePoolGroup, setElfPool,
  type PeakRuleSet, type PoolKind } from '../battle/peakRuleSet';
import { POOL_KIND_CLASS } from './PoolBadges';
import { ChevronLeft, ChevronRight, X, Plus, RotateCcw, Layers } from 'lucide-react';

/**
 * 限制池管理（天梯／競技／自訂共用）：每個池子一欄，精靈可拖曳或「點選→點欄」移動；池子可新增、改名、刪除、左右調整順序。
 * 禁止池最多 1 個；限二／限三可多個（各自計數）。只看背包：只列出目前背包中的精靈。
 */

/** 等級色系：與命運之輪（DestinyIntroRuleTable.getRankStyle）同一視覺語言。 */
const RANK_STYLE: Record<string, { border: string; badgeBg: string; title: string }> = {
  S: { border: 'border-amber-400/60 shadow-[0_0_15px_rgba(251,191,36,0.2)]', badgeBg: 'bg-gradient-to-r from-amber-500 to-yellow-600 text-slate-950 font-black', title: 'S 級 · 巔峰真神' },
  A: { border: 'border-purple-400/60 shadow-[0_0_15px_rgba(168,85,247,0.2)]', badgeBg: 'bg-gradient-to-r from-purple-500 to-indigo-600 text-white font-bold', title: 'A 級 · 巔峰主力' },
  B: { border: 'border-slate-500/60', badgeBg: 'bg-gradient-to-r from-slate-600 to-slate-700 text-white font-bold', title: 'B 級 · 中堅' },
  C: { border: 'border-emerald-500/50', badgeBg: 'bg-gradient-to-r from-emerald-600 to-teal-700 text-white font-bold', title: 'C 級 · 特殊' },
};
const totalStats = (elf: any) => Object.values(elf?.baseStats || {}).reduce((n: number, v: any) => n + (Number(v) || 0), 0);

const TOOL = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/20 px-3 py-1.5 text-sm font-bold hover:bg-white/10';
const ICON = 'inline-flex items-center justify-center rounded-lg border border-white/15 w-7 h-7 hover:bg-white/10 disabled:opacity-30';
export function PoolManager({ rules, onChange, elves, team = [], readOnly }: { rules: PeakRuleSet; onChange: (r: PeakRuleSet) => void; elves: Elf[]; team?: Elf[]; readOnly?: boolean }) {
  const [query, setQuery] = useState(''), [onlyTeam, setOnlyTeam] = useState(false), [picked, setPicked] = useState<Set<string>>(() => new Set());
  const [drag, setDrag] = useState<string | null>(null), [editing, setEditing] = useState<string | null>(null);
  const [activePool, setActivePool] = useState<string>('');
  /**
   * 2026-12-08：開啟時若尚未分池或任何池超額，自動依容量分好（禁止 3／限二 6／限三 12）。
   * 用 ref 記錄「已為哪一版規則修過」，避免無限迴圈，又能在資料變化時重跑。
   */
  const repairedFor = React.useRef<string>('');
  React.useEffect(() => {
    if (readOnly) return;
    const groups = poolGroups(rules);
    const over = groups.filter(g => elves.filter(e => e && !e.isExtra && poolGroupOf(e, rules)?.id === g.id).length > POOL_CAPACITY[g.kind]);
    const signature = groups.map(g => g.id).join(',') + '|' + over.map(g => g.id).join(',') + '|' + Object.keys(rules.pool).length;
    if (repairedFor.current === signature) return;
    if (!groups.length || over.length) { repairedFor.current = signature; onChange(autoSplitPools(rules, elves)); }
  }, [rules, elves, readOnly, onChange]);
  const groups = poolGroups(rules), hasBan = groups.some(g => g.kind === 'banned');
  const list = useMemo(() => { const seen = new Set<string>(); return elves.filter(e => e && !e.isExtra && !seen.has(baseElfId(e)) && seen.add(baseElfId(e))); }, [elves]);
  const teamIds = useMemo(() => new Set(team.filter(Boolean).map(baseElfId)), [team]);
  const shown = list.filter(e => (!query || e.name.includes(query)) && (!onlyTeam || teamIds.has(baseElfId(e))));
  const byGroup = useMemo(() => { const m = new Map<string, Elf[]>(); for (const e of shown) { const id = poolGroupOf(e, rules)?.id ?? 'free'; m.set(id, [...(m.get(id) ?? []), e]); } return m; }, [shown, rules]);
  const elfById = (id: string) => list.find(e => baseElfId(e) === id);
  /** 2026-12-08：支援複選——一次把多隻精靈移到同一個池子。 */
  const moveTo = (elfIds: string[] | null, groupId: string) => {
    if (readOnly) return;
    const ids = (elfIds ?? []).filter(Boolean);
    if (!ids.length) return;
    let next = rules;
    for (const id of ids) { const e = elfById(id); if (e) next = setElfPool(next, e, groupId); }
    onChange(next); setPicked(new Set());
  };
  const columns: { id: string; kind?: PoolKind; name: string; limit?: number }[] = [...groups.map(g => ({ id: g.id, kind: g.kind, name: g.name, limit: POOL_LIMIT[g.kind] })), { id: 'free', name: '不限' }];
  const add = (kind: PoolKind) => onChange(addPoolGroup(rules, kind));
  /** 預設顯示第一個有成員的池，避免一打開就是空的禁止池。 */
  const defaultPoolId = useMemo(() => {
    const withMembers = columns.find(c => (byGroup.get(c.id) ?? []).length > 0);
    return withMembers?.id ?? columns[0]?.id ?? 'free';
  }, [columns, byGroup]);
  const inTeam = (id: string) => (byGroup.get(id) ?? []).filter(e => teamIds.has(baseElfId(e))).length;
  return <div className="pool-manager space-y-2" data-pool-manager>
    <div className="flex flex-wrap items-center gap-1 shrink-0">
      <input aria-label="搜尋限制池" className="bg-slate-900 rounded px-2 py-1 flex-1 min-w-[7rem] text-sm" placeholder="精靈名稱" value={query} onChange={e => setQuery(e.target.value)} />
      {team.length > 0 && <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={onlyTeam} onChange={e => setOnlyTeam(e.target.checked)} />只看背包</label>}
      {!readOnly && <>
        <button type="button" className={TOOL} onClick={() => add('limit2')} title="新增限二池（池內最多帶 2 隻）"><Plus size={12} />限二</button>
        <button type="button" className={TOOL} onClick={() => add('limit3')} title="新增限三池（池內最多帶 3 隻）"><Plus size={12} />限三</button>
        {!hasBan && <button type="button" className={TOOL} onClick={() => add('banned')} title="禁止池只能有 1 個"><Plus size={12} />禁止</button>}
        <button type="button" className={TOOL} title="池子與成員恢復預設（S 級＝限二、A 級＝限三）" onClick={() => onChange({ ...rules, pool: {}, pools: undefined })}><RotateCcw size={12} />預設</button>
        <button type="button" className={TOOL} title={`依容量自動分配：禁止池 ${POOL_CAPACITY.banned}／限二 ${POOL_CAPACITY.limit2}／限三 ${POOL_CAPACITY.limit3}，超過就拆成 A、B、C 池`} onClick={() => onChange(autoSplitPools(rules, elves))}><Layers size={12} />自動分配</button>
      </>}
    </div>
    {picked.size > 0 && <p className="text-sm text-cyan-200" role="status">已選 {picked.size} 隻（{[...picked].map(id => elfById(id)?.name).filter(Boolean).slice(0, 6).join('、')}{picked.size > 6 ? '…' : ''}）：點選要移入的池子 <button type="button" className="underline" onClick={() => setPicked(new Set())}>取消</button></p>}
    {picked.size > 0 && <div className="flex flex-wrap items-center gap-2 rounded-lg border border-cyan-400/30 bg-cyan-500/10 p-2">
      <span className="text-sm font-bold text-cyan-100">快速移到：</span>
      {columns.filter(c => c.kind).map(c => <button key={c.id} type="button" className={TOOL}
        onClick={() => moveTo([...picked], c.id)}>
        {c.kind ? <span className={`rounded border px-1 text-xs font-black ${POOL_KIND_CLASS[c.kind]}`}>{POOL_BADGE[c.kind]}</span> : null}{c.name}
      </button>)}
      <button type="button" className={TOOL} onClick={() => moveTo([...picked], 'free')}>不限</button>
    </div>}
    <div className="flex gap-1.5 overflow-x-auto pb-1 shrink-0" aria-label="限制池頁籤">
      {columns.map(c => {
        const members = byGroup.get(c.id) ?? [], used = inTeam(c.id), over = c.kind && used > (c.limit ?? Infinity);
        const active = (activePool || defaultPoolId) === c.id;
        return <button type="button" key={c.id} onClick={() => setActivePool(c.id)} data-pool-tab={c.id}
          className={`px-2.5 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition border whitespace-nowrap ${active ? 'bg-slate-800 border-slate-400 text-white shadow-md' : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:bg-slate-800/50'}`}>
          {c.kind ? <span className={`rounded border px-1.5 text-xs font-black ${POOL_KIND_CLASS[c.kind]}`}>{POOL_BADGE[c.kind]}</span> : <span className="rounded border border-white/15 px-1.5 text-xs text-slate-300">—</span>}
          <span>{c.name}</span>
          <span className={`tabular-nums text-xs ${over ? 'text-rose-300' : 'text-slate-500'}`}>{c.kind === 'banned' ? used : `${used}/${c.limit ?? '∞'}`}</span>
          <span className={`text-xs ${c.kind && members.length > POOL_CAPACITY[c.kind] ? 'text-rose-300 font-bold' : 'text-slate-500'}`}>· {members.length}{c.kind ? `/${POOL_CAPACITY[c.kind]}` : ''} 隻</span>
        </button>;
      })}
    </div>
    {(() => {
      const c = columns.find(x => x.id === (activePool || defaultPoolId)) ?? columns[0];
      const members = byGroup.get(c.id) ?? [], used = inTeam(c.id), over = c.kind && used > (c.limit ?? Infinity);
      const idx = columns.indexOf(c);
      return <section data-pool-column={c.id} aria-label={c.name}
        className={`rounded-xl border p-3 flex flex-col gap-2 ${drag || picked.size > 0 ? 'border-cyan-400/60' : 'border-white/10'} ${over ? 'bg-rose-500/10' : 'bg-white/[0.03]'}`}
        onDragOver={e => { if (!readOnly) e.preventDefault(); }} onDrop={e => { e.preventDefault(); moveTo(drag, c.id); setDrag(null); }}
        onClick={() => { if (picked.size > 0) moveTo([...picked], c.id); }}>
        <header className="flex items-center gap-2 text-base flex-wrap shrink-0">
          {c.kind ? <span className={`rounded border px-2 py-0.5 text-base font-black ${POOL_KIND_CLASS[c.kind]}`}>{POOL_BADGE[c.kind]}</span> : <span className="rounded border border-white/15 px-2 py-0.5 text-base text-slate-300">—</span>}
          {editing === c.id && c.kind ? <input autoFocus aria-label="池子名稱" defaultValue={c.name} maxLength={12} className="bg-slate-900 rounded px-2 py-1 w-40 text-base" onClick={e => e.stopPropagation()}
            onBlur={e => { onChange(renamePoolGroup(rules, c.id, e.target.value)); setEditing(null); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(null); }} />
            : <button type="button" className="font-bold truncate text-left text-lg" disabled={readOnly || !c.kind} title={c.kind ? '點兩下改名' : undefined} onDoubleClick={e => { e.stopPropagation(); setEditing(c.id); }}>{c.name}</button>}
          {c.kind && <span className={`tabular-nums text-sm ${over ? 'text-rose-300 font-bold' : 'text-slate-400'}`} title="背包中／上限">{c.kind === 'banned' ? used : `${used}/${c.limit}`}</span>}
          <span className="text-sm text-slate-500">{members.length} 隻</span>
          {c.kind && !readOnly && <div className="ml-auto flex items-center gap-1" onClick={e => e.stopPropagation()}>
            <button type="button" className={ICON} aria-label={`${c.name}往前`} title="往前" disabled={idx === 0} onClick={() => onChange(movePoolGroup(rules, c.id, -1))}><ChevronLeft size={16} /></button>
            <button type="button" className={ICON} aria-label={`${c.name}往後`} title="往後" disabled={idx >= groups.length - 1} onClick={() => onChange(movePoolGroup(rules, c.id, 1))}><ChevronRight size={16} /></button>
            <button type="button" className={ICON} aria-label={`刪除${c.name}`} title="刪除池子（成員改為不限）" onClick={() => onChange(removePoolGroup(rules, c.id))}><X size={16} /></button>
          </div>}
        </header>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6 gap-4 content-start">
          {members.map(e => { const id = baseElfId(e); const rank = getElfDisplayRank(e); const rs = RANK_STYLE[rank] || RANK_STYLE.B;
            return <div key={id} draggable={!readOnly} data-pool-elf={id}
              onDragStart={ev => { setDrag(id); ev.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDrag(null)}
              onClick={ev => { ev.stopPropagation(); if (!readOnly) setPicked(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; }); }}
              className={`h-44 rounded-xl bg-slate-950 border-2 p-1 pt-4 flex flex-col justify-between relative overflow-hidden cursor-pointer hover:scale-[1.03] transition group shadow-md ${rs.border} ${picked.has(id) ? 'ring-2 ring-cyan-300' : ''}`}
              title={e.name + (teamIds.has(id) ? '（在背包中）' : '')}>
              <div className={`absolute top-0 left-0 right-0 text-[10px] text-center py-0.5 z-10 ${rs.badgeBg}`}>{rs.title}</div>
              <div className="flex-1 flex flex-col items-center justify-center pb-0.5 min-h-0 overflow-hidden">
                <div className="flex-1 w-full flex items-center justify-center overflow-hidden">
                  <ElfAvatar elf={e} kind="body" className="max-w-full max-h-full object-contain group-hover:scale-110 transition duration-200" />
                </div>
                <div className="font-bold text-xs text-white text-center truncate w-full shrink-0">{e.name}</div>
                <div className="text-[10px] text-slate-400 text-center shrink-0">
                  <span className="inline-flex items-center gap-0.5"><TypeIcon type={e.type} size={12} showLabelWhenMissing={false} />{e.type}</span> · 總值 {totalStats(e)}
                </div>
              </div>
              <div className="bg-slate-900/90 rounded px-1 py-0.5 text-[9px] leading-tight text-slate-300 border border-slate-800/80 truncate text-center shrink-0">
                {teamIds.has(id) ? <span className="text-cyan-300 font-bold">背包中</span> : (e.soulMark?.name ? <span className="text-amber-300 font-bold">【{e.soulMark.name}】魂印</span> : <span className="text-slate-500">標準精靈</span>)}
              </div>
            </div>; })}
          {!members.length && <span className="col-span-full text-base text-slate-500 py-12 text-center">拖曳精靈到這裡</span>}
        </div>
      </section>;
    })()}
  </div>;
}
