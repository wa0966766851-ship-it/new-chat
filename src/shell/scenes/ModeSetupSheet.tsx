import React, { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowUpRight, Globe2, Swords, X } from 'lucide-react';
import type { ShellBridge, BattleFormat } from '../bridge';
import { PEAK_PRESETS, readPeakRuleSet, withPreset, writePeakRuleSet, type PeakPreset, type PeakRuleSet } from '../../battle/peakRuleSet';
import { clearMatchSession, ongoingSeries, readSeriesPref, writeSeriesPref, type BestOf } from '../../battle/matchSession';
import { PeakRulesPanel } from '../../components/PeakRulesPanel';
import { FreeBattleSetupPanel } from '../../components/FreeBattleSetupPanel';
import { RankedCard } from '../../components/RankedCard';
// 樣式在畫面掛上時才載入（Node 下的 UI 測試無法載入 CSS 檔；瀏覽器中與靜態載入相同）。
// @ts-ignore 純樣式模組（由 Vite 處理）
const loadStyles = () => { void import('../art/modeSetup.css').catch(() => {}); };
const FieldManager = lazy(() => import('../../components/fields/FieldManager'));

export type SetupKind = 'free' | 'peak6' | 'peak3' | 'ranked';
const TITLE: Record<SetupKind, [string, string]> = { free: ['自由對戰', 'FREE BATTLE'], peak6: ['巔峰 6V6', 'PEAK 6V6'], peak3: ['巔峰 3V3', 'PEAK 3V3'], ranked: ['段位天梯', 'RANKED'] };
const PEAK_COUNTS: Record<string, { ban: number; pick: number }> = { peak_6v6: { ban: 3, pick: 6 }, peak_3v3: { ban: 2, pick: 3 } };
function writeCounts(format: string, counts: { ban: number; pick: number }) {
  try { const all = JSON.parse(localStorage.getItem('seer_peak_draft_rules_v1') || '{}'); localStorage.setItem('seer_peak_draft_rules_v1', JSON.stringify({ ...all, [format]: counts })); } catch { /* 用預設 */ }
}

/**
 * 玩法中間頁（2026-12-05）：大廳 6 顆按鈕維持不變，選了自由／巔峰／天梯後在這裡挑賽制與規則，再進入編成。
 * - 自由：6V6／單挑 1V1、中央場地（含場地環境）、火焰。
 * - 巔峰：狂野／競技／專家（限 6V6）／大師／自訂、BO1／3／5、限制池與競技點。
 * - 天梯：競技規則對戰 AI，結果計入段位。
 */
