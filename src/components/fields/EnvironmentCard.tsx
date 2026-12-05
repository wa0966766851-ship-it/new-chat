import React, { useEffect } from 'react';
import { ELEMENTS, activeShifts, favoredTypes, hazardsFor, lightningStrikes, unfavoredTypes, type ElementSymbol, type FieldEnvironment } from '../../battle/fieldEnvironment';
import { TypeIcon } from '../SeerImages';
// 樣式在畫面掛上時才載入（Node 下的 UI 測試無法載入 CSS 檔；瀏覽器中與靜態載入相同）。
// @ts-ignore 純樣式模組（由 Vite 處理）
const loadStyles = () => { void import('./fieldEnv.css').catch(() => {}); };

/** 元素顏色（組成條）：依元素性質取色，未列元素用灰。 */
const EL_COLOR: Partial<Record<ElementSymbol | 'N', string>> = { O: '#f97316', H: '#38bdf8', C: '#84cc16', S: '#facc15', Cl: '#a3e635', Hg: '#a78bfa', P: '#8b5cf6', F: '#bae6fd', Ne: '#f0abfc', Na: '#fde68a', Cu: '#fb923c', Li: '#fcd34d', Fe: '#94a3b8', Si: '#d6b98c', Ti: '#cbd5e1', He: '#e0f2fe', Ar: '#64748b', Au: '#fbbf24', Ag: '#e5e7eb', Pt: '#d1d5db', Xe: '#c084fc', Kr: '#67e8f9', Cs: '#22d3ee', Rn: '#f43f5e', U: '#4ade80', Ir: '#9ca3af', Ca: '#fef3c7', Mg: '#fff7ed', I: '#7c3aed', N: '#334155' };
export const tempBand = (t: number) => (t >= 40 ? 'hot' : t <= -10 ? 'cold' : 'mild');
export function compositionOf(env: FieldEnvironment): { sym: ElementSymbol | 'N'; pct: number }[] {
  const rows = Object.entries(env.elements).filter(([, v]) => (v || 0) > 0).map(([k, v]) => ({ sym: k as ElementSymbol, pct: v as number })).sort((a, b) => b.pct - a.pct);
  const rest = Math.max(0, 100 - rows.reduce((n, r) => n + r.pct, 0));
  return rest > 0 ? [...rows, { sym: 'N' as const, pct: rest }] : rows;
}
const elName = (s: ElementSymbol | 'N') => (s === 'N' ? '氮（其餘）' : ELEMENTS[s].name);

/** 場地環境卡：溫度、組成、主導／不利屬性、必定危害、異常轉換、雷暴。對戰畫面與場地管理頁共用。 */
export function EnvironmentCard({ env, compact }: { env: FieldEnvironment; compact?: boolean }) {
  useEffect(loadStyles, []);
  const comp = compositionOf(env), fav = favoredTypes(env), bad = unfavoredTypes(env), shifts = activeShifts(env), k = lightningStrikes(env);
  const hazards = hazardsFor(env, '普通');
  return <div className="fenv" data-environment-card>
    <div className="fenv-head"><h3>{env.name}</h3><span className="fenv-temp" data-band={tempBand(env.temperature)}>{env.temperature}°C{env.pressure ? ` · ${env.pressure} atm` : ''}</span></div>
    {env.source && !compact && <p className="fenv-source">{env.source}</p>}
    <div className="fenv-bar" role="img" aria-label={`空氣組成：${comp.map(c => `${elName(c.sym)}${c.pct}%`).join('、')}`}>
      {comp.map(c => <i key={c.sym} style={{ width: `${c.pct}%`, background: EL_COLOR[c.sym] ?? '#475569' }} title={`${elName(c.sym)} ${c.pct}%`} />)}
    </div>
    <div className="fenv-legend">{comp.slice(0, compact ? 4 : 8).map(c => <span key={c.sym}><b style={{ background: EL_COLOR[c.sym] ?? '#475569' }} />{elName(c.sym)} {c.pct}%</span>)}</div>
    {env.natives?.length ? <div className="fenv-row"><em>原生</em><div className="fenv-chips" aria-label="原生屬性">{env.natives.map(t => <span key={t} className="fenv-chip" data-lean="favored" title="當地精靈屬性：不受壓制，必定主導"><TypeIcon type={t} size={16} />{t}</span>)}</div></div> : null}
    <div className="fenv-row"><em>主導</em><div className="fenv-chips" aria-label="主導屬性">{fav.length ? fav.map(x => <span key={x.type} className="fenv-chip" data-lean="favored" title={`威力 ×${(1 + x.value / 8).toFixed(2)}、受傷 ÷${(1 + x.value / 15).toFixed(2)}`}><TypeIcon type={x.type} size={16} />{x.type}<small>▲</small></span>) : <span className="fenv-none">無</span>}</div></div>
    <div className="fenv-row"><em>不利</em><div className="fenv-chips" aria-label="不利屬性">{bad.length ? bad.map(x => <span key={x.type} className="fenv-chip" data-lean="unfavored" title={`威力 ÷${(1 - x.value / 8).toFixed(2)}、受傷 ×${(1 - x.value / 15).toFixed(2)}`}><TypeIcon type={x.type} size={16} />{x.type}<small>▼</small></span>) : <span className="fenv-none">無</span>}</div></div>
    {!compact && <>
      <div className="fenv-row"><em>危害</em><ul className="fenv-list">{hazards.length ? hazards.map((h, i) => <li key={i}><b>{h.status}</b>{h.turns} 回合・每回合結束必定附加（親和屬性免疫）</li>) : <li className="fenv-none">無</li>}</ul></div>
      <div className="fenv-row"><em>轉換</em><ul className="fenv-list">{shifts.length ? shifts.map(s => <li key={s.from}><b>{s.from}→{s.to}</b>回合 ×{s.turnMult(env).toFixed(1)}</li>) : <li className="fenv-none">無</li>}</ul></div>
      {k > 0 && <div className="fenv-row"><em>雷暴</em><ul className="fenv-list"><li><b>{k} 次落雷</b>合併一筆最大體力 {k}/16 傷害；電系改為恢復</li></ul></div>}
    </>}
  </div>;
}

/** 對戰畫面的環境條（點擊看完整環境卡）。 */
export function EnvironmentStrip({ env, onInspect }: { env: FieldEnvironment; onInspect: () => void }) {
  useEffect(loadStyles, []);
  const fav = favoredTypes(env).slice(0, 3), bad = unfavoredTypes(env).slice(0, 3);
  return <button type="button" className="fenv-strip" data-environment-strip onClick={onInspect}
    aria-label={`場地環境：${env.temperature}°C，主導 ${fav.map(x => x.type).join('、') || '無'}，不利 ${bad.map(x => x.type).join('、') || '無'}`}>
    <span>{env.temperature}°C</span>{fav.map(x => <span key={x.type} className="up">{x.type}▲</span>)}{bad.map(x => <span key={x.type} className="down">{x.type}▼</span>)}
  </button>;
}
