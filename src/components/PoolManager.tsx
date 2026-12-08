import React, { useMemo, useState } from 'react';
import type { Elf } from '../types';
import { ElfAvatar } from './SeerImages';
import { POOL_BADGE, POOL_LIMIT, addPoolGroup, baseElfId, movePoolGroup, poolGroupOf, poolGroups, removePoolGroup, renamePoolGroup, setElfPool,
  type PeakRuleSet, type PoolKind } from '../battle/peakRuleSet';
import { POOL_KIND_CLASS } from './PoolBadges';
import { ChevronLeft, ChevronRight, X, Plus, RotateCcw } from 'lucide-react';

/**
 * 限制池管理（天梯／競技／自訂共用）：每個池子一欄，精靈可拖曳或「點選→點欄」移動；池子可新增、改名、刪除、左右調整順序。
 * 禁止池最多 1 個；限二／限三可多個（各自計數）。只看背包：只列出目前背包中的精靈。
 */
const TOOL = 'inline-flex items-center gap-0.5 whitespace-nowrap rounded border border-white/15 px-1.5 py-0.5 text-xs hover:bg-white/10';
const ICON = 'inline-flex items-center justify-center rounded border border-white/10 w-5 h-5 hover:bg-white/10 disabled:opacity-30';
export function PoolManager({ rules, onChange, elves, team = [], readOnly }: { rules: PeakRuleSet; onChange: (r: PeakRuleSet) => void; elves: Elf[]; team?: Elf[]; readOnly?: boolean }) {
  const [query, setQuery] = useState(''), [onlyTeam, setOnlyTeam] = useState(false), [picked, setPicked] = useState<string | null>(null);
  const [drag, setDrag] = useState<string | null>(null), [editing, setEditing] = useState<string | null>(null);
  const groups = poolGroups(rules), hasBan = groups.some(g => g.kind === 'banned');
  const list = useMemo(() => { const seen = new Set<string>(); return elves.filter(e => e && !e.isExtra && !seen.has(baseElfId(e)) && seen.add(baseElfId(e))); }, [elves]);
  const teamIds = useMemo(() => new Set(team.filter(Boolean).map(baseElfId)), [team]);
  const shown = list.filter(e => (!query || e.name.includes(query)) && (!onlyTeam || teamIds.has(baseElfId(e))));
  const byGroup = useMemo(() => { const m = new Map<string, Elf[]>(); for (const e of shown) { const id = poolGroupOf(e, rules)?.id ?? 'free'; m.set(id, [...(m.get(id) ?? []), e]); } return m; }, [shown, rules]);
  const elfById = (id: string) => list.find(e => baseElfId(e) === id);
  const moveTo = (elfId: string | null, groupId: string) => { const e = elfId && elfById(elfId); if (!e || readOnly) return; onChange(setElfPool(rules, e, groupId)); setPicked(null); };
  const columns: { id: string; kind?: PoolKind; name: string; limit?: number }[] = [...groups.map(g => ({ id: g.id, kind: g.kind, name: g.name, limit: POOL_LIMIT[g.kind] })), { id: 'free', name: '不限' }];
  const add = (kind: PoolKind) => onChange(addPoolGroup(rules, kind));
  const inTeam = (id: string) => (byGroup.get(id) ?? []).filter(e => teamIds.has(baseElfId(e))).length;
  return <div className="pool-manager space-y-2" data-pool-manager>
    <div className="flex flex-wrap items-center gap-1">
      <input aria-label="搜尋限制池" className="bg-slate-900 rounded px-2 py-1 flex-1 min-w-[8rem]" placeholder="精靈名稱" value={query} onChange={e => setQuery(e.target.value)} />
      {team.length > 0 && <label className="text-xs flex items-center gap-1"><input type="checkbox" checked={onlyTeam} onChange={e => setOnlyTeam(e.target.checked)} />只看背包</label>}
      {!readOnly && <>
        <button type="button" className={TOOL} onClick={() => add('limit2')} title="新增限二池（池內最多帶 2 隻）"><Plus size={12} />限二</button>
        <button type="button" className={TOOL} onClick={() => add('limit3')} title="新增限三池（池內最多帶 3 隻）"><Plus size={12} />限三</button>
        {!hasBan && <button type="button" className={TOOL} onClick={() => add('banned')} title="禁止池只能有 1 個"><Plus size={12} />禁止</button>}
        <button type="button" className={TOOL} title="池子與成員恢復預設（S 級＝限二、A 級＝限三）" onClick={() => onChange({ ...rules, pool: {}, pools: undefined })}><RotateCcw size={12} />預設</button>
      </>}
    </div>
    {picked && <p className="text-xs text-cyan-200" role="status">已選【{elfById(picked)?.name}】：點選要移入的池子 <button type="button" className="underline" onClick={() => setPicked(null)}>取消</button></p>}
    <div className="flex gap-2 overflow-x-auto pb-1" aria-label="限制池欄位">
      {columns.map((c, i) => {
        const members = byGroup.get(c.id) ?? [], used = inTeam(c.id), over = c.kind && used > (c.limit ?? Infinity);
        return <section key={c.id} data-pool-column={c.id} aria-label={c.name}
          className={`min-w-[10.5rem] w-[10.5rem] shrink-0 rounded-lg border p-1.5 flex flex-col gap-1 ${drag || picked ? 'border-cyan-400/60' : 'border-white/10'} ${over ? 'bg-rose-500/10' : 'bg-white/[0.03]'}`}
          onDragOver={e => { if (!readOnly) e.preventDefault(); }} onDrop={e => { e.preventDefault(); moveTo(drag, c.id); setDrag(null); }}
          onClick={() => { if (picked) moveTo(picked, c.id); }}>
          <header className="flex items-center gap-1 text-xs">
            {c.kind ? <span className={`rounded border px-1 font-black ${POOL_KIND_CLASS[c.kind]}`}>{POOL_BADGE[c.kind]}</span> : <span className="rounded border border-white/15 px-1 text-slate-300">—</span>}
            {editing === c.id && c.kind ? <input autoFocus aria-label="池子名稱" defaultValue={c.name} maxLength={12} className="bg-slate-900 rounded px-1 w-20" onClick={e => e.stopPropagation()}
              onBlur={e => { onChange(renamePoolGroup(rules, c.id, e.target.value)); setEditing(null); }} onKeyDown={e => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); if (e.key === 'Escape') setEditing(null); }} />
              : <button type="button" className="font-bold truncate text-left flex-1" disabled={readOnly || !c.kind} title={c.kind ? '點兩下改名' : undefined} onDoubleClick={e => { e.stopPropagation(); setEditing(c.id); }}>{c.name}</button>}
            {c.kind && <span className={`ml-auto tabular-nums ${over ? 'text-rose-300 font-bold' : 'text-slate-400'}`} title="背包中／上限">{c.kind === 'banned' ? used : `${used}/${c.limit}`}</span>}
          </header>
          {c.kind && !readOnly && <div className="flex items-center gap-0.5" onClick={e => e.stopPropagation()}>
            <button type="button" className={ICON} aria-label={`${c.name}往前`} title="往前" disabled={i === 0} onClick={() => onChange(movePoolGroup(rules, c.id, -1))}><ChevronLeft size={12} /></button>
            <button type="button" className={ICON} aria-label={`${c.name}往後`} title="往後" disabled={i >= groups.length - 1} onClick={() => onChange(movePoolGroup(rules, c.id, 1))}><ChevronRight size={12} /></button>
            <span className="text-[10px] text-slate-500 flex-1 text-center">{members.length} 隻</span>
            <button type="button" className={ICON} aria-label={`刪除${c.name}`} title="刪除池子（成員改為不限）" onClick={() => onChange(removePoolGroup(rules, c.id))}><X size={12} /></button>
          </div>}
          <div className="flex flex-col gap-0.5 max-h-56 overflow-y-auto">
            {members.map(e => { const id = baseElfId(e); return <button type="button" key={id} draggable={!readOnly} data-pool-elf={id}
              onDragStart={ev => { setDrag(id); ev.dataTransfer.effectAllowed = 'move'; }} onDragEnd={() => setDrag(null)}
              onClick={ev => { ev.stopPropagation(); if (!readOnly) setPicked(picked === id ? null : id); }}
              className={`flex items-center gap-1 rounded px-1 py-0.5 text-left text-xs ${picked === id ? 'bg-cyan-500/30 ring-1 ring-cyan-300' : teamIds.has(id) ? 'bg-white/10' : 'hover:bg-white/5'}`}
              title={teamIds.has(id) ? '在背包中' : undefined}>
              <ElfAvatar elf={e} kind="head" className="w-5 h-5 shrink-0" /><span className="truncate">{e.name}</span>{teamIds.has(id) && <span className="ml-auto text-[9px] text-cyan-200">背包</span>}
            </button>; })}
            {!members.length && <span className="text-[11px] text-slate-500 py-2 text-center">拖曳精靈到這裡</span>}
          </div>
        </section>;
      })}
    </div>
  </div>;
}