export function ModeSetupSheet({ kind, b, onClose }: { kind: SetupKind; b: ShellBridge; onClose: () => void }) {
  useEffect(loadStyles, []);
  const peakFormat: BattleFormat = kind === 'peak3' ? 'peak_3v3' : 'peak_6v6';
  const [free, setFree] = useState<BattleFormat>(b.battleFormat === 'solo_1v1' ? 'solo_1v1' : 'normal_6v6');
  const [rules, setRulesState] = useState<PeakRuleSet>(() => { const r = readPeakRuleSet(); return kind === 'peak3' && r.preset === 'expert' ? withPreset(r, 'wild') : r; });
  const [series, setSeries] = useState(() => ({ ...readSeriesPref(), ranked: kind === 'ranked' }));
  const [fields, setFields] = useState(false), [fieldVersion, setFieldVersion] = useState(0);
  const setRules = (r: PeakRuleSet) => { setRulesState(r); writePeakRuleSet(r); };
  const format: BattleFormat = kind === 'free' ? free : peakFormat;
  const preset = kind === 'ranked' ? 'competitive' : rules.preset;
  const current = kind !== 'free' ? ongoingSeries(format, preset) : undefined;
  const going = current?.kind === (series.ranked ? 'ranked' : 'casual') && current.bestOf === series.bestOf ? current : undefined;
  const choosePreset = (p: PeakPreset) => { setRules(withPreset(rules, p)); if (p !== 'custom') writeCounts(peakFormat, PEAK_COUNTS[peakFormat]); };
  const start = () => {
    if (kind === 'ranked') { setRules(withPreset(rules, 'competitive')); writeCounts('peak_6v6', PEAK_COUNTS.peak_6v6); writeSeriesPref({ bestOf: 1, ranked: true }); b.setBattleMode('PVE'); }
    else if (kind === 'free') { writeSeriesPref({ ...series, ranked: false }); if (series.bestOf === 1) clearMatchSession(); }
    else { writeSeriesPref(series); if (series.ranked) b.setBattleMode('PVE'); }
    b.setBattleFormat(format); b.setEditingElf(null); b.setEditorTab(undefined); onClose(); b.setView('bag');
  };
  const [title, en] = TITLE[kind];
  return <div className="msetup-overlay" role="dialog" aria-modal="true" aria-label={`${title}設定`} onClick={onClose}>
    <div className="msetup" data-mode-setup={kind} onClick={e => e.stopPropagation()}>
      <header className="msetup-head"><div><small>{en}</small><h2>{title}</h2></div>
        <button type="button" className="msetup-ghost msetup-close" aria-label="關閉" onClick={onClose}><X size={16} /></button></header>
      <div className="msetup-body">
        {kind === 'free' && <>
          <section className="msetup-section"><h3>賽制</h3><div className="msetup-options">
            {([['normal_6v6', '6 對 6', '完整隊伍自由配置'], ['solo_1v1', '單挑 1V1', '只以首發精靈對戰']] as const).map(([id, name, d]) => <button type="button" key={id} className="msetup-option" aria-pressed={free === id} onClick={() => setFree(id)}><strong>{name}</strong><small>{d}</small></button>)}
          </div></section>
          <section className="msetup-section"><h3>場地與火焰</h3><div className="msetup-panel"><FreeBattleSetupPanel key={fieldVersion} /></div>
            <div className="msetup-row"><button type="button" className="msetup-ghost" onClick={() => setFields(true)}><Globe2 size={14} /> 場地管理</button></div></section>
          <section className="msetup-section"><h3>系列賽</h3><div className="msetup-row"><div className="msetup-seg">{([1, 3, 5] as BestOf[]).map(n => <button type="button" key={n} aria-pressed={series.bestOf === n} onClick={() => setSeries({ ...series, bestOf: n })}>BO{n}</button>)}</div></div></section>
        </>}
        {(kind === 'peak6' || kind === 'peak3') && <>
          <section className="msetup-section"><h3>巔峰天梯 · 各規則獨立計分</h3>
            <div className="msetup-seg">{[false,true].map(ranked=><button key={String(ranked)} aria-pressed={series.ranked===ranked} onClick={()=>setSeries({...series,ranked})}>{ranked?'天梯 · 對戰 AI':'一般對戰'}</button>)}</div>
            <div className="msetup-options">
            {(['wild', 'competitive', 'expert', 'master', 'custom'] as const).filter(p => p !== 'expert' || kind === 'peak6').map(p => <button type="button" key={p} className="msetup-option" aria-pressed={rules.preset === p} onClick={() => choosePreset(p)}>
              <strong>{p === 'custom' ? '自訂' : PEAK_PRESETS[p].label}</strong><small>{p === 'custom' ? '禁選數量、不可重複、限制池、競技點自行設定' : PEAK_PRESETS[p].detail}</small></button>)}
          </div><div className="msetup-panel"><RankedCard format={peakFormat} preset={rules.preset} /></div></section>
          <section className="msetup-section"><h3>系列賽</h3><div className="msetup-row">
            <div className="msetup-seg">{([1, 3, 5] as BestOf[]).map(n => <button type="button" key={n} aria-pressed={series.bestOf === n} onClick={() => setSeries({ ...series, bestOf: n })}>BO{n}</button>)}</div>
            <span style={{ fontSize: 12, color: '#8fb3c4' }}>第 10 回合起可撤退，撤退判負</span>
          </div></section>
          <details className="msetup-panel"><summary style={{ cursor: 'pointer', color: '#7dd3fc' }}>詳細規則（限制池、競技點）</summary>
            <div style={{ paddingTop: 10 }}><PeakRulesPanel rules={rules} onChange={setRules} elves={b.allElvesCombined} team={b.p1Team} teams={{ p1: b.p1Team, p2: b.p2Team }} format={peakFormat} showSeries={false} onPreset={p => { if (p !== 'custom') writeCounts(peakFormat, PEAK_COUNTS[peakFormat]); }} /></div></details>
        </>}
        {kind === 'ranked' && <>
          <section className="msetup-section"><h3>目前段位</h3><div className="msetup-panel"><RankedCard /></div></section>
          <section className="msetup-section"><h3>規則</h3><p style={{ margin: 0, fontSize: 13 }}>{PEAK_PRESETS.competitive.label} · {PEAK_PRESETS.competitive.detail} · 對戰 AI · BO1</p></section>
        </>}
        {going && <p className="msetup-series" role="status">系列賽進行中 · BO{going.bestOf} · {going.wins.p1}：{going.wins.p2} · 開始即為第 {going.games + 1} 局</p>}
      </div>
      <footer className="msetup-foot">
        <button type="button" className="msetup-ghost" onClick={onClose}>返回大廳</button>
        <button type="button" className="lobby-launch" onClick={start} disabled={!b.allElvesCombined.length}>
          <Swords size={22} /><span>{going ? '繼續系列賽' : '進入編成'}<small>{title} · {series.ranked ? '天梯 · 對戰 AI' : b.battleMode === 'PVP' ? '雙人同屏' : '對戰 AI'}</small></span><ArrowUpRight size={22} />
        </button>
      </footer>
    </div>
    {fields && <Suspense fallback={null}><FieldManager onClose={() => { setFields(false); setFieldVersion(v => v + 1); }} onPick={() => { setFields(false); setFieldVersion(v => v + 1); }} /></Suspense>}
  </div>;
}
