import React from 'react';
import { TIERS, readLadder, tierOf, RANKED_WIN, RANKED_LOSS } from '../battle/matchSession';

/** 段位卡：目前段位、積分與進度、戰績、最近 10 場。新版中間頁與舊版首頁共用。 */
export function RankedCard({ compact, format, preset }: { compact?: boolean; format?: string; preset?: string }) {
  const l = readLadder(undefined, format, preset), t = tierOf(l.points);
  const span = t.next ? t.next - t.min : 1, pct = t.next ? Math.min(100, ((l.points - t.min) / span) * 100) : 100;
  return <div className="ranked-card" data-ranked-card style={{ display: 'grid', gap: 8, color: '#dbeafe', fontSize: 12 }}>
    <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8 }}>
      <strong style={{ fontSize: compact ? 16 : 22, color: '#fff', letterSpacing: '.08em' }}>{t.name}</strong>
      <span style={{ fontVariantNumeric: 'tabular-nums' }}>{l.points} 分{t.next ? ` · 距 ${TIERS[t.index + 1].name} ${t.next - l.points}` : ' · 最高段位'}</span>
    </div>
    <div role="progressbar" aria-label="段位進度" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} style={{ height: 6, borderRadius: 3, background: '#0b1726', border: '1px solid rgba(114,230,255,.22)', overflow: 'hidden' }}>
      <i style={{ display: 'block', height: '100%', width: `${pct}%`, background: 'linear-gradient(90deg,#22d3ee,#a5f3fc)' }} />
    </div>
    <div style={{ display: 'flex', gap: 12, color: '#94a3b8' }}><span>勝 {l.wins}</span><span>敗 {l.losses}</span><span>平 {l.draws}</span><span>最高 {tierOf(l.best).name}</span></div>
    {!compact && <>
      <div style={{ display: 'flex', gap: 3 }} aria-label="最近戰績">{l.history.slice(-10).map((h, i) => <span key={i} title={`${h.delta >= 0 ? '+' : ''}${h.delta}`} style={{ width: 18, height: 18, display: 'grid', placeItems: 'center', borderRadius: 4, fontSize: 10, background: h.result === 'win' ? '#14532d' : h.result === 'loss' ? '#4c1d24' : '#1e293b', color: '#fff' }}>{h.result === 'win' ? '勝' : h.result === 'loss' ? '敗' : '平'}</span>)}{!l.history.length && <span style={{ color: '#64748b' }}>尚無紀錄</span>}</div>
      <p style={{ margin: 0, color: '#94a3b8' }}>巔峰對戰 AI · 勝 +{RANKED_WIN}、敗 −{RANKED_LOSS}（不低於 0）· 第 10 回合起可撤退，撤退判負</p>
    </>}
  </div>;
}
