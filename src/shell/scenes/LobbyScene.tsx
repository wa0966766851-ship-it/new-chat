import React, { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { Swords, Orbit, Trophy, Flame, Disc, Rocket, Settings2, ArrowUpRight, Package, BookOpen, ScrollText, Network, Globe2 } from 'lucide-react';
import type { SetupKind } from './ModeSetupSheet';
const WorldBoss = lazy(()=>import('../../components/WorldBoss'));
const ModeSetupSheet = lazy(() => import('./ModeSetupSheet').then(m => ({ default: m.ModeSetupSheet })));
const FieldManager = lazy(() => import('../../components/fields/FieldManager'));
import type { ShellBridge, BattleFormat } from '../bridge';
import { readLastUsedRecord, summarizeTeam, buildTeamSummary } from '../lastTeam';
import { prepareSavedBattleRoster } from '../../data/prepareSavedBattleRoster';
import { readAnnualBonus } from '../../battle/annualBonusPreference';
import { ElfAvatar } from '../../components/SeerImages';
import { AegisBackdrop } from '../art/backdrop';
import { haptic } from '../haptics';
import { HeroStage, SettingsDrawer } from './LobbyPanels';
/** 航行日誌只在點擊後才需要：延後載入公告資料與最新精靈介紹，不進首頁初始預算。 */
const NoticeSheet = lazy(() => import('../art/NoticeSheet').then(m => ({ default: m.NoticeSheet })));

import { requestOnlineRoom } from '../../online/onlineEntry';
import { writeDestinyView, type DestinyView } from '../../components/destiny/destinyViewPref';

type ModeId = 'free' | 'boss' | 'peak6' | 'peak3' | 'destiny' | 'interstellar';
/**
 * 玩法清單：命運之輪只有一個入口（2026-12-03）。
 * 舊版／新版是同一頁的兩種版面，由頁內「經典版」／「B 頁」按鈕切換並記在 localStorage；
 * 大廳再放第二顆「命運之輪・經典」會讓兩個入口都落到同一頁（都讀到同一個偏好），看起來像重複。
 * 這裡固定寫 B（拾光行記版），使用者在頁內切回經典後仍會被記住，下次從大廳進來才回到 B。
 */
/**
 * 2026-12-05：大廳維持 6 顆。自由（含單挑 1V1）、巔峰 6V6、巔峰 3V3先開「玩法中間頁」選賽制與規則，
 * 命運之輪、星際探索直接進入。單挑移進自由對戰的中間頁。
 */
const MODES: { id: ModeId; title: string; detail: string; icon: typeof Swords; format?: BattleFormat; setup?: SetupKind; nav?: 'destiny_wheel' | 'interstellar_exploration'; destinyView?: DestinyView }[] = [
  { id: 'free', title: '自由對戰', detail: '6V6／單挑 · 場地環境', icon: Swords, format: 'normal_6v6', setup: 'free' },
  { id: 'peak6', title: '巔峰 6V6', detail: '狂野／競技／專家／大師', icon: Trophy, format: 'peak_6v6', setup: 'peak6' },
  { id: 'peak3', title: '巔峰 3V3', detail: '狂野／競技／大師', icon: Flame, format: 'peak_3v3', setup: 'peak3' },
  { id: 'boss', title: '世界首領', detail: '雙隊共鬥 · 坍縮因子', icon: Orbit },
  { id: 'destiny', title: '命運之輪', detail: '挑戰與隊伍養成', icon: Disc, nav: 'destiny_wheel', destinyView: 'B' },
  { id: 'interstellar', title: '星際探索', detail: '探索星域與迴廊', icon: Rocket, nav: 'interstellar_exploration' },
];

/** 橫向以場景及操作雙欄構圖；直向獨立重排，不縮小整個遊戲畫布。 */
export function LobbyScene({ b }: { b: ShellBridge }) {
  const [activeMode, setActiveMode] = useState<ModeId>(() => b.battleFormat === 'solo_1v1' ? 'free' : MODES.find(m => m.format === b.battleFormat)?.id ?? 'free');
  const [setup, setSetup] = useState<SetupKind | null>(null), [fieldsOpen, setFieldsOpen] = useState(false);
  // 天梯只由巔峰中間頁開啟；回到大廳就取消，避免之後的一般巔峰被計分。
  useEffect(() => { void import('../../battle/matchSession').then(m => { const p = m.readSeriesPref(); if (p.ranked) m.writeSeriesPref({ ...p, ranked: false }); }).catch(() => {}); }, []);
  const [bossOpen,setBossOpen] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [noticeOpen, setNoticeOpen] = useState(false);
  const p1 = useMemo(() => {
    const record = readLastUsedRecord('p1');
    if (!record) return buildTeamSummary(b.allElvesCombined.slice(0, 12), { hasTeam: false });
    try {
      return summarizeTeam({ ...record, team: prepareSavedBattleRoster(record.team, b.allElvesCombined, readAnnualBonus('p1'), 'p1') });
    } catch { return summarizeTeam(record); }
  }, [b.allElvesCombined]);
  const op = MODES.find(m => m.id === activeMode)!;
  const launch = () => {
    if (op.id === 'boss') { setBossOpen(true); return; }
    if (op.nav) { if (op.destinyView) writeDestinyView(op.destinyView); b.setView(op.nav); return; }
    if (op.setup) { setSetup(op.setup); return; }
    b.setBattleFormat(op.format!);
    b.setEditingElf(null);
    b.setEditorTab(undefined);
    b.setView('bag');
  };
  return <section data-scene="lobby" className="lobby-scene">
    <AegisBackdrop image="/aegis/lobby-spatial.webp" sceneOpacity={1} />
    <div className="lobby-composition">
      <div className="lobby-character">
        <HeroStage summary={p1} isPreview={!p1.hasTeam} onEdit={() => b.setView('custom')} b={b} />
      </div>
      <div className="lobby-command">
        <div className="lobby-heading"><div><span className="shell-eyebrow">作戰中心</span><h1>下一場，由你決定。</h1></div>
          <button type="button" aria-label="對戰設定" onClick={() => setDrawer(true)}><Settings2 size={20} /></button>
        </div>
        <div className="lobby-modes" aria-label="選擇玩法">
          {MODES.map(m => <button type="button" key={m.id} aria-pressed={m.id === activeMode} onClick={() => setActiveMode(m.id)} className={`lobby-mode mode-${m.id}`}>
            <m.icon size={24} strokeWidth={1.5} /><span><strong>{m.title}</strong><small>{m.detail}</small></span><ArrowUpRight size={16} />
          </button>)}
        </div>
        <button type="button" className="lobby-launch" onClick={launch} disabled={!b.allElvesCombined.length}>
          <Swords size={24} /><span>{op.id === 'boss' ? '進入共鬥' : op.nav ? '開始探索' : '開始對戰'}<small>{op.title} · {op.id === 'boss' ? '雙席自由接管' : b.battleMode === 'PVP' ? '雙人同屏' : '對戰 AI'}</small></span><ArrowUpRight size={24} />
        </button>
        <div className="lobby-squad">
          <span className="shell-eyebrow">SQUAD · {p1.hasTeam ? '已存陣容' : '預覽陣容'}</span>
          <div className="lobby-squad-row"><div className="lobby-heads">
            {p1.active.slice(0, 6).map((elf, i) => <span title={elf.name} key={elf.battleId || `${elf.id}-${i}`}><ElfAvatar elf={elf} kind="head" className="lobby-head" /></span>)}
          </div><button type="button" onClick={() => b.setView("bag")}><Package size={18} />隊伍<span>{p1.count}/{p1.capacity}</span></button></div>
        </div>
      </div>
      <div className="lobby-shortcuts">
        {/* 雙人連線用同一個背包：先到背包頁，再打開連線視窗（2026-11-29）。 */}
        <button type="button" onClick={() => { haptic('light'); requestOnlineRoom(); b.setEditingElf(null); b.setEditorTab(undefined); b.setView('bag'); }}><Network size={18} />雙人連線<ArrowUpRight size={16} /></button>
        <button type="button" onClick={() => { haptic('light'); setNoticeOpen(true); }}><ScrollText size={18} /><span>航行日誌<small>更新公告與新精靈</small></span><ArrowUpRight size={16} /></button>
        <button type="button" onClick={() => b.setShowEncyclopedia(true)}><BookOpen size={18} />戰鬥圖鑑<ArrowUpRight size={16} /></button>
        <button type="button" onClick={() => { haptic('light'); setFieldsOpen(true); }}><Globe2 size={18} /><span>場地管理<small>環境、星球與自訂</small></span><ArrowUpRight size={16} /></button>
      </div>
    </div>
    {drawer && <SettingsDrawer b={b} onClose={() => setDrawer(false)} onSetup={() => { setDrawer(false); b.setEditingElf(null); b.setEditorTab(undefined); b.setView('bag'); }} />}
      {noticeOpen && <Suspense fallback={null}><NoticeSheet onClose={() => setNoticeOpen(false)} elves={b.allElvesCombined} /></Suspense>}
      {bossOpen && <Suspense fallback={<div role="status">正在開啟共鬥…</div>}><WorldBoss elves={b.allElvesCombined} p1={b.p1Team} p2={b.p2Team} onClose={()=>setBossOpen(false)} /></Suspense>}
      {setup && <Suspense fallback={null}><ModeSetupSheet kind={setup} b={b} onClose={() => setSetup(null)} /></Suspense>}
      {fieldsOpen && <Suspense fallback={null}><FieldManager onClose={() => setFieldsOpen(false)} /></Suspense>}
  </section>;
}
