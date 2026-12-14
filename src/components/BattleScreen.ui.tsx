import { activeAlienTrait } from '../data/elfGroups';
import { useDragScroll } from './shared/useDragScroll';
import { resolveBattlefield } from '../battle/battlefields';
import { EnvironmentCard } from './fields/EnvironmentCard';
import {BattlefieldStatus} from './battle/BattlefieldStatus';
import { StatusIcon, StageGlyph, effectViewChip, chipDetailText } from './battle/StatusIconTray';
import { isUnlimitedCount } from '../battle/effectViewModel';
import type { BattleLoadout } from './battle/BattleLoadoutDetails';
import { BattleControls } from './battle/BattleControls';
import {skillDescriptionText,isFrameValueText,hasInnateSureHit} from '../utils/skillDescription';
﻿import {useAnimationSpeed} from './battle/AnimationSpeedControl';
import { readPassMode, writePassMode, type PassMode } from '../battle/passAction';
import {BattleFxLayer} from './battle/BattleFxLayer';
import {BATTLE_LAYERS as Z} from '../battle/battleLayers';
import { summarizeLedger, type DamageLedger } from "../battle/damageLedger";
import { damagePopupStyle, damagePopupLabel } from '../battle/damagePopupStyle';
import './battle/battlePopups.css';
import { appearanceElf } from '../battle/illusionPresentation';
import { skillSlot, fifthSkillSlot, orderBattleSkillsForDisplay } from '../battle/skillSlot';
import { hasBattleItem } from '../battle/itemInventory';
import React, { useState, useContext, useEffect, useMemo, useRef, lazy, Suspense } from "react";

import { createPortal } from "react-dom";
import { 
  Shield, 
  Sword, 
  Activity, 
  ChevronLeft, 
  ChevronRight, 
  MessageSquare, 
  Zap, 
  TrendingUp, 
  Maximize2, 
  RotateCcw, 
  Copy,
  Layout,
  Cpu,
  Monitor,
  FlaskConical,
  Star,
  BarChart2,
  RefreshCw
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

import { BattleContext } from "./BattleScreen";
import { TurnDamageStats } from "./BattleManager";
import { DraggableResizablePanel } from "./DraggableResizablePanel";
import { computeDefaultLayout, fitsArea, LAYOUT_VERSION } from "../battle/layout";
import { getMaxPp, getStatuses } from "../utils/battleHelpers";
import { computeHitChance } from "../effects/genericSkillText";
import { Elf, Skill, BattleLog, BattleItem } from "../types";
import { BattleEffectViewModel, describeEffectMeta, effectChipClasses } from "../battle/effectViewModel";
import { hudFieldReserve, hudTrayMaxHeight, stageHeight } from '../battle/hudReserve';
import { activeEffectViews, stateSignSourceText } from '../battle/activeEffectViews';
import {statusCountClasses} from '../battle/statusImmunityCount';
import { getHpBarColor } from "./BattleComponents";

import { getTypeMatchup, getAttributeBadgeColor, getEffectiveBody, calculateEffectiveStat } from "../utils/statCalculator";
import { battleSpriteProfile } from "../battle/seerAssets";
import { ElfAvatar, TypeIcon, ChainImage, SkillTypeIcon } from "./SeerImages";
import { skillDisplayType, skillDisplayTypeLabel, skillFrameCrit, skillFrameAccuracy } from '../utils/skillPresentation';
import { ProportionalSprite, AnchoredToVisible } from "./battle/ProportionalSprite";
import { spriteStageLayout } from "../battle/spriteMetrics";
import { getVisibleBox } from "../battle/visibleBox";
import {localControlSide} from '../battle/localControl';
import { battleLevelLabel, hiddenFromViewer, viewerMaskTermsForMode, maskViewerText, maskViewerDeep, maskElfIdentity, UNKNOWN_EFFECT, UNKNOWN_ELF, UNKNOWN_SKILL, elfForViewer, visibleSkills } from "../battle/viewerPerspective";
import { toViewMode, BattleViewModeContext } from "../battle/viewerMode";
import { checkElfDead } from "../battle/elfAlive";
import { statusVisual, stageDesc, STAT_FULL, signIconFor, effectIcon, UNKNOWN_EFFECT_ICON, placeholderEffectIcon } from "../battle/effectIcons";
import { bossTraitInstanceText } from "../data/bossTraits";
import { markAppliesToElf } from "../battle/marks";
import { EffectDescription } from './EffectDescription';
import {skillBannerBottom,skillBannerType as resolveSkillBannerType} from '../battle/skillBanner';
import { RichDescription } from './RichDescription';
import { StatusRegistry } from "../effects/statusRegistry";
import { EFFECT_CATALOG } from "../data/effectCatalog";
import { SkillResources } from './SkillResources';
import { formatCompactHud, formatFullNumber } from '../utils/formatBigNumber';
import { BATTLE_ITEMS, ITEM_CATEGORIES, getItemCategory, ItemCategory, isElfSkillSelectionDisabled, isElfSwitchDisabled, isElfItemDisabled, getNoSwitchTurns } from "../utils/battleHelpers";
import { isZeroPpExempt } from '../battle/ppExemptions';
import { legalActions, skillSelectionBlock } from '../battle/ai/legalActions';
import { isPreparedExtraTarget } from '../battle/extraAttackTargets';
import { SkillActionArea } from './battle/SkillActionArea';
import { searchList } from '../utils/textSearch';
import { classifyLog, filterByMode, mergeExtraActions, toTraditional, turnDigests, damageTone, extractAmount, elfNamesIn, type LogMode, type BattleLogRow } from '../battle/logClassifier';
import { LOG_PAGE_SIZE, maskLogRows, buildLogPipeline } from '../battle/logView';
import { useBattleLayoutPrefs, useWideEnoughForGameLayout, TypeSlot, FifthMedallion, typeAccent, BATTLE_GAME_SKINS } from './battle/gameHud';
import { effectDefinitionEntries } from '../battle/effectSources';
import {exclusiveTraitGlyph} from '../battle/exclusiveTraitPresentation';
import {interstellarBattleSkin} from '../modes/interstellar/presentation';
import { switchRestrictions, switchTargetRestriction, itemRestrictions, restrictionText, type ActionRestriction } from '../battle/actionRestrictions';

const BagElfPickerModal = lazy(() => import("./battle/BagElfPickerModal"));
const StatusBadgePanel=lazy(()=>import('./StatusBadgePanel').then(m=>({default:m.StatusBadgePanel})));
// 詳情分頁才用到，與異常面板一樣延後載入（2026-12-14 戰鬥頁預算）。
const StatStagePanel=lazy(()=>import('./StatStagePanel').then(m=>({default:m.StatStagePanel})));
const ShieldBarrierPanel=lazy(()=>import('./ShieldBarrierPanel').then(m=>({default:m.ShieldBarrierPanel})));
const BattleResult = lazy(() => import('./battle/BattleResult').then(m=>({default:m.BattleResult})));
const SpecialBattleEndDialog = lazy(() => import('./BattleEndDialog').then(m=>({default:m.SpecialBattleEndDialog})));
const BattleLoadoutDetails = lazy(() => import('./battle/BattleLoadoutDetails').then(m=>({default:m.BattleLoadoutDetails})));
const StatusInspector = lazy(() => import('./StatusInspector').then(m => ({default:m.StatusInspector})));
const ElfReadOnlyProfile = lazy(() => import('./ElfReadOnlyProfile').then(m => ({default:m.ElfReadOnlyProfile})));
const detailLoading = <p role="status" className="p-3 text-slate-400">載入詳細資料…</p>;

interface BattleScreenUIProps {
  interstellarVariant?:import('../modes/interstellar/presentation').InterstellarVariant;
  turnClock?: React.ReactNode;
  paused?: boolean;
  onPauseToggle?: () => void;
  specialMode?: "destiny" | "interstellar";
  fieldId?:string;
  loadouts?: Record<"p1" | "p2", BattleLoadout>;
  onSkillSelect: (side: "p1" | "p2", skill: Skill) => void;
  onSwitchElf: (side: "p1" | "p2", index: number) => void;
  onUseItem: (side: "p1" | "p2", item: BattleItem) => void;
  /** 空過：放棄本回合行動（全部封鎖時避免卡死）。 */
  onPass?: (side: "p1" | "p2") => void;
  /** 特殊模式的藥劑次數（星際探索）；未提供＝不限 */
  potionLimit?: { left: number; max: number };
  onReset: () => void;
  onBackToMenu: () => void;
  onAutoBattleToggle: () => void;
  activeSkillAnim: any;
  floatingDamagePopups: any[];
  consoleShake: any;
  /** 幻化變身中的一側（播放層 morphSide） */
  illusionMorph?: { p1: boolean; p2: boolean };
  damageDealt: Record<string, number>;
  /** 傷害帳本（結算畫面用） */
  ledger?: DamageLedger;
  battleMode?: string;
  formatLabel?: string;
  /** 系列賽／天梯結算說明。 */ matchNote?: string;
  /** 系列賽下一局（回到選禁沿用場次）。 */ onNextGame?: () => void;
  /** 系列賽是否已結束。 */ seriesOver?: boolean;
  /** 回首頁前的系列賽確認提示。 */ confirmHome?: string;
  /** 撤退規則（巔峰：第 10 回合起可撤退、撤退判負）。 */ retreat?: { allowed: boolean; loss: boolean };
}

const COLORS = ['#06b6d4', '#8b5cf6', '#ec4899', '#f59e0b', '#10b981', '#ef4444'];

const DEFAULT_P1_LAYOUT = { pos: { x: 59.6, y: -5.2 }, size: { width: 636.8, height: 400 }, opacity: 0.95, scale: 1 };
const DEFAULT_P2_LAYOUT = { pos: { x: 734.8, y: -3.6 }, size: { width: 598.4, height: 406.4 }, opacity: 0.95, scale: 1.1 };
const DEFAULT_TACTICAL_LAYOUT = { pos: { x: 161.2, y: 414 }, size: { width: 1199.2, height: 320 }, opacity: 0.95, scale: 1.1 };

const COUNTER_LABELS: Record<string, string> = {
      p1delufatalresistturns: "致死防護能量",
      p2delufatalresistturns: "致死防護能量",
      fatalresistturns: "不屈守護回合",
      opeiacombobonus: "蟲印共鳴疊加",
      opeiaskilltypesused: "已用技能類型型態",
      roundcount: "已歷經回合",
      actioncount: "累計出手次數",
      damageinflicted: "累計造成傷害",
      damagetaken: "累計承受傷害",
      healcount: "回復施展計數"
    };


const LOG_RENDER_LIMIT = 150;
const PHASE_LABEL: Record<string, string> = {
  p1_select: "選擇指令", p2_select: "對手選擇", resolving: "結算中",
  forced_switch_p1: "請換人", forced_switch_p2: "對手換人", forced_switch_both: "雙方換人", game_over: "戰鬥結束",
};
/** 雙人同屏（DSH 20261019）：PVP 下雙方都是玩家——p2 不是「對手」而是玩家二。 */
const PHASE_LABEL_PVP: Record<string, string> = {
  ...PHASE_LABEL, p2_select: "P2 選擇指令", forced_switch_p2: "P2 請換人",
};

/**
 * 2026-11-02：抗性顯示格式（傷害抗性在前，異常抗性在後）。
 * 傷害抗性＝致命／固定／百分比三項（0–35%）；異常抗性＝6 槽位 + 5% 全免。
 */
function formatResistanceShort(r?: { damageResist?: any; statusResist?: any }): string {
  const d = r?.damageResist;
  if (!d) return "抗性";
  const parts: string[] = [];
  if (d.crit) parts.push(`致${d.crit}%`);
  if (d.fixed) parts.push(`固${d.fixed}%`);
  if (d.percent) parts.push(`百${d.percent}%`);
  return parts.length ? parts.join(" ") : "抗性 0";
}

function formatResistanceSummary(r?: { damageResist?: any; statusResist?: any }): string {
  const d = r?.damageResist, s = r?.statusResist;
  const lines: string[] = [];
  lines.push(`致命一擊 ${d?.crit ?? 0}%`);
  lines.push(`固定傷害 ${d?.fixed ?? 0}%`);
  lines.push(`百分比傷害 ${d?.percent ?? 0}%`);
  const slots = (s?.slots || []).filter((x: any) => x?.status && Number(x.rate) > 0);
  lines.push(`異常抗性 ${slots.length} 項${s?.allImmune ? "＋全免5%" : ""}`);
  return lines.join("／");
}

function formatResistanceDetail(r?: { damageResist?: any; statusResist?: any }): string {
  const d = r?.damageResist, s = r?.statusResist;
  const out: string[] = [];
  out.push("【傷害抗性】");
  out.push(`> 致命一擊傷害 -${d?.crit ?? 0}%`);
  out.push(`> 固定傷害 -${d?.fixed ?? 0}%`);
  out.push(`> 百分比傷害 -${d?.percent ?? 0}%`);
  out.push("");
  out.push("【異常抗性】");
  out.push(`> 全免抗性：${s?.allImmune ? "開啟（+5%）" : "關閉"}`);
  const slots = (s?.slots || []).filter((x: any) => x?.status);
  if (!slots.length) {
    out.push("> （未配置異常抗性槽位）");
  } else {
    for (const slot of slots) {
      const base = Number(slot.rate) || 0;
      const total = base + (s?.allImmune ? 5 : 0);
      out.push(`> ${slot.category === "control" ? "控制類" : "弱化類"}【${slot.status}】：${base}%${s?.allImmune ? `（含全免 ${total}%）` : ""}`);
    }
  }
  out.push("");
  out.push("抗性可減少受到的固定傷害、百分比傷害、致命傷害，並依機率免疫對應異常。");
  return out.join("\n");
}

/** 技能的固有效果（■）：Kit 固有條目／技能屬性；無 Kit 時取描述中以 ■ 開頭的行。供轉化浮窗統計。 */
function inherentEffectLines(skill: any): string[] {
  const kit: any[] = Array.isArray(skill?.kit) ? skill.kit : [];
  const fromKit = kit.filter(e => e?.role === 'innate' || e?.codeId === 'skill_property').map(e => String(e.customText || '').replace(/^[■◇🎯]\s*/, '').trim()).filter(Boolean);
  const lines = fromKit.length ? fromKit : String(skill?.description || '').split(/\r?\n/).filter(l => l.trim().startsWith('■')).map(l => l.replace(/^\s*■\s*/, '').trim()).filter(Boolean);
  return [...new Set(lines)].filter(l => !isFrameValueText(l));
}

/** 戰鬥畫面：先固定隱匿可見性模式（PVE／PVP），子元件（頭像、詳情、選擇器）共用同一個判斷。 */
export function BattleScreenUI(props: BattleScreenUIProps) {
  return <BattleViewModeContext.Provider value={toViewMode(props.battleMode)}><BattleScreenBody {...props} /></BattleViewModeContext.Provider>;
}

function BattleScreenBody(props: BattleScreenUIProps) {
  const animationRate=useAnimationSpeed();
  const battle = useContext(BattleContext);
  if (!battle) return null;

  const { 
    p1, p2, p1Team, p2Team, turnNumber, logs, phase, isAutoBattle, 
    p1ActiveIndex, p2ActiveIndex, winner,
    p1SelectedSkill, p1LastDamage, p2LastDamage, lastDamage, p1TurnStats, p2TurnStats,
    p1StartHp, p2StartHp, lastActionInfo,
    damageDealt, p1Marks, p2Marks, p1Timers, p2Timers
  } = battle;
  // 雙人同屏（DSH 20261019）：當前操作側——PVP 依 phase，PVE 恆 p1。
  // 雙人連線：Context 固定給本機這一側（activeControlSide）；其他模式與原本相同。
  const actSide: "p1" | "p2" = localControlSide(props.battleMode,phase,battle.activeControlSide);
  const isLocalPvp = props.battleMode === 'PVP';
  // 隱匿可見性：模式固定後，所有顯示點一律走 hid()（viewer×owner×mode 的單一判斷）。
  const viewMode = toViewMode(props.battleMode);
  const hid = (e: Pick<Elf, 'isConcealed'> | null | undefined, side: 'p1' | 'p2') => hiddenFromViewer(e, side, viewMode);
  // 操作側的活體資料（技能列/隊伍/藥劑都讀這組，不再硬編碼 p1）
  const actElf = actSide === 'p2' ? p2 : p1;
  const actTeam = actSide === 'p2' ? (p2Team || []) : (p1Team || []);
  const teamBagEntries = actTeam.map((elf, idx) => ({ elf, idx }))
    .sort((a, b) => Number(!!a.elf?.isExtra) - Number(!!b.elf?.isExtra));
  const actActiveIndex = actSide === 'p2' ? p2ActiveIndex : p1ActiveIndex;
  const actSelectedSkill = actSide === 'p2' ? (battle as any).p2SelectedSkill : p1SelectedSkill;
  const actInventory = actSide === 'p2' ? (battle as any).p2ItemInventory : (battle as any).p1ItemInventory;
  const actPhaseSelect = actSide === 'p2' ? 'p2_select' : 'p1_select';
  const skillViewKey = `${actSide}:${phase}:${actElf.battleId || actElf.id}:${winner || ''}`;

  // 隱匿：敵方隱匿精靈的名稱、技能、魂印與特質名稱在所有文字中改為未知。
  const fogTerms = useMemo(() => viewerMaskTermsForMode(p1Team || [], p2Team || [], viewMode), [p1Team, p2Team, viewMode]);
  // 本地對戰畫面以 P1 為己方視角：魘味只改顯示，不觸碰戰鬥狀態資料。
  const disguiseBattleStates = Object.entries(getStatuses(p1) || {}).some(([name, turns]) =>
    (name === '魘味' || name === '魘昧') && Number(turns) > 0
  );

  // 魘昧：己方看到的文字中，異常狀態名稱一律顯示為魘昧。
  const nightmareStatusPattern = useMemo(() => new RegExp(`【(${Object.keys(StatusRegistry).filter(k => k.length >= 2 && !/魘/.test(k)).map(k => k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})】`, 'g'), []);
  const fog = (text?: string) => {
    const masked = maskViewerText(text, fogTerms);
    return disguiseBattleStates ? masked.replace(nightmareStatusPattern, '【魘昧】') : masked;
  };

  // 防卡頓：傷害圖表按 damageDealt 緩存，避免每 effect 重算重繪（recharts 整圖重渲染是卡頓主因之一）。
  const chartData = useMemo(() => Object.entries(damageDealt || {}).map(([name, value]) => ({
    name: maskViewerText(name, fogTerms),
    value: Number(value)
  })).filter(d => d.value > 0), [damageDealt, fogTerms]);

  // 結算畫面：不可見方的隱匿精靈名稱、技能名、頭像一律以未知替代（戰後仍不揭曉）。
  const resultSummary = useMemo(() => winner && props.ledger ? maskViewerDeep(summarizeLedger(props.ledger, turnNumber), fogTerms) : null, [winner, props.ledger, turnNumber, fogTerms]);
  const resultTeams = useMemo(() => ({
    p1: (p1Team || []).map(e => e && maskElfIdentity(e, 'p1', viewMode)),
    p2: (p2Team || []).map(e => e && maskElfIdentity(e, 'p2', viewMode)),
  }), [p1Team, p2Team, viewMode]);

  const totalDamage = useMemo(() => chartData.reduce((acc, curr) => acc + curr.value, 0), [chartData]);

  const [tacticalTab, setTacticalTab] = useState<"SKILLS" | "TEAM" | "ITEMS" | "EFFECTS">("SKILLS");
  const [pickingItem, setPickingItem] = useState<BattleItem | null>(null);
  // 只能被放入的道具（如幻化指令）持有數為 0 時不顯示。
  const shownItems = useMemo(() => BATTLE_ITEMS.filter(it => !it.grantOnly || (battle[`${actSide}ItemInventory`]?.[it.id]?.left || 0) > 0), [battle.p1ItemInventory,battle.p2ItemInventory,actSide]);
  const [hoveredSkill, setHoveredSkill] = useState<Skill | null>(null);
  const [hoveredSkillAnchor, setHoveredSkillAnchor] = useState<{ x: number; y: number; top?: number; bottom?: number } | null>(null);
  const [hoveredSoulMark, setHoveredSoulMark] = useState<{name: string, desc: string} | null>(null);
  const [modalContent, setModalContent] = useState<{ title: string; content?: string; body?: React.ReactNode; icon?: string } | null>(null);
  const [tooltipPos, setTooltipPos] = useState({ x: 0, y: 0 });
  const [showResist, setShowResist] = useState<Record<"p1" | "p2", boolean>>({ p1: false, p2: false });
  const [showTurnStats, setShowTurnStats] = useState<Record<"p1" | "p2", boolean>>({ p1: false, p2: false });
  const [showStatStages, setShowStatStages] = useState<Record<"p1" | "p2", boolean>>({ p1: true, p2: true });
  const [showShields, setShowShields] = useState<Record<"p1" | "p2", boolean>>({ p1: true, p2: true });

  const [showDisplaySettings, setShowDisplaySettings] = useState(false);
  // 原廠風版面（2026-11-07）：偏好、選單與確認框狀態；實用風不使用。
  const layoutPrefs = useBattleLayoutPrefs();
  const wideEnough = useWideEnoughForGameLayout();
  const gameLayout = layoutPrefs.style === 'game' && wideEnough;
  const [passMode, setPassModeState] = useState<PassMode>(() => readPassMode());
  useEffect(() => { const on = (e: Event) => setPassModeState((e as CustomEvent).detail === 'manual' ? 'manual' : 'auto'); window.addEventListener('seer-pass-mode', on); return () => window.removeEventListener('seer-pass-mode', on); }, []);
  const canPass = !!props.onPass && phase === actPhaseSelect && !winner && !props.paused;
  const doPass = () => { if (canPass) props.onPass!(actSide); };
  const passOnly = canPass && legalActions(battle, actSide, false, props.potionLimit?.left).every(action => action.kind === 'wait');
  const isExtraTarget = (side: 'p1' | 'p2', elf: Elf) => isPreparedExtraTarget(side === 'p1' ? p2 : p1, side, elf, side === 'p1' ? p1 : p2);
  const extraTargetLegend = (p1Team.some(e => e && isExtraTarget('p1', e)) || p2Team.some(e => e && isExtraTarget('p2', e)))
    ? <span className="text-[10px] text-rose-300" data-extra-target-legend>◎ 額外攻擊目標（僅技能傷害）</span> : null;
  const togglePassMode = () => writePassMode(passMode === 'auto' ? 'manual' : 'auto');
  const [gBenchFocus, setGBenchFocus] = useState<number | null>(null);
  const battlefield = resolveBattlefield(props.specialMode, battle.battleFormat,props.fieldId);
  const fieldButton = <BattlefieldStatus center={battlefield} p1={battle.p1RegistryState} p2={battle.p2RegistryState} round={turnNumber}
    onInspect={field=>setModalContent({title:field.name,content:field.description})}
    environment={battle.fieldEnvironment} onInspectEnvironment={()=>battle.fieldEnvironment&&setModalContent({title:'場地環境',body:<EnvironmentCard env={battle.fieldEnvironment}/>})}/>;
  const loadoutButton = (side: "p1" | "p2") => <button type="button" data-battle-loadout={side} className="bt-btn px-1 text-[10px] shrink-0" aria-label={`${side.toUpperCase()} 本場配裝`}
    onClick={() => setModalContent({ title: `${side.toUpperCase()} 本場配裝`, body: <Suspense fallback={detailLoading}><BattleLoadoutDetails loadout={props.loadouts?.[side]} /></Suspense> })}>配裝</button>;
  const gameBenchScroll = useDragScroll<HTMLDivElement>();
  const classicBenchScroll = useDragScroll<HTMLDivElement>();
  const [gTeamView, setGTeamView] = useState<'elves' | 'skills'>('elves');
  // 拖曳換人：ref 保存起點與移動狀態，state 只負責畫面（拖影與放置提示）。
  const gDragRef = useRef<{ idx: number; x: number; y: number; moved: boolean; pointerId: number; suppressClick?: boolean } | null>(null);
  const [gDrag, setGDrag] = useState<{ idx: number; x: number; y: number; moved: boolean; over: boolean } | null>(null);
  const gDropRef = useRef<((idx: number) => void) | null>(null);
  useEffect(() => {
    const overDrop = (x: number, y: number) => !!document.elementFromPoint?.(x, y)?.closest('[data-drop-switch="true"]');
    const move = (e: PointerEvent) => {
      const d = gDragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return;
      d.moved = true;
      setGDrag({ idx: d.idx, x: e.clientX, y: e.clientY, moved: true, over: overDrop(e.clientX, e.clientY) });
    };
    const up = (e: PointerEvent) => {
      const d = gDragRef.current;
      if (!d || e.pointerId !== d.pointerId) return;
      if (d.moved) {
        d.suppressClick = true;
        if (e.type === "pointerup" && overDrop(e.clientX, e.clientY)) gDropRef.current?.(d.idx);
        setTimeout(() => { if (gDragRef.current === d) gDragRef.current = null; }, 0);
      } else gDragRef.current = null;
      setGDrag(null);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); };
  }, []);
  const [gConfirmRetreat, setGConfirmRetreat] = useState(false);
  const [gInspector, setGInspector] = useState(false);
  const [selectedElfDetail, setSelectedElfDetail] = useState<{ elf: Elf; side: "p1" | "p2"; idx: number } | null>(null);

  const DEFAULT_SECTION_VISIBILITY = {
    turnStats: true,
    statStages: true,
    shieldBarrier: true,
    statusAndImmunity: true,
    turnEffects: true,
    countEffects: true,
    marks: true,
  };

  const SECTION_LABELS: Record<string, string> = {
    turnStats: "本回合統計",
    statStages: "能力等級狀態",
    shieldBarrier: "精靈護盾與護罩",
    statusAndImmunity: "異常狀態與免疫",
    turnEffects: "回合類與其他計時",
    countEffects: "次數效果",
    marks: "印記與特質",
  };

  const [sectionVisibility, setSectionVisibility] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem('seer_section_visibility');
      if (saved) return { ...DEFAULT_SECTION_VISIBILITY, ...JSON.parse(saved) };
    } catch (e) {}
    return DEFAULT_SECTION_VISIBILITY;
  });

  type DetailTab = "STATS" | "SHIELDS" | "STATUSES" | "MARKS" | "TIMERS" | "SUMMARY";
  const [panelTab, setPanelTab] = useState<Record<"p1" | "p2", DetailTab>>({ p1: "SUMMARY", p2: "SUMMARY" });

  useEffect(() => {
    try {
      localStorage.setItem('seer_section_visibility', JSON.stringify(sectionVisibility));
    } catch (e) {}
  }, [sectionVisibility]);

  // Auto-switch to TEAM tab when forced to switch
  useEffect(() => {
    if (phase === "forced_switch_p1" || phase === "forced_switch_both") {
      setTacticalTab("TEAM");
    }
  }, [phase]);

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [cardOpen, setCardOpen] = useState<Record<"p1" | "p2", boolean>>({ p1: false, p2: false });
  const [logOpen, setLogOpen] = useState(() => typeof window === "undefined" || (window.innerWidth >= 640 && window.innerHeight > 560));
  const [logPage, setLogPage] = useState(1);
  const [logFollow, setLogFollow] = useState(true);
  const [logCopied, setLogCopied] = useState(false);
  const [logQuery, setLogQuery] = useState("");
  const [logElfFilter, setLogElfFilter] = useState<string | null>(null);
  const [logMode, setLogMode] = useState<LogMode>(() => { try { return (localStorage.getItem("battleLogMode") as LogMode) || "full"; } catch { return "full"; } });
  const applyLogMode = (m: LogMode) => { setLogMode(m); try { localStorage.setItem("battleLogMode", m); } catch {} setLogPage(1); setLogFollow(true); };
  const [itemCat, setItemCat] = useState<ItemCategory | "all">("all");
  const [itemQuery, setItemQuery] = useState("");
  const [itemNotice, setItemNotice] = useState("");
  const [itemPeek, setItemPeek] = useState<string | null>(null);
  const itemPointerRef = useRef<string>('mouse');
  useEffect(() => { if (!itemNotice) return; const t = setTimeout(() => setItemNotice(""), 2600); return () => clearTimeout(t); }, [itemNotice]);
  // 轉化技能：預設顯示原技能；循環圖示移上（或觸控點一下釘住）時顯示轉化後技能。
  const [convHover, setConvHover] = useState<number | null>(null);
  const [convPinned, setConvPinned] = useState<Record<number, boolean>>({});
  // 道具搜尋：名稱、說明、附加／解除的異常名；空白分隔＝全部符合。
  const queriedItems = useMemo(() => searchList(shownItems, itemQuery, (it: typeof shownItems[number]) => ({ title: it.name,
    tags: [...(it.inflictStatuses || []).map(x => x.name), ...(it.selfStatuses || []).map(x => x.name), ...(it.cureStatuses || [])], body: [it.description] })),
  [shownItems, itemQuery]);
  const [spriteMode, setSpriteMode] = useState<"show" | "dim" | "hide">(() => { try { return (localStorage.getItem("battleSpriteMode") as any) || "show"; } catch { return "show"; } });
  useEffect(() => { try { localStorage.setItem("battleSpriteMode", spriteMode); } catch {} }, [spriteMode]);
  const [hudOpacity, setHudOpacity] = useState(() => parseFloat(localStorage.getItem('hudOpacity') || "0.95"));
  const [showSettings, setShowSettings] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current && logFollow) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs, logOpen, sidebarOpen, logFollow]);
  
  const battleRootRef = useRef<HTMLDivElement>(null);
  const fieldRef = useRef<HTMLDivElement>(null);
  const [fieldSize, setFieldSize] = useState({ w: 0, h: 0 });
  const hudRefs = useRef<Record<"p1" | "p2", HTMLDivElement | null>>({ p1: null, p2: null });
  // 場地可用高度＝場地高 − 被上方 HUD／狀態列佔去的部分（立繪不得與資訊重疊）
  const [fieldReserve, setFieldReserve] = useState(0);
  useEffect(() => {
    const el = fieldRef.current; if (!el) return;
    const update = () => {
      setFieldSize(prev => prev.w === el.clientWidth && prev.h === el.clientHeight ? prev : { w: el.clientWidth, h: el.clientHeight });
      const top = el.getBoundingClientRect().top;
      // 只量頭像卡片底緣；狀態晶片區是浮層（有最大高度、區內捲動），不佔立繪高度（battle/hudReserve.ts）。
      const bottoms = (["p1", "p2"] as const).map(k => hudRefs.current[k]?.querySelector('[data-hud]')?.getBoundingClientRect().bottom ?? 0);
      const r = hudFieldReserve(Math.max(...bottoms) - top);
      setFieldReserve(prev => Math.abs(prev - r) < 4 ? prev : r);
    };
    update();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
    ro?.observe(el);
    (["p1", "p2"] as const).forEach(k => { const h = hudRefs.current[k]; if (h) ro?.observe(h); });
    return () => ro?.disconnect();
  }, []);

  const renderPopups = (side: "p1" | "p2") => (
                <AnimatePresence>
                  {(battle.floatingDamagePopups || props.floatingDamagePopups || [])
                    .filter((p: any) => p.side === side && (!p.elfId || p.elfId === ((side === 'p1' ? p1 : p2).battleId || (side === 'p1' ? p1 : p2).id)))
                    .map((pop: any) => {
                      const visual = damagePopupStyle(pop.type);
                      const label = damagePopupLabel(pop.label);
                      const isSkillHit = visual.skill;
                      const eff = pop.effectiveness as string | undefined;
                      // 跳字外觀（原廠風字體與配色；動畫軌跡不變）：Miss／技能無效同一種、附加效果失效為標籤、致命一擊另加官方圖示與星芒。
                      const kind = pop.type === 'notice' ? (pop.noticeKind || 'notice') : pop.isCrit && isSkillHit ? 'crit' : visual.variant;
                      const tags: string[] = Array.isArray(pop.tags) ? pop.tags : [];
                      if (kind === 'addInvalid') return (
                        <motion.div key={pop.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                          transition={{ duration: 0.2/animationRate }} className="flex flex-col items-center" data-battle-popup={pop.type} data-popup-kind={kind} data-presentation-id={pop.id} data-elf-id={pop.elfId}>
                          <span className="bpop-tag bpop-tag-lg">{fog(pop.text)}</span>
                        </motion.div>
                      );
                      return (
                        <motion.div
                          key={pop.id}
                          initial={{ opacity: 0, y: 14, scale: 0.6 }}
                          animate={{ opacity: 1, y: 0, scale: [0.6, kind === 'crit' ? 1.3 : 1.18, 1] }}
                          exit={{ opacity: 0, y: -18, scale: 0.95 }}
                          transition={{ duration: 0.28/animationRate, ease: "easeOut" }}
                          className="relative flex flex-col items-center gap-0.5"
                          data-battle-popup={pop.type}
                          data-popup-kind={kind}
                          data-presentation-id={pop.id}
                          data-elf-id={pop.elfId}
                        >
                          {kind === 'crit' && <span className="bpop-burst" aria-hidden="true" />}
                          {(eff && isSkillHit) || label || pop.isCrit ? (
                            <div className="relative flex items-center gap-1">
                              {eff && isSkillHit && <span className="bpop-eff" data-effectiveness={eff}>{eff}</span>}
                              {pop.isCrit && isSkillHit && <span className="bpop-crit-label"><ChainImage urls={['/seer/buff/36.png']} className="h-5 w-5 object-contain" />致命一擊</span>}
                              {label && <span className="bpop-label">{fog(label)}</span>}
                              {pop.isCrit && !isSkillHit && !label && <span className="bpop-label">暴擊</span>}
                            </div>
                          ) : null}
                          <span className={`bpop bpop-${kind} ${isSkillHit ? 'text-5xl' : 'text-3xl'} font-black tabular-nums max-w-[11ch] truncate ${visual.colorClass}`}>{fog(pop.text)}</span>
                          {tags.map((t, i) => <span key={i} className="bpop-tag">{fog(t)}</span>)}
                        </motion.div>
                      );
                    })}
                </AnimatePresence>
  );

  const renderElfDetails = (side: "p1" | "p2", elf: Elf) => {
    // 隱匿：敵方視角不展示能力等級、防護、異常、印記與計時效果。
    if (hid(elf, side)) return <div className="text-[11px] text-slate-400 p-2 rounded border border-slate-800 bg-slate-900/60">{UNKNOWN_EFFECT}</div>;
    const isP1 = side === "p1";
    const effectViews = activeEffectViews(elf,
      (isP1 ? p1Marks : p2Marks) || [],
      (isP1 ? p1Timers : p2Timers) || [],
      (isP1 ? battle.p1RegistryState : battle.p2RegistryState) || {},
      stateSignSourceText(isP1 ? p1 : p2, isP1 ? p2 : p1, side, viewMode),
    );
    const renderEffectGroup = (effects: BattleEffectViewModel[], emptyHint: string) => (
      effects.length ? (
        <div className="flex flex-wrap gap-1">
          {effects.map(effect => (
            <button
              type="button"
              key={effect.id}
              onClick={() => setModalContent({ title: fog(effect.label), content: fog(describeEffectMeta(effect)), icon: effect.icon })}
              className={`px-1.5 py-0.5 rounded border text-[9px] font-bold transition-colors hover:brightness-125 ${
                effectChipClasses(effect)
              }`}
            >
              <ChainImage urls={[effect.icon]} className="inline-block h-5 w-5 mr-1 object-contain" />
              {effect.category === 'mark' ? '印記 · ' : ''}{fog(`${effect.sourceTag || ''}${effect.label}`)} {effect.countText ?? ''}
            </button>
          ))}
        </div>
      ) : <span className="text-[9px] text-slate-600">{emptyHint}</span>
    );
    return (
      <div className="space-y-3">
            {/* 資訊分類按鈕列 (Categorized Info Tabs) */}
            <div className="flex items-center gap-1 overflow-x-auto custom-scrollbar pb-1 border-b border-slate-800/80 mb-2 select-none">
              {[
                { key: 'SUMMARY', label: '⚔️ 統計' },
                { key: 'STATS', label: '📊 能力' },
                { key: 'SHIELDS', label: '🛡️ 防護' },
                { key: 'STATUSES', label: '🔮 異常與抗性' },
                { key: 'MARKS', label: '✦ 印記' },
                { key: 'TIMERS', label: '◷ 計時效果' },
              ].map((t) => {
                const isActive = panelTab[side] === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setPanelTab((prev) => ({ ...prev, [side]: t.key as DetailTab }))}
                    data-battle-detail-tab={t.key}
                    className={`px-2 py-0.5 rounded text-[10px] font-bold transition-all whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/50 shadow-sm'
                        : 'bg-slate-900/60 text-slate-400 hover:text-slate-200 border border-slate-800'
                    }`}
                  >
                    {t.label}
                  </button>
                );
              })}
            </div>

            {panelTab[side] === 'SUMMARY' && sectionVisibility.turnStats && (() => {
              const stats = side === 'p1' ? p1TurnStats : p2TurnStats;
              const typeConfig: Record<string, { label: string; color: string }> = {
                skill:   { label: '⚔️技能傷害', color: 'text-red-300 bg-amber-950/80 border border-red-700/80' },
                crit:    { label: '💥致命一擊', color: 'text-amber-200 bg-red-950/90 border border-red-500 shadow-[0_0_10px_rgba(239,68,68,0.5)]' },
                fixed:   { label: '💗固定傷害', color: 'text-pink-300 bg-pink-950/80 border border-pink-700/80' },
                percent: { label: '💗百分比傷害', color: 'text-pink-300 bg-pink-950/80 border border-pink-700/80' },
                true:    { label: '⚡真實傷害', color: 'text-white bg-slate-900 border border-slate-200 shadow-[0_0_8px_rgba(255,255,255,0.6)]' },
                absorb:  { label: '⚡真實傷害', color: 'text-white bg-slate-900 border border-slate-200 shadow-[0_0_8px_rgba(255,255,255,0.6)]' },
                heal:    { label: '💚回復體力', color: 'text-emerald-300 bg-emerald-950/80 border border-emerald-700/80' },
                adjust_up:   { label: '🔄體力調整', color: 'text-cyan-200 bg-cyan-950/80 border border-cyan-700/80' },
                adjust_down: { label: '🔄體力調整', color: 'text-cyan-200 bg-cyan-950/80 border border-cyan-700/80' },
              };
              const lastCfg = stats?.lastType ? typeConfig[stats.lastType] : null;
              const lastValue = stats?.lastAmount !== undefined ? stats.lastAmount : 0;

              return (
                <div className="mb-2">
                  <div
                    onClick={() => setShowTurnStats(prev => ({ ...prev, [side]: !prev[side] }))}
                    className="flex justify-between items-center mb-1 cursor-pointer hover:bg-slate-800/40 p-1 rounded transition-colors border border-transparent hover:border-slate-800"
                  >
                    <span className="text-[10px] text-orange-400 font-black uppercase tracking-widest flex items-center gap-1 select-none">
                      ⚔️ 本回合統計 {showTurnStats[side] ? "▼" : "▶"}
                    </span>
                    {lastCfg && lastValue > 0 && (
                      <span className={`text-[9px] px-2 py-0.5 rounded font-black tracking-tight ${lastCfg.color}`}>
                        {lastCfg.label} {stats.lastType === 'heal' || stats.lastType === 'adjust_up' ? `+${lastValue}` : `-${lastValue}`}
                      </span>
                    )}
                  </div>

                  {showTurnStats[side] && (
                    <div className="border border-slate-800 rounded-lg bg-slate-950/90 p-2 grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[10px] select-none">
                      <div className="text-red-400 flex justify-between"><span>技能傷害:</span><span className="font-bold">{stats?.skillDmg || 0}</span></div>
                      <div className="text-pink-400 flex justify-between"><span>固定傷害:</span><span className="font-bold">{stats?.fixedDmg || 0}</span></div>
                      <div className="text-pink-400 flex justify-between"><span>百分比:</span><span className="font-bold">{stats?.percentDmg || 0}</span></div>
                      <div className="text-slate-100 flex justify-between"><span>真實傷害:</span><span className="font-bold">{stats?.trueDmg || 0}</span></div>
                      <div className="text-emerald-400 flex justify-between"><span>體力回復:</span><span className="font-bold">{stats?.heal || 0}</span></div>
                      <div className="text-cyan-400 flex justify-between"><span>淨變化:</span><span className="font-bold">{stats?.hpChange > 0 ? '+' : ''}{stats?.hpChange || 0}</span></div>
                    </div>
                  )}
                </div>
              );
            })()}
            
            <div className="space-y-3">
              {/* Stat Stage Panel */}
              {panelTab[side] === 'STATS' && sectionVisibility.statStages && (
                <div><Suspense fallback={detailLoading}>
                  <StatStagePanel
                    elf={elf}
                    disguiseAsNightmare={disguiseBattleStates}
                    isExpanded={showStatStages[side]}
                    onToggleExpand={() => setShowStatStages(prev => ({ ...prev, [side]: !prev[side] }))}
                  />
                </Suspense></div>
              )}

              {/* Shield and Barrier Panel */}
              {panelTab[side] === 'SHIELDS' && sectionVisibility.shieldBarrier && (
                <div><Suspense fallback={detailLoading}>
                  <ShieldBarrierPanel
                    elf={elf}
                    isExpanded={showShields[side]}
                    onToggleExpand={() => setShowShields(prev => ({ ...prev, [side]: !prev[side] }))}
                  />
                </Suspense></div>
              )}

              {panelTab[side] === 'STATUSES' && sectionVisibility.statusAndImmunity && (
                <div>
                    <span className="text-[10px] text-rose-500 font-black uppercase tracking-widest block mb-1">異常狀態與免疫:</span>
                    <Suspense fallback={detailLoading}><StatusBadgePanel elf={elf} registryState={isP1 ? battle.p1RegistryState : battle.p2RegistryState} disguiseAbnormalStatuses={disguiseBattleStates} categoryFilter={["CONTROL", "WEAKENING", "RESTRICTIVE", "EVOLUTIONARY", "AUXILIARY", "BOSS_ONLY"]} emptyHint="無異常狀態" /></Suspense>
                </div>
              )}

              {/* Resistances Summary */}
              {panelTab[side] === 'STATUSES' && elf.resistances && (
                <div>
                  <div 
                    onClick={() => setShowResist(prev => ({ ...prev, [side]: !prev[side] }))}
                    className="flex justify-between items-center mb-1 cursor-pointer hover:bg-slate-800/40 p-1 rounded transition-colors border border-transparent hover:border-slate-800"
                  >
                    <span className="text-[10px] text-teal-400 font-black uppercase tracking-widest flex items-center gap-1 select-none">
                      🛡️ 抗性配置 {showResist[side] ? "▼" : "▶"}
                    </span>
                    {elf.resistances.statusResist?.allImmune && (
                      <span className="text-[8px] px-1 bg-teal-950/40 border border-teal-800/30 rounded text-teal-300 font-bold scale-90 origin-right select-none">
                        5% 全免已啟動
                      </span>
                    )}
                  </div>
                  
                  {/* 3x3 Grid Table */}
                  {showResist[side] && (
                    <div className="border border-slate-800 rounded bg-slate-950/70 overflow-hidden font-mono text-[9px]">
                      {/* Table Header */}
                      <div className="grid grid-cols-3 bg-slate-900/90 border-b border-slate-800 text-slate-400 font-black py-0.5 px-1.5 text-center tracking-wider scale-95">
                        <div>傷害抗性</div>
                        <div>控制抗性</div>
                        <div>弱化抗性</div>
                      </div>
                      
                      {/* Table Rows */}
                      {(() => {
                        const controlSlots = (elf.resistances.statusResist?.slots || []).filter(s => s.category === 'control' && s.status);
                        const weakeningSlots = (elf.resistances.statusResist?.slots || []).filter(s => s.category === 'weakening' && s.status);
                        const bonus = elf.resistances.statusResist?.allImmune ? 5 : 0;
                        
                        const rowData = [
                          {
                            dmg: `固傷 ${elf.resistances.damageResist?.fixed || 0}%`,
                            ctrl: controlSlots[0] ? `${controlSlots[0].status} ${controlSlots[0].rate + bonus}%` : "無",
                            weak: weakeningSlots[0] ? `${weakeningSlots[0].status} ${weakeningSlots[0].rate + bonus}%` : "無"
                          },
                          {
                            dmg: `百分比 ${elf.resistances.damageResist?.percent || 0}%`,
                            ctrl: controlSlots[1] ? `${controlSlots[1].status} ${controlSlots[1].rate + bonus}%` : "無",
                            weak: weakeningSlots[1] ? `${weakeningSlots[1].status} ${weakeningSlots[1].rate + bonus}%` : "無"
                          },
                          {
                            dmg: `致命 ${elf.resistances.damageResist?.crit || 0}%`,
                            ctrl: controlSlots[2] ? `${controlSlots[2].status} ${controlSlots[2].rate + bonus}%` : "無",
                            weak: weakeningSlots[2] ? `${weakeningSlots[2].status} ${weakeningSlots[2].rate + bonus}%` : "無"
                          }
                        ];
                        
                        return rowData.map((row, idx) => (
                          <div key={idx} className="grid grid-cols-3 border-b border-slate-900/50 last:border-0 py-0.5 px-1.5 text-center text-slate-300">
                            <div className="text-cyan-400 font-medium">{row.dmg}</div>
                            <div className={row.ctrl !== "無" ? "text-purple-400" : "text-slate-600 font-normal"}>{row.ctrl}</div>
                            <div className={row.weak !== "無" ? "text-purple-400" : "text-slate-600 font-normal"}>{row.weak}</div>
                          </div>
                        ));
                      })()}
                    </div>
                  )}
                </div>
              )}
              
              {/* Registry States & Marks */}
              {panelTab[side] === 'MARKS' && sectionVisibility.marks && (() => {
                const registryState = isP1 ? battle.p1RegistryState : battle.p2RegistryState;
                const entries = Object.entries(registryState || {}).filter(([key, val]) => {
                  const lowerKey = key.toLowerCase();
                  return COUNTER_LABELS[lowerKey] !== undefined;
                });
                const marks = effectViews.filter(view => view.category === 'mark');
                
                if (entries.length === 0 && (!marks || marks.length === 0)) return null;
                return (
                  <div>
                    <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest block mb-1">印記:</span>
                    <div className="flex flex-wrap gap-1">
                      {renderEffectGroup(marks, '無印記')}
                      {entries.map(([key, val]) => {
                        const lowerKey = key.toLowerCase();
                        const displayVal = String(val);
                        return (
                          <div key={key} className="px-1.5 py-0.5 bg-cyan-950/40 border border-cyan-500/20 rounded flex items-center gap-1.5">
                            <span className="text-[9px] text-cyan-300 font-black">{COUNTER_LABELS[lowerKey]}</span>
                            <span className="text-[10px] font-black text-white">{displayVal}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}
            </div>
          {panelTab[side] === 'TIMERS' && (sectionVisibility.turnEffects || sectionVisibility.countEffects) && (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 border-t border-slate-800/50 pt-3">
               {sectionVisibility.turnEffects && (
                 <div className="space-y-1">
                    <span className="text-[9px] text-slate-500 font-black uppercase">回合類效果:</span>
                    {renderEffectGroup(effectViews.filter(effect => effect.category === "turn"), "無回合類效果")}
                 </div>
               )}
               {sectionVisibility.turnEffects && (
                 <div className="space-y-1">
                    <span className="text-[9px] text-slate-500 font-black uppercase">其他計時:</span>
                    {renderEffectGroup(effectViews.filter(effect => effect.category === "round"), "無其他計時")}
                 </div>
               )}
               <div className="space-y-1">
                  <span className="text-[9px] text-slate-500 font-black uppercase">常駐機制:</span>
                  {renderEffectGroup(effectViews.filter(effect => effect.category === 'mechanism'), '無額外常駐機制')}
               </div>
               {sectionVisibility.countEffects && (
                 <div className="space-y-1">
                    <span className="text-[9px] text-slate-500 font-black uppercase">次數效果:</span>
                    {renderEffectGroup(effectViews.filter(effect => effect.category === "count"), "無次數效果")}
                 </div>
               )}
            </div>
          )}
      </div>
    );
  };

  // 所有訊息文字（含精靈篩選選單、查詢、摘要、複製）先經隱匿遮蔽，DOM 與複製內容都不含隱藏名稱。
  // 效能：日誌最多 400 筆，遮蔽與分類管線只在日誌／遮蔽規則／篩選條件改變時重算（重繪每回合 10 次以上）。
  const maskedLogs = useMemo(() => logOpen ? maskLogRows(logs, fog) : null, [logOpen, logs, fogTerms, disguiseBattleStates, nightmareStatusPattern]);
  const modeLogs = useMemo(() => maskedLogs ? filterByMode(maskedLogs, logMode) : null, [maskedLogs, logMode]);
  const logPipeline = useMemo(() => maskedLogs && modeLogs ? buildLogPipeline(maskedLogs, modeLogs, logElfFilter, logQuery) : null, [maskedLogs, modeLogs, logElfFilter, logQuery]);
  const logPages = Math.max(1, Math.ceil((modeLogs?.length ?? 0) / LOG_PAGE_SIZE));
  const shownPage = logFollow ? logPages : Math.min(logPage, logPages);
  const copyLogs = async () => {
    // 複製當前檢視（DSH 20261019）：簡潔模式＝只複製主行動；查詢/精靈過濾同樣生效。
    const view = logPipeline?.pipeline ?? [];
    const text = view.map(l => `第${l.turn}回合　${fog(toTraditional(l.text))}`).join("\n");
    try { await navigator.clipboard.writeText(text); setLogCopied(true); setTimeout(() => setLogCopied(false), 1500); }
    catch { setModalContent({ title: "對戰訊息（文字）", content: text }); }
  };
  const gotoLogPage = (n: number, where: "top" | "bottom") => {
    const pg = Math.max(1, Math.min(logPages, n));
    setLogFollow(pg >= logPages && where === "bottom");
    setLogPage(pg);
    requestAnimationFrame(() => { const el = scrollRef.current; if (el) el.scrollTop = where === "top" ? 0 : el.scrollHeight; });
  };
  const logTone = (type?: string) =>
    type === "damage" ? "border-l-rose-500 text-rose-100" :
    type === "heal" ? "border-l-emerald-500 text-emerald-100" :
    type === "status" ? "border-l-amber-500 text-amber-100" :
    type === "effect" ? "border-l-indigo-400 text-indigo-100" :
    type === "system" ? "border-l-cyan-400 text-cyan-100" :
    type === "defeat" ? "border-l-slate-400 text-slate-400" :
    type === "p1" ? "border-l-sky-400 text-sky-50" :
    type === "p2" ? "border-l-fuchsia-400 text-fuchsia-50" : "border-l-slate-500 text-slate-200";
  /** 對戰訊息公告欄：分頁、至頂／至底、複製成文字。 */
  const renderBattleLog = () => {
    // 詳略管線（DSH 20261019）：模式 → 精靈 → 查詢 → 合併額外行動 → 分頁；回合摘要另算。
    const { pipeline, digests, elfChoices } = logPipeline!;
    const extraNames = new Set((["p1", "p2"] as const).flatMap(side =>
      (side === "p1" ? p1Team : p2Team).filter(elf => elf?.isExtra && !hid(elf, side))
        .map(elf => fog(elfForViewer(elf, side).name))));
    const targetNames = [...new Set([...elfChoices, ...extraNames])];
    const start = (shownPage - 1) * LOG_PAGE_SIZE;
    let pageLogs: { text: string; type?: string; turn: number }[] = pipeline.slice(start, start + LOG_PAGE_SIZE);
    if (logMode === 'brief') pageLogs = mergeExtraActions(pageLogs, fog(actElf?.name || ''));
    let lastTurn = -1;
    return (
      <div className="bt-panel flex flex-col h-full min-h-0 overflow-hidden" data-battle-log>
        <div className="flex items-center gap-1 px-2.5 py-1.5 border-b whitespace-nowrap [&_.bt-btn]:px-1.5" style={{ borderColor: "var(--bt-line-soft)" }}>
          <span className="bt-title text-sm">對戰訊息</span>
          <span className="text-[11px] bt-muted tabular-nums">{logs.length}</span>
          <span className="flex gap-0.5">
            {([['brief','簡潔'],['damage','傷害'],['full','完整']] as [LogMode,string][]).map(([m,lb]) => (
              <button key={m} className={`bt-btn text-[10px] px-1.5 ${logMode===m?'text-amber-300':'bt-muted'}`} data-log-mode={m}
                onClick={() => applyLogMode(m)} title={m==='brief'?'只顯示主行動':m==='damage'?'主行動＋傷害數值':'全部訊息'}>{lb}</button>
            ))}
          </span>
          <input data-log-query className="bt-btn w-24 text-[11px] px-1.5" placeholder="回合/文字" value={logQuery}
            onChange={e => { setLogQuery(e.target.value); setLogPage(1); }} title="查詢：純文字＝子串；「5 火」＝第5回合含火" />
          <select data-log-elf className="bt-btn text-[11px] px-1" value={logElfFilter || ''}
            onChange={e => { setLogElfFilter(e.target.value || null); setLogPage(1); }} title="只看指定精靈的訊息">
            <option value="">全部精靈</option>
            {targetNames.map(n => <option key={n} value={n}>{n}{extraNames.has(n) ? "（額外精靈）" : ""}</option>)}
          </select>
          <span className="flex-1" />
          <button className="bt-btn" onClick={copyLogs} title="複製全部對戰訊息為文字"><Copy className="w-3.5 h-3.5" />{logCopied ? "已複製" : ""}</button>
          <button className="bt-btn" onClick={() => gotoLogPage(1, "top")} title="至頂">至頂</button>
          <button className="bt-btn" disabled={shownPage <= 1} onClick={() => gotoLogPage(shownPage - 1, "bottom")} title="上一頁">‹</button>
          <span className="text-xs tabular-nums bt-muted min-w-[2.6rem] text-center">{shownPage}/{logPages}</span>
          <button className="bt-btn" disabled={shownPage >= logPages} onClick={() => gotoLogPage(shownPage + 1, "top")} title="下一頁">›</button>
          <button className="bt-btn" onClick={() => gotoLogPage(logPages, "bottom")} title="至底（跟隨最新）">至底</button>
        </div>
        <div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto px-2 py-2 space-y-1 text-[13px] leading-relaxed custom-scrollbar"
          onScroll={e => { const el = e.currentTarget; if (shownPage === logPages) setLogFollow(el.scrollHeight - el.scrollTop - el.clientHeight < 24); }}>
          {pageLogs.map((log, idx) => {
            const head = log.turn !== lastTurn; lastTurn = log.turn;
            return (
              <React.Fragment key={start + idx}>
                {head && (() => { const dg = digests.get(log.turn); return (
                <div className="text-[11px] font-black bt-accent pt-1 tracking-widest flex items-baseline gap-2" data-turn={log.turn}>
                  第 {log.turn} 回合
                  {dg && (dg.totalDamage > 0 || dg.defeats > 0) && <span className="font-normal text-[10px] bt-muted">本回合傷害 {dg.totalDamage.toLocaleString()}{dg.defeats > 0 ? ' · 擊敗 ' + dg.defeats : ''}</span>}
                </div>); })()}
                <div className={`bt-log-line ${logTone(log.type)} ${damageTone(extractAmount(log.text)) || ''}`} data-log-level={classifyLog(log.text, log.type)} data-amount={extractAmount(log.text) ?? undefined}>{fog(toTraditional(log.text))}</div>
              </React.Fragment>
            );
          })}
          {!pageLogs.length && <div className="text-center text-xs bt-muted py-6">尚無對戰訊息</div>}
        </div>
      </div>
    );
  };

  const renderTacticalOther = () => (
    <>
                  {tacticalTab === "TEAM" && (
                    <>
                      <div className="flex items-center gap-2">
                        <div className="w-1 h-4 bg-cyan-500" />
                        <span className="text-xs font-black text-cyan-500 uppercase tracking-widest">點擊精靈頭像以進行切換 (消耗一回合)</span>
                      </div>
                      <div ref={classicBenchScroll.ref} {...classicBenchScroll.bind} tabIndex={0} aria-label="左右捲動精靈" onDragStart={e => e.preventDefault()} className="grid grid-flow-col auto-cols-[minmax(130px,1fr)] overflow-x-auto custom-scrollbar gap-2.5" data-team-side={actSide}>
                        {teamBagEntries.map(({ elf, idx }) => {
                          const isExtra = !!elf.isExtra;
                          const isDead = checkElfDead(elf);
                          const isDeathImmuneActive = !!(elf && elf.currentHp <= 0 && elf.deathImmunity && elf.deathImmunity.deathImmuneTurns > 0);
                          // 不鎖按鈕：不能出戰時點下改看精靈詳情（資訊照樣可看）。
                          const switchBlocked = !isExtra && (idx === actActiveIndex || isDead || (phase === actPhaseSelect && switchRestrictions(battle, actSide).blocked) || (phase === actPhaseSelect && !!switchTargetRestriction(battle, actSide, elf)) || (phase !== actPhaseSelect && !phase.includes("forced_switch")) || (phase === actPhaseSelect && (actSide === 'p1' ? battle.p1RegistryState : battle.p2RegistryState)?.switchPickedRound === (battle.roundNumber ?? battle.turnNumber)));
                          return (
                            <button
                              key={`${actSide}-team-${idx}-${elf.name}`}
                              type="button"
                              aria-disabled={switchBlocked} data-switch-blocked={switchBlocked ? 'true' : undefined}
                              onClick={() => {
                                if (isExtra || switchBlocked) {
                                  if (!hid(elf, actSide)) setSelectedElfDetail({ elf, side: actSide, idx });
                                } else if (phase === actPhaseSelect || phase.includes("forced_switch")) {
                                  props.onSwitchElf(actSide, idx);
                                  setTacticalTab("SKILLS");
                                }
                              }}
                              onMouseEnter={() => {
                                if (elf.soulMark && !hid(elf, actSide)) {
                                  setHoveredSoulMark({ name: elf.soulMark.name, desc: elf.soulMark.description });
                                }
                              }}
                              onMouseLeave={() => setHoveredSoulMark(null)}
                              className={`group relative flex items-center gap-2 text-left bg-slate-900/60 border rounded-xl px-2 py-1.5 transition-all cursor-pointer
                                ${idx === actActiveIndex ? 'border-cyan-500 bg-cyan-950/20 shadow-[0_0_15px_rgba(6,182,212,0.1)] opacity-100 grayscale-0' : isExtra ? 'border-amber-500/40 bg-amber-950/10 shadow-[0_0_10px_rgba(245,158,11,0.05)] hover:border-amber-400' : 'border-slate-800 hover:border-slate-600'} 
                                ${isDead || elf.isVanished ? 'opacity-40 grayscale' : ''}`}
                            >
                               <div className="w-10 h-10 shrink-0 rounded-full overflow-hidden border border-cyan-500/40 bg-slate-900"><ElfAvatar elf={elf} battleSide={actSide} kind="head" className="w-full h-full object-cover" fallbackClassName="w-full h-full flex items-center justify-center text-xl font-black text-slate-300" /></div>
                               <div className="flex-1 min-w-0 flex flex-col gap-0.5">
                               <span className={`text-xs font-black truncate ${isExtra ? 'text-amber-400' : 'text-white'}`}>{hid(elf, actSide) ? UNKNOWN_ELF : elf.name}</span>
                               {!hid(elf, actSide) && <span className="inline-flex items-center gap-1 text-[11px] text-slate-300 truncate"><TypeIcon type={elf.type} size={14} />{elf.type}</span>}
                               <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden">
                                  <div className={`h-full ${getHpBarColor(elf.currentHp, elf.maxHp)}`} style={{ width: `${elf.maxHp > 0 ? (elf.currentHp / elf.maxHp) * 100 : 0}%` }} />
                               </div>
                               <span className="text-[9px] font-bold text-slate-400 leading-none truncate" title={hid(elf, actSide) ? undefined : `${formatFullNumber(elf.currentHp)}/${formatFullNumber(elf.maxHp)}`}>{hid(elf, actSide) ? "？/？" : `${formatCompactHud(elf.currentHp)}/${formatCompactHud(elf.maxHp)}`}</span>
                               </div>
                               {idx === actActiveIndex && (
                                 <div className="absolute -top-1 -right-1 px-1.5 py-0.5 bg-cyan-500 text-[8px] font-black text-white rounded rounded-bl-none">出場中</div>
                               )}
                               {isExtra && (
                                 <div className="absolute -top-1 -left-1 px-1.5 py-0.5 bg-amber-600 text-[8px] font-black text-white rounded rounded-br-none shadow-md ring-1 ring-amber-400/30">額外・不計勝負</div>
                               )}
                               {/* 2026-12-05：個體放逐在切換列也先標示，不必點下去才知道。 */}
                               {!isExtra && idx !== actActiveIndex && !isDead && !elf.isVanished && phase === actPhaseSelect && switchTargetRestriction(battle, actSide, elf) && (
                                 <div className="absolute -top-1 -left-1 px-1.5 py-0.5 bg-violet-700 text-[8px] font-black text-white rounded rounded-br-none shadow-md ring-1 ring-violet-400/40" title="被放逐：無法主動切換上場">🚷 放逐</div>
                               )}
                               {isDeathImmuneActive && !elf.isVanished && (
                                 <div className="absolute inset-0 bg-purple-950/40 rounded-xl flex items-center justify-center border border-purple-500/60 shadow-[inset_0_0_15px_rgba(168,85,247,0.3)] pointer-events-none">
                                   <span className="text-[10px] font-black text-purple-300 uppercase border border-purple-400 px-2 py-0.5 -rotate-12 tracking-widest">庇護中</span>
                                 </div>
                               )}
                               {elf.isVanished ? (
                                 <div className="absolute inset-0 bg-slate-950/80 rounded-xl flex items-center justify-center border border-purple-500/50 shadow-[inset_0_0_15px_rgba(147,51,234,0.3)]">
                                   <span className="text-[10px] font-black text-purple-400 uppercase border border-purple-400 px-2 py-0.5 -rotate-12 tracking-widest">消逝</span>
                                 </div>
                               ) : isDead ? (
                                 <div className="absolute inset-0 bg-black/60 rounded-xl flex items-center justify-center">
                                   <span className="text-[10px] font-black text-rose-500 uppercase border border-rose-500 px-2 py-0.5 -rotate-12">撤退</span>
                                 </div>
                               ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}

                  {tacticalTab === "ITEMS" && (
                    <>
                      {/* 2026-11-02：禁止切換／禁止用藥／用藥反噬 的狀態提示區 */}
                      {(() => {
                        const selfElf = actSide === 'p1' ? p1 : p2;
                        const oppElf = actSide === 'p1' ? p2 : p1;
                        // 2026-11-07：與引擎同一份判斷（狀態＋陣營／個體計時器），列出原因與剩餘回合。
                        void selfElf; void oppElf;
                        const sw = switchRestrictions(battle, actSide), it = itemRestrictions(battle, actSide);
                        const notes: { tone: string; text: string }[] = [];
                        for (const r of it.list) notes.push({ tone: 'text-amber-300 border-amber-500/40 bg-amber-500/10', text: restrictionText(r) });
                        if (it.backlash) notes.push({ tone: 'text-lime-200 border-yellow-500/60 bg-lime-500/10', text: `${restrictionText(it.backlash)}：藥劑效果反轉` });
                        for (const r of sw.list) notes.push({ tone: 'text-rose-300 border-rose-500/40 bg-rose-500/10', text: restrictionText(r) });
                        if (!notes.length) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5" data-lock-hints>
                            {notes.map((n, i) => (
                              <span key={i} className={`px-2 py-0.5 rounded-full border text-[11px] font-black ${n.tone}`}>{n.text}</span>
                            ))}
                          </div>
                        );
                      })()}
                      {props.potionLimit && (
                        <div className={`flex items-center justify-between px-3 py-1.5 rounded-lg border text-xs font-black ${props.potionLimit.left > 0 ? "border-amber-500/40 bg-amber-500/10 text-amber-200" : "border-rose-500/50 bg-rose-950/40 text-rose-300"}`} data-potion-limit>
                          <span>藥劑次數</span>
                          <span className="tabular-nums" title="「特殊」類道具不計次">{props.potionLimit.left} / {props.potionLimit.max}{props.potionLimit.left <= 0 ? "　已用盡（特殊類仍可用）" : ""}</span>
                        </div>
                      )}
                      {itemNotice && <div className="px-3 py-1 rounded-lg border border-rose-500/50 bg-rose-950/60 text-[11px] font-black text-rose-200" role="status" data-item-notice>{itemNotice}</div>}
                      <div className="flex items-center gap-2" data-item-search>
                        <input type="search" value={itemQuery} onChange={e => setItemQuery(e.target.value)} placeholder="搜尋道具（名稱、效果、異常名）"
                          aria-label="搜尋道具"
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-slate-950/70 border border-slate-700 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60" />
                        {itemQuery && <button type="button" onClick={() => setItemQuery("")} className="px-2 py-1 rounded-md text-[11px] font-bold text-slate-300 border border-slate-700 hover:text-white">清除</button>}
                      </div>
                      <div className="flex items-center gap-1.5 flex-wrap" title="使用道具消耗一回合">
                        {[{ key: "all", label: "全部" }, ...ITEM_CATEGORIES].map(c => {
                          const n = c.key === "all" ? queriedItems.length : queriedItems.filter(it => getItemCategory(it) === c.key).length;
                          return (
                            <button key={c.key} onClick={() => setItemCat(c.key as any)} disabled={n === 0}
                              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border transition-colors disabled:opacity-30 ${itemCat === c.key ? "bg-amber-500/20 text-amber-200 border-amber-500/60" : "bg-slate-900/60 text-slate-400 border-slate-700 hover:text-slate-200"}`}>
                              {c.label} <span className="opacity-60">{n}</span>
                            </button>
                          );
                        })}
                      </div>
                      {gameLayout && (() => {
                        // 原廠風：說明收進上方資訊列（移上／觸控點一下顯示），卡片只留名稱與數量／上限。
                        const it = itemPeek ? BATTLE_ITEMS.find(x => x.id === itemPeek) : undefined;
                        return (
                          <div className="btg-itemdesc" data-item-desc={it?.id || undefined} aria-live="polite">
                            {it ? <>
                              <b className="shrink-0">{it.name}</b>
                              <span className="btg-itemdesc-cat">{ITEM_CATEGORIES.find(c => c.key === getItemCategory(it))?.label}</span>
                              <span className="min-w-0 flex-1">{it.description}</span>
                            </> : <span className="opacity-60">移到道具上查看說明（觸控：點一下看說明，再點一下使用）</span>}
                          </div>
                        );
                      })()}
                      <div className={gameLayout ? "grid grid-cols-[repeat(auto-fill,minmax(150px,1fr))] gap-1.5" : "grid grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-2"} data-item-grid>
                        {!queriedItems.some(it => itemCat === "all" || getItemCategory(it) === itemCat) && <div className="col-span-full text-center text-xs text-slate-500 py-4" data-item-empty>找不到符合的道具</div>}
                        {queriedItems.filter(it => itemCat === "all" || getItemCategory(it) === itemCat).map((item, idx) => {
                          const itemLock = itemRestrictions(battle, actSide);
                          const stock = (actInventory ?? (battle as any).p1ItemInventory)?.[item.id];
                          const cat = getItemCategory(item);
                          const tone = cat === "hp" ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/10"
                            : cat === "pp" ? "text-sky-400 border-sky-500/30 bg-sky-500/10"
                            : cat === "cleanse" ? "text-violet-300 border-violet-500/30 bg-violet-500/10"
                            : cat === "hybrid" ? "text-amber-300 border-amber-500/30 bg-amber-500/10"
                            : cat === "regen" ? "text-teal-300 border-teal-500/30 bg-teal-500/10"
                            : cat === "offense" ? "text-lime-300 border-yellow-500/40 bg-lime-500/10"
                            : cat === "inflict" ? "text-fuchsia-300 border-fuchsia-500/30 bg-fuchsia-500/10"
                            : cat === "buff" ? "text-orange-300 border-orange-500/30 bg-orange-500/10"
                            : "text-rose-300 border-rose-500/30 bg-rose-500/10";
                          // 不鎖按鈕：不能用時照樣可看（說明、庫存），點下只顯示原因。
                          const unusable = item.unusable ? '無法被選擇使用' : phase !== actPhaseSelect ? '目前不是選擇階段'
                            : itemLock.blocked ? itemLock.list.map(restrictionText).join('、')
                            : stock?.locked ? '尚未解鎖'
                            : !hasBattleItem((actInventory ?? (battle as any).p1ItemInventory), item.id) ? '已用完'
                            : ((actSide === 'p1' ? battle.p1RegistryState : battle.p2RegistryState)?.itemPickedRound === (battle.roundNumber ?? battle.turnNumber)) ? '本回合已使用道具'
                            : (!!props.potionLimit && props.potionLimit.left <= 0 && item.type !== "special") ? '藥劑次數已用盡' : '';
                          const useItem = () => { if (unusable) { setItemNotice(`${item.name}：${unusable}`); return; } if (item.pickTarget) { setPickingItem(item); return; } props.onUseItem(actSide, item as any); setTacticalTab("SKILLS"); };
                          if (gameLayout) return (
                            <button key={item.id || idx} type="button" className="btg-item" data-cat={cat} data-peek={itemPeek === item.id ? 'true' : undefined}
                              aria-disabled={!!unusable} data-item-unusable={unusable || undefined} aria-label={`${item.name}${unusable ? `（無法使用：${unusable}）` : ''}`}
                              title={unusable ? `無法使用：${unusable}` : undefined}
                              onMouseEnter={() => setItemPeek(item.id)} onFocus={() => setItemPeek(item.id)}
                              onPointerDown={e => { itemPointerRef.current = e.pointerType; }}
                              onClick={() => {
                                // 觸控：第一下只看說明，第二下才使用；滑鼠直接使用。
                                if (itemPointerRef.current === 'touch' && itemPeek !== item.id) { setItemPeek(item.id); return; }
                                useItem();
                              }}>
                              <span className="btg-item-ico"><FlaskConical className="w-4 h-4" /></span>
                              <span className="min-w-0 flex-1 text-left">
                                <span className="block text-xs font-black truncate">{item.name}{itemLock.backlash && <span className="ml-1 text-[10px] text-lime-200" title="藥劑反噬：效果反轉">反噬</span>}</span>
                                <span className="block text-[11px] font-bold tabular-nums" data-item-stock={item.id}>{stock && Number.isFinite(stock.max) ? (item.grantOnly ? `×${stock.left}` : `${stock.left}/${stock.max}`) : '∞'}</span>
                              </span>
                              {unusable && <span className="btg-item-lock" aria-hidden>🚫</span>}
                            </button>
                          );
                          return (
                            <button
                              key={item.id || idx}
                              type="button"
                              onClick={useItem}
                              title={unusable ? `${item.description}\n無法使用：${unusable}` : item.description}
                              aria-disabled={!!unusable} data-item-unusable={unusable || undefined}
                              className={`group flex items-center gap-2.5 bg-slate-900/60 border border-slate-800 hover:border-amber-500/40 rounded-xl px-2.5 py-2 transition-all hover:bg-slate-800 text-left ${unusable ? 'opacity-55 saturate-50 cursor-help' : ''}`}
                            >
                              <div className={`w-8 h-8 shrink-0 rounded-lg flex items-center justify-center border ${tone}`}>
                                <FlaskConical className="w-4 h-4" />
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="text-xs font-black text-white truncate">{item.name}{itemLock.backlash && <span className="ml-1 px-1 rounded text-[10px] text-lime-200 border border-yellow-500/60" title="藥劑反噬：效果反轉">反噬</span>}</div>
                                {stock && Number.isFinite(stock.max) && <div className="text-[11px] font-bold text-amber-200 tabular-nums" data-item-stock={item.id}>{item.grantOnly ? `持有 ×${stock.left}` : `${stock.left}/${stock.max}`}</div>}
                                <div className="text-[10px] text-slate-400 leading-tight truncate">{item.description}</div>
                                {unusable && <div className="text-[10px] font-black text-rose-300 truncate">🚫 {unusable}</div>}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                  {tacticalTab === "EFFECTS" && (
                    <Suspense fallback={detailLoading}><StatusInspector state={battle} /></Suspense>
                  )}
    </>
  );


  const aliveCount = (team: Elf[]) => team.filter((e, i) => e && !e.isExtra && !e.isVanished && !checkElfDead(e)).length;

  const catalogDesc = (c: any, inst: any) => {
    try { return typeof c?.describe === "function" ? c.describe(inst || {}) : (c?.description || ""); } catch { return c?.description || ""; }
  };

  const renderChips = (side: "p1" | "p2", elf: Elf) => {
    if (hid(elf, side)) return (
      <div className="flex flex-wrap gap-1"><span className="px-1.5 py-0.5 rounded border border-slate-600 bg-slate-900/80 text-[10px] text-slate-300">隱匿</span></div>
    );
    type Chip = { key: string; text: string; cls: string; name: string; desc?: string; icon?: string; stageLabel?: string; stageValue?: string; count?: string; turns?: number; amount?: string; stage?: { key: string; value: number } };
    const rows: { key: string; label: string; chips: Chip[]; vertical?: boolean }[] = [];
    const addRow = (key: string, label: string, chips: Chip[], vertical = false) => {
      if (chips.length) rows.push({ key, label, chips, vertical });
    };

    // 第 2 行：沿用遊戲畫面的緊湊文字標籤；通用強化／弱化素材不是各能力等級的準確圖示。
    const stageLabels: Record<string, string> = { atk: "攻擊", def: "防禦", spatk: "特攻", spdef: "特防", speed: "速度", accuracy: "命中" };
    const stageChips: Chip[] = [];
    const stages = (elf.statStages || {}) as Record<string, number>;
    // 魘昧（官方）：能力提升狀態對己方展示為 1 回合的魘昧；能力下降照常顯示。
    if (disguiseBattleStates && Object.values(stages).some(value => Number(value) > 0)) {
      stageChips.push({ key: "stage-nightmare", name: "魘昧", text: "魘昧(1)", turns: 1, cls: "border-purple-500/40 bg-purple-950/50 text-purple-200", icon: statusVisual("魘昧")?.icon, desc: StatusRegistry["魘昧"].description });
    }
    {
      for (const key of ["atk", "def", "spatk", "spdef", "speed", "accuracy"]) {
        const value = Number(stages[key] || 0);
        if (!value || (disguiseBattleStates && value > 0)) continue;
        const label = stageLabels[key] || STAT_FULL[key] || key;
        stageChips.push({
          key: `stage-${key}`, name: `${label}能力等級`, text: `${label} ${value > 0 ? "+" : ""}${value}`,
          cls: value > 0 ? "border-amber-500/40 bg-amber-950/50 text-amber-200" : "border-violet-500/40 bg-violet-950/50 text-violet-200",
          desc: stageDesc(key, value), stageLabel: label, stageValue: `${value > 0 ? "+" : ""}${value}`, stage: { key, value },
        });      }
    }
    addRow("stages", "能力等級", stageChips);

    // 模式附加的唯讀定義也須在實用風顯示；不將其當作魂印或積木執行。
    addRow("mode", "模式效果", effectDefinitionEntries(elf).filter(entry => entry.displayOnly).map(entry => ({
      key: `mode-${entry.name}`, name: entry.name, text: entry.name, icon: placeholderEffectIcon(entry.name, entry.description, 'neutral'),
      cls: "bg-emerald-950/70 text-emerald-200 border-emerald-500/40", desc: `${entry.kind}\n${entry.description}`,
    })));

    // 第 3 行：異常狀態；魘味只影響顯示，不改動底層狀態。
    const st = getStatuses(elf) as Record<string, any>;
    const activeStatusEntries = Object.entries(st || {}).filter(([, turns]) => Number(turns) > 0);
    const statusChips: Chip[] = [];
    if (disguiseBattleStates && activeStatusEntries.length > 0) {
      const visual = statusVisual('魘昧');
      statusChips.push({ key: 's-魘昧-mask', name: '魘昧', text: '魘昧(1)', turns: 1, cls: "bg-rose-950/70 text-rose-200 border-rose-500/40", desc: StatusRegistry['魘昧'].description, icon: visual?.icon });
    } else activeStatusEntries.forEach(([id, turns]) => {
      if (!turns) return;
      const reg = (StatusRegistry as any)[id];
      const cat = (EFFECT_CATALOG as any)[id];
      const name = reg?.name || cat?.label || id;
      const vis = statusVisual(name);
      const n = Number(turns);
      const statusChipColor = reg?.categories?.includes('BOSS_ONLY')
        ? name === '神話' ? "bg-amber-950/70 text-amber-200 border-amber-500/50" : "bg-sky-950/70 text-sky-200 border-sky-500/50"
        : "bg-rose-950/70 text-rose-200 border-rose-500/40";
      statusChips.push({
        key: `s-${id}`, name, text: reg?.noDuration && !(n > 0 && n < 99) ? name : n > 0 && n < 99 ? `${name}(${n})` : name, turns: n > 0 && n < 99 ? n : undefined,
        cls: statusChipColor,
        desc: bossTraitInstanceText(elf, id) || vis?.desc || reg?.description || catalogDesc(cat, { remainingTurns: n }) || name,
        icon: vis?.icon || placeholderEffectIcon(name, reg?.description, 'negative'),
      });
    });

    addRow("statuses", "異常", statusChips);

    // 第 4 行：印記與所有計時／次數效果統一收在同一列，無效果時不佔位。
    const effectChips: Chip[] = [];
    const marks = (side === "p1" ? p1Marks : p2Marks) || [];
    const timers = (side === "p1" ? p1Timers : p2Timers) || [];
    activeEffectViews(elf, marks, timers, (side === 'p1' ? battle.p1RegistryState : battle.p2RegistryState) || {}, stateSignSourceText(side === 'p1' ? p1 : p2, side === 'p1' ? p2 : p1, side, viewMode)).filter(effect => effect.category !== "protection").forEach(effect => {
      const c = effectViewChip(effect);
      effectChips.push({ ...c, text: c.name, count: effect.countText || undefined });
    });
    addRow("effects", "印記 / 回合", effectChips);
    if (!rows.length) return null;
    // 頭像下方分層：能力等級（小長方形）→ 異常 → 印記與回合類；每層各占一列，不併排。
    return (
      <div className={`flex flex-col gap-1 overflow-y-auto overscroll-contain custom-scrollbar ${side === "p2" ? "items-end" : "items-start"}`} data-status-tray={side} style={{ maxHeight: hudTrayMaxHeight(fieldSize.h) }}>
        {[...rows].sort((a, b) => ["stages", "statuses", "effects"].indexOf(a.key) - ["stages", "statuses", "effects"].indexOf(b.key)).map(row => (
          <div key={row.key} data-tray-row={row.key} className={`flex flex-wrap gap-1 ${side === "p2" ? "justify-end" : ""}`}>
            {row.chips.map(chip => <StatusIcon key={chip.key} chip={{ ...chip, name: fog(chip.name), desc: fog(chip.desc || "") }} stageMode={layoutPrefs.effectIconMode} onInspect={() => setModalContent({ title: fog(chip.name), content: fog(chipDetailText(chip)), icon: chip.icon })} />)}
          </div>
        ))}
      </div>
    );
  };

  /** 精靈 HUD：頭像＋名稱＋體力。詳細資訊收在頭像點開的頁面。 */
  const renderCard = (side: "p1" | "p2") => {
    const isP1 = side === "p1";
    const elf = appearanceElf(elfForViewer(isP1 ? p1 : p2, side));
    if (!elf) return null;
    const idx = isP1 ? p1ActiveIndex : battle.p2ActiveIndex;
    const hpPct = elf.maxHp > 0 ? Math.max(0, Math.min(100, (elf.currentHp / elf.maxHp) * 100)) : 0;
    const hidden = hid(elf, side);
    const openDetail = () => !hidden && setSelectedElfDetail({ elf, side, idx });
    const isShaking = props.consoleShake?.[side];
    const trait = elf.alienTraits?.gen2Trait || elf.alienTraits?.exclusiveTrait || activeAlienTrait(elf) || elf.alienTraits?.generalTrait;
    return (
      <div className={`pointer-events-auto w-full bt-panel transition-colors ${isShaking ? "!border-rose-500/80" : ""}`} data-hud={side}>
        <div className={`flex items-center gap-3 p-2.5 ${isP1 ? "" : "flex-row-reverse"}`}>
          <div className="flex shrink-0 flex-col items-center gap-1"><button type="button" onClick={openDetail} title="精靈詳情（狀態、能力、印記、計時效果）"
            className="relative shrink-0 w-14 h-14 sm:w-[84px] sm:h-[84px] short:w-11 short:h-11 rounded-full overflow-hidden border-2 bg-slate-900 hover:scale-105 transition-transform"
            style={{ borderColor: "var(--bt-line)" }}>
            <ElfAvatar elf={elf} battleSide={side} kind="head"
              className="w-full h-full object-cover" />
            {!hidden && <span className="absolute bottom-0 inset-x-0 text-[10px] font-black bg-black/60 text-white/90 leading-4">詳情</span>}
          </button>{loadoutButton(side)}</div>
          <div className={`flex-1 min-w-0 ${isP1 ? "" : "text-right"}`}>
            <div className={`flex items-center gap-1.5 min-w-0 ${isP1 ? "" : "flex-row-reverse"}`}>
              {!hidden && <TypeIcon type={elf.type} size={24} />}
              <button type="button" onClick={openDetail} className="font-black text-sm sm:text-lg truncate hover:brightness-125" style={{ fontFamily: "var(--bt-title-font)" }}>
                {hidden ? "未知精靈" : elf.name}
              </button>
              {!hidden && <span className="shrink-0 whitespace-nowrap rounded bg-slate-950/60 px-1 text-xs font-bold text-cyan-100">{battleLevelLabel((isP1 ? p1 : p2).level)}</span>}
              {!hidden && elf.soulMark && (
                <button type="button" onClick={() => setModalContent({ title: `專屬特性 · ${exclusiveTraitGlyph(elf.soulMark,elf)}`, content: elf.soulMark?.description || "" })}
                  title={`專屬特性：${exclusiveTraitGlyph(elf.soulMark,elf)}`}
                  className="hidden sm:inline shrink-0 px-1.5 rounded bg-purple-900/70 border border-purple-500/50 text-xs font-black text-purple-200 hover:bg-purple-800/70">
                  {exclusiveTraitGlyph(elf.soulMark,elf)}
                </button>
              )}
              {!hidden && trait && (
                <button type="button" onClick={() => setModalContent({ title: `通用特質 · ${trait.name}`, content: trait.description })} title={`通用特質（異能）：${trait.name}`}
                  className="hidden sm:inline shrink-0 px-1.5 rounded bg-amber-900/60 border border-amber-500/40 text-[11px] font-bold text-amber-200">{trait.name}</button>
              )}
              {!hidden && elf.trait && (
                <button type="button" onClick={() => setModalContent({ title: `通用特性 · ${elf.trait!.name}`, content: elf.trait!.description })} title={`通用特性：${elf.trait.name}`}
                  className="hidden sm:inline shrink-0 px-1.5 rounded bg-indigo-900/60 border border-indigo-500/40 text-[11px] font-bold text-indigo-200">{elf.trait.name}</button>
              )}
              {/* 2026-11-02：抗性（放在專屬特性旁）。傷害抗性在前，異常抗性在後。 */}
              {!hidden && elf.resistances && (
                <button type="button" data-resistance-badge={side}
                  onClick={() => setModalContent({ title: "抗性", content: formatResistanceDetail(elf.resistances) })}
                  title={`抗性：${formatResistanceSummary(elf.resistances)}`}
                  className="hidden sm:inline-flex shrink-0 items-center gap-1 px-1.5 rounded bg-teal-900/60 border border-teal-500/40 text-[11px] font-bold text-teal-200 hover:bg-teal-800/70">
                  <ChainImage urls={[signIconFor("抗性")!]} className="h-4 w-4 object-contain" />
                  {formatResistanceShort(elf.resistances)}
                </button>
              )}
            </div>
            <div className="bt-hp mt-2">
              <div className={`absolute inset-y-0 ${isP1 ? "left-0" : "right-0"} transition-all duration-300 ${getHpBarColor(elf.currentHp, elf.maxHp)}`} style={{ width: `${hpPct}%` }} />
              <div className="absolute inset-0 flex items-center justify-between px-1.5 sm:px-2.5 text-[10px] sm:text-[13px] font-black text-white drop-shadow-[0_1px_1px_rgba(0,0,0,0.9)] tabular-nums">
                <span className="min-w-0 truncate" title={hidden ? undefined : `${formatFullNumber(elf.currentHp)}/${formatFullNumber(elf.maxHp)}`}>{hidden ? "？/？" : `${formatCompactHud(elf.currentHp)}/${formatCompactHud(elf.maxHp)}`}</span>
                {!hidden && <span>{hpPct >= 10 ? Math.round(hpPct) : hpPct.toFixed(1)}%</span>}
              </div>
            </div>
            {!hidden && (elf.shield || 0) + (elf.barrier || 0) > 0 && (
              <div className={`mt-1.5 flex gap-1.5 ${isP1 ? "" : "justify-end"}`} data-protection={side}>
                {(elf.shield || 0) > 0 && <button type="button" onClick={() => setModalContent({ title: "護盾", content: "優先吸收技能攻擊傷害。" })} title="護盾：優先吸收技能攻擊傷害"
                  className="bt-tile border-sky-500/40 bg-sky-950/60 text-sky-200"><ChainImage urls={[signIconFor("護盾")!]} className="h-5 w-5 object-contain" /><span className="font-mono">{elf.shield}</span></button>}
                {(elf.barrier || 0) > 0 && <button type="button" onClick={() => setModalContent({ title: "護罩", content: "優先吸收固定與百分比傷害。" })} title="護罩：優先吸收固定與百分比傷害"
                  className="bt-tile border-fuchsia-500/40 bg-fuchsia-950/60 text-fuchsia-200"><ChainImage urls={[signIconFor("護罩")!]} className="h-5 w-5 object-contain" /><span className="font-mono">{elf.barrier}</span></button>}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderMatchInfo = () => {
    const fogged = hid(p1, "p1") || hid(p2, "p2");
    const shownP1 = elfForViewer(p1, 'p1'), shownP2 = elfForViewer(p2, 'p2');
    const m1 = p1 && p2 ? getTypeMatchup(shownP1.type, shownP2.type) : 1;
    const m2 = p1 && p2 ? getTypeMatchup(shownP2.type, shownP1.type) : 1;
    const multCls = (m: number) => fogged ? "text-slate-400" : m > 1 ? "text-rose-400" : m === 0 ? "text-slate-500" : m < 1 ? "text-sky-300" : "text-slate-100";
    const fmt = (m: number) => fogged ? "×?" : `×${Number(m.toFixed(3))}`;
    // 陣容點：一般精靈（計勝負）＋額外精靈（金色菱形，不計勝負）
    const dots = (side: "p1" | "p2") => {
      const team = side === "p1" ? p1Team : p2Team;
      const activeIdx = side === "p1" ? p1ActiveIndex : battle.p2ActiveIndex;
      const n = aliveCount(team);
      const extras = team.filter((e, i) => e && e.isExtra).length;
      return (
        <span className={`flex items-center gap-1.5 ${side === "p2" ? "flex-row-reverse" : ""}`}
          title={`剩餘 ${n} 隻（計入勝負）${extras ? `\n額外精靈 ${extras} 隻：不計入勝負` : ""}`}>
          <span className={`flex flex-wrap gap-1 max-w-[110px] ${side === "p2" ? "justify-end" : ""}`}>
            {team.map((e, i) => {
              if (!e) return null;
              const extra = !!e.isExtra;
              const dead = e.isVanished || checkElfDead(e);
              const active = i === activeIdx;
              return (
                <button key={i} type="button" onClick={() => !hid(e, side) && setSelectedElfDetail({ elf: e, side, idx: i })}
                  title={`${hid(e, side) ? "未知精靈" : elfForViewer(e, side).name}${extra ? "（額外精靈・不計勝負）" : ""}${e.isVanished ? "（消逝）" : dead ? "（陣亡）" : active ? "（出戰中）" : ""}`}
                  data-extra-attack-target={isExtraTarget(side, e) ? 'true' : undefined}
                  aria-label={isExtraTarget(side, e) ? `${hid(e, side) ? '未知精靈' : elfForViewer(e, side).name}・額外攻擊目標（僅技能傷害）` : undefined}
                  className={`${isExtraTarget(side, e) ? 'extra-attack-target' : ''} ${extra ? "w-2 h-2 rotate-45 rounded-[1px]" : "w-2 h-2 rounded-full"} ${
                    extra ? (dead ? "bg-amber-900/60" : "bg-amber-400") : dead ? "bg-slate-700" : active ? "bg-cyan-300 ring-1 ring-cyan-200" : "bg-emerald-400"
                  } hover:scale-150 transition-transform`} />
              );
            })}
          </span>
          <span className="text-base font-black text-white">{n}</span>
          {extras > 0 && <span className="text-xs font-bold text-amber-300" title="額外精靈不計入勝負">+{extras}</span>}
        </span>
      );
    };
    const limit = battle.battleFormat === "peak_6v6" ? 50 : 0;
    return (
      <div className="flex flex-col items-center gap-1.5 pointer-events-auto" data-match-info>
        {props.turnClock}
        {extraTargetLegend}
        <div className="bt-panel px-5 py-1 flex items-baseline gap-2">
          <span className="text-sm font-black bt-muted">第</span>
          <span className="text-3xl font-black bt-accent tabular-nums leading-none">{turnNumber}</span>
          <span className="text-sm font-black bt-muted">回合</span>
          {limit > 0 && <span className="text-xs font-bold bt-muted" title="巔峰 6V6：滿 50 回合依存活精靈數判勝負（額外精靈不計）">/ {limit}</span>}
          <span className="ml-1 text-xs font-bold bt-muted">{PHASE_LABEL[phase] || phase}</span>
        </div>
        {fieldButton}
        <div className="bt-panel flex flex-col items-center gap-1 px-4 py-1.5">
          <div className="flex items-center gap-2.5">
            {hid(p1, "p1") ? <span className="text-base font-black text-slate-400">?</span> : <TypeIcon type={shownP1?.type} size={30} />}
            <span className={`text-xl font-black tabular-nums ${multCls(m1)}`} title="我方屬性對對方的克制倍率">{fmt(m1)}</span>
            <span className="text-xs font-black bt-muted">VS</span>
            <span className={`text-xl font-black tabular-nums ${multCls(m2)}`} title="對方屬性對我方的克制倍率">{fmt(m2)}</span>
            {hid(p2, "p2") ? <span className="text-base font-black text-slate-400">?</span> : <TypeIcon type={shownP2?.type} size={30} />}
          </div>
          <div className="flex items-center gap-4">{dots("p1")}<span className="w-px h-3 bg-white/15" />{dots("p2")}</div>
        </div>
      </div>
    );
  };

  // 簡易演出的前衝距離：讀雙方可見框的間距，衝到近乎貼身（留 10%）；讀不到（尚未量測）沿用 40px。
  const simpleLunge = (side: "p1" | "p2") => {
    const self = getVisibleBox(side), foe = getVisibleBox(side === "p1" ? "p2" : "p1");
    if (!self || !foe) return 40;
    const gap = side === "p1" ? foe.left - self.right : self.left - foe.right;
    return gap > 0 ? Math.min(gap * 0.9, fieldSize.w * 0.5) : 0;
  };

  const renderSprite = (side: "p1" | "p2") => {
    const isP1 = side === "p1";
    const elf = appearanceElf(isP1 ? p1 : p2);
    if (!elf) return null;
    const isActing = props.activeSkillAnim?.side === side;
    // 額外行動由正式時間軸驅動，不以紅字再次觸發出招。
    const isAttacking = isActing && !['property','extra'].includes(props.activeSkillAnim?.category);
    const isShaking = props.consoleShake?.[side];
    const skillPopup = (battle.floatingDamagePopups || props.floatingDamagePopups || []).find((p: any) => p.sourceSide === side && p.skillName);
    const skillBanner: string | null = skillPopup?.skillName || (isActing ? props.activeSkillAnim?.skillName : null) || null;
    const skillBannerType: string | undefined = (() => {
      // 只放屬性圖標：依出招方技能資料（含幻化轉化後技能）判斷；隱匿時不顯示，避免洩漏。
      if (!skillBanner || hid(isP1 ? p1 : p2, side)) return undefined;
      return resolveSkillBannerType(skillBanner,isActing?props.activeSkillAnim:undefined,skillPopup,[...visibleSkills(isP1?p1:p2),...(elf.skills||[]),...(elf.skillPool||[])],false);
    })();
    const isHit = (battle.floatingDamagePopups || props.floatingDamagePopups || []).some((p: any) => p.side === side && p.type === 'skill' && p.amount > 0);
    const lunge = simpleLunge(side);
    // 受擊不打斷進行中的出招／額外行動演出：同側同時有兩者時以出招為準，受擊排在其後（出招結束後若跳字仍在才播受擊）。
    const isMorphing = !!props.illusionMorph?.[side];
    const isExtra = isActing && props.activeSkillAnim?.category === 'extra';
    // 幻化：白光收縮→展開（0.7 秒）；額外行動：短衝刺＋金色光暈（0.65 秒），與一般出招／屬性技能區分。
    const anim = isMorphing ? { x: 0, scale: [1, 0.86, 1.06, 1], filter: ['brightness(1) blur(0px)', 'brightness(2.6) blur(3px)', 'brightness(1.4) blur(0px)', 'brightness(1) blur(0px)'] }
      : isExtra ? { x: [0, isP1 ? lunge * 0.55 : -lunge * 0.55, 0], scale: [1, 1.05, 1], filter: ['brightness(1) drop-shadow(0 0 0 rgba(255,200,80,0))', 'brightness(1.35) drop-shadow(0 0 14px rgba(255,200,80,.85))', 'brightness(1) drop-shadow(0 0 0 rgba(255,200,80,0))'] }
      : isAttacking ? { x: [0, isP1 ? lunge : -lunge, 0], filter: 'brightness(1)' }
      : isActing ? { x: 0, filter: ['brightness(1)', 'brightness(1.3)', 'brightness(1)'] }
      : isHit ? { x: [0, isP1 ? -10 : 10, isP1 ? 6 : -6, 0], filter: ['brightness(1)', 'brightness(2.2)', 'brightness(1)'] }
      : { x: 0, filter: 'brightness(1)' };
    const dead = checkElfDead(elf);
    const spriteProfile = hid(elf, side) ? undefined : battleSpriteProfile(elf.name);

    // 全部立繪共用可見區域與貼地座標；首領僅以資料配置尺寸上限。
    {
      const fw = fieldSize.w, fh = stageHeight(fieldSize.h, fieldReserve);
      const stage = spriteStageLayout(fw);
      if (!fw || !fh) return (
        <div style={{ zIndex: Z.POPUPS }} className={`absolute bottom-[30%] ${isP1 ? "left-[19%]" : "right-[19%]"} pointer-events-none flex flex-col items-center gap-1.5 w-max`}>{renderPopups(side)}</div>
      );
      return (
        <ProportionalSprite key={elf.battleId || elf.id} elf={isP1?p1:p2} appearanceState={isP1?battle.p1RegistryState:battle.p2RegistryState} side={side} anchorX={fw * (isP1 ? stage.anchorFrac : 1 - stage.anchorFrac)} stageW={fw * stage.widthFrac} stageH={fh} heightRatio={spriteProfile?.heightRatio}
          canvasW={fw} fieldH={fieldSize.h} targetX={fw * (isP1 ? 1 - stage.anchorFrac : stage.anchorFrac)}
          action={isActing?(props.activeSkillAnim?.category==='extra'?'extra':props.activeSkillAnim?.category==='property'?'cp':props.activeSkillAnim?.category==='special'?'sa':'attack'):isHit?'hited':'standby'}
          actionToken={isActing?props.activeSkillAnim:(battle.floatingDamagePopups || props.floatingDamagePopups || []).find((p:any)=>p.side===side&&p.type==='skill'&&p.amount>0)?.id||skillPopup?.id}
          anim={anim} animDuration={isMorphing ? 0.7 : isExtra ? 0.65 : undefined} dead={dead} opacity={spriteMode === "hide" ? 0 : spriteMode === "dim" ? 0.55 : 1}
          overlay={(visible) => <>
            <AnchoredToVisible side={side} fraction={0.28} fallbackBottom={Math.min(visible * 0.78, fh - 120)} deps={visible} z={Z.POPUPS} className="absolute left-1/2 -translate-x-1/2 pointer-events-none flex flex-col items-center gap-1.5 w-max">
              {renderPopups(side)}
            </AnchoredToVisible>
            {skillBanner && (
              <div data-battle-skill-banner={side} style={{zIndex:Z.POPUPS,bottom:skillBannerBottom(visible,fh)}} className="absolute left-0 -translate-x-1/2 pointer-events-none w-max max-w-[32vw] sm:max-w-[280px]">
                <motion.div key={skillBanner} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18/animationRate }}>
                  <span className="bt-skill-banner">
                    {skillBannerType && <TypeSlot type={skillBannerType} size={18} title={skillBannerType === "無屬性" ? "屬性技能" : `${skillBannerType}系`} />}
                    <span className="bt-skill-banner-text truncate">{fog(skillBanner)}</span>
                  </span>
                </motion.div>
              </div>
            )}
          </>} />
      );
    }
  };

  const renderSkillRow = () => {
    // 雙人同屏（DSH 20261019）：依 actSide 渲染當前操作側的技能（PVE 恆 p1，行為不變）。
    const skillHidden = hid(actElf, actSide) && (phase !== actPhaseSelect || !!winner); // 同屏僅選招中的操作方可看自己的技能；其他區域仍遮蔽。
    const baseSkills = visibleSkills(actElf).slice(0, 5);
    const fifthSlot = fifthSkillSlot(actElf.skills);
    const displaySkills = orderBattleSkillsForDisplay(actElf.skills, baseSkills);
    return (
      <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 sm:gap-2.5" data-act-side={actSide}>
        {displaySkills.map((skill, i) => {
          const slot = skill.battleSlot!;
          const original = { ...actElf.skills[slot], battleSlot: slot };
          const isFifth = slot === fifthSlot;
          // 2026-11-16：選招合法性與引擎同源（skillSelectionBlock），第五技能一併適用。
          const block = skillSelectionBlock(battle, actSide, actElf, slot);
          const disabled = phase !== actPhaseSelect || !!block;
          const disabledReason = !disabled ? '' : block || (phase !== actPhaseSelect ? '現在不是選擇階段' : '');
          const selected = skillSlot(actElf, actSelectedSkill) === slot;
          const hover = skillHidden ? { ...skill, name: UNKNOWN_SKILL, description: "", specialBadge: undefined, __concealed: true } as any : actElf.illusion && !actElf.isInherentInvalid && skill.name !== original.name ? { ...skill, __convertedFrom: original } : skill;
          return (
            <button
              key={i}
              onClick={(e) => {
                // 2026-11-02：aria-disabled 不會自動阻擋點擊，這裡手動擋；
                // 但禁用時仍允許點擊顯示說明（手機端看描述）。
                if (disabled) {
                  try {
                    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    setHoveredSkillAnchor({ x: rect.left + rect.width / 2, y: rect.top, top: rect.top, bottom: rect.bottom });
                    setHoveredSkill({ ...hover, __viewerContext: skillViewKey } as any);
                  } catch { /* 略過 */ }
                  return;
                }
                // 手機端：沒有 hover，點已選中的技能彈說明浮窗，再點收起；點未選中的照常選招。
                if (phase === actPhaseSelect && selected && hoveredSkill?.battleSlot === slot) {
                  setHoveredSkill(null); setHoveredSkillAnchor(null); return;
                }
                if (phase === actPhaseSelect) {
                  props.onSkillSelect(actSide, original);
                  // 手機 tap 同步彈說明（無 hover 環境下看得到技能描述）
                  try {
                    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                    setHoveredSkillAnchor({ x: rect.left + rect.width / 2, y: rect.top, top: rect.top, bottom: rect.bottom });
                    setHoveredSkill({ ...hover, __viewerContext: skillViewKey } as any);
                  } catch { /* 略過 */ }
                }
              }}
              onMouseEnter={(e) => {
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setHoveredSkillAnchor({ x: rect.left + rect.width / 2, y: rect.top, top: rect.top, bottom: rect.bottom });
                setHoveredSkill({ ...hover, __viewerContext: skillViewKey } as any);
              }}
              onMouseLeave={() => { setHoveredSkill(null); setHoveredSkillAnchor(null); }}
              aria-disabled={disabled}
              data-skill-disabled={disabled ? "true" : "false"}
              data-skill-disabled-reason={disabledReason || undefined}
              className={`bt-skill group relative flex flex-col gap-1 short:gap-0 px-2.5 pt-2.5 pb-2 short:py-1 text-left transition-all ${disabled ? 'opacity-45 grayscale cursor-not-allowed' : ''} min-h-[52px] short:min-h-[38px] ${isFifth ? "!border-amber-400/80 shadow-[0_0_14px_rgba(245,158,11,0.25)]" : ""} ${selected ? "ring-2 ring-cyan-400" : ""}`}
            >
              {isFifth && <span className="absolute -top-2 left-2 bg-gradient-to-r from-amber-500 to-yellow-400 px-1.5 rounded text-[10px] font-black text-slate-900 shadow">第五</span>}
              {/* 2026-11-02：禁用時顯示原因（對照背包陣亡的灰階＋標記） */}
              {disabled && disabledReason && !skillHidden && (
                <span className="absolute -top-2 right-2 px-1.5 rounded bg-rose-600/90 text-[10px] font-black text-white shadow" data-skill-disabled-badge>{disabledReason}</span>
              )}
              {skill.specialBadge && !skillHidden && (
                skill.specialBadge.icon ? (
                  <span title={skill.specialBadge.description} data-skill-badge={skill.specialBadge.text} data-badge-active={skill.isRuneActive ? "true" : "false"}
                    className={`absolute -top-3 right-1 grid h-7 w-7 place-items-center overflow-hidden rounded-full border ${skill.specialBadge.border || "border-amber-400/60"} bg-slate-950/90 ${skill.isRuneActive ? skill.specialBadge.animate || "" : "opacity-70"}`}>
                    <img src={skill.specialBadge.icon} alt={skill.specialBadge.text} className="h-full w-full object-contain" draggable={false} />
                  </span>
                ) : (
                <span title={skill.specialBadge.description} data-skill-badge={skill.specialBadge.text} data-badge-active={skill.isRuneActive ? "true" : "false"} className={`absolute -top-2.5 right-1.5 px-1.5 rounded text-[12px] leading-4 font-black border ${skill.specialBadge.bg || "bg-purple-900/90"} ${skill.specialBadge.color || "text-purple-200"} ${skill.specialBadge.border || "border-purple-500/40"} ${skill.isRuneActive ? skill.specialBadge.animate || "" : ""}`}>{skill.specialBadge.text}{skill.isRuneActive ? <span className="ml-0.5 text-[8px] align-middle">●</span> : null}</span>
                )
              )}
              <div className="flex items-center gap-1.5 min-w-0">
                {!skillHidden && <SkillTypeIcon skill={skill} size={20} />}
                <span className="font-black text-xs sm:text-[15px] text-white truncate group-hover:brightness-125">{skillHidden ? `${UNKNOWN_SKILL} ${slot + 1}` : skill.name}</span>
              </div>
              {!skillHidden && actElf.illusion && !actElf.isInherentInvalid && skill.name !== original.name && <div className="text-[10px] sm:text-xs text-cyan-200 truncate" title={`轉化前：${original.name}（固有效果保留）`}>原 {original.name}</div>}
              <div className="flex items-center justify-between text-xs bt-muted">
                <SkillResources elf={actElf} skill={skill} normalLabel="次數" anonymous={skillHidden} />
                <span>{skill.category === "屬性" ? <b className="text-emerald-300">屬性</b> : <>威力 <b className="text-slate-100">{skill.power || 0}</b></>}</span>
              </div>
            </button>
          );
        })}
      </div>
    );
  };

  const lastLog = logs.length ? logs[logs.length - 1] : null;
  const TABS: { key: "SKILLS" | "TEAM" | "ITEMS" | "EFFECTS"; label: string }[] = [
    { key: "SKILLS", label: "戰鬥" }, { key: "TEAM", label: "精靈" }, { key: "ITEMS", label: "道具" }, { key: "EFFECTS", label: "效果" },
  ];

  const renderBattleControls = (game: boolean, circle = false) => (
    <BattleControls paused={props.paused} onPause={props.onPauseToggle} auto={isAutoBattle}
      onAuto={props.onAutoBattleToggle} canPass={canPass} onPass={doPass}
      passMode={passMode} onPassMode={togglePassMode}
      onDisplay={() => setShowDisplaySettings(true)}
      onSettings={() => window.dispatchEvent(new CustomEvent('open-settings', { detail: { tab: 'battle' } }))}
      onInspect={game ? () => setGInspector(true) : undefined}
      onLayout={() => layoutPrefs.setStyle(game ? 'classic' : 'game')} game={game} variant={circle ? 'circle' : 'inline'} />
  );

  const renderFixedLayout = () => (
    <div className="absolute inset-0">
      {/* 場地：立繪依身高比例擺放（左右），中間留給對戰訊息 */}
      <div ref={fieldRef} className="absolute inset-x-0 top-[250px] sm:top-[120px] bottom-[290px] sm:bottom-[214px] short:top-[60px] short:bottom-[112px] pointer-events-none">
        {renderSprite("p1")}
        {renderSprite("p2")}
      </div>

      {/* 上方：雙方 HUD（頭像・名稱・體力），下方為狀態圖示 */}
      {(["p1", "p2"] as const).map(side => {
        const elf = side === "p1" ? p1 : p2;
        return (
          <div key={side} ref={el => { hudRefs.current[side] = el; }} className={`absolute top-[172px] sm:top-[56px] short:top-[58px] ${side === "p1" ? "left-2 sm:left-3 items-start" : "right-2 sm:right-3 items-end"} w-[48%] sm:w-[min(480px,31%)] short:w-[min(300px,28%)] flex flex-col gap-1.5 short:gap-1`} style={{ zIndex: Z.HUD }}>
            {renderCard(side)}
            <div className={`w-full ${side === "p1" ? "pl-1" : "pr-1"}`}>{elf && renderChips(side, elf)}</div>
          </div>
        );
      })}
      <div style={{ zIndex: Z.HUD }} className="absolute top-[56px] sm:top-2 left-1/2 -translate-x-1/2 max-sm:scale-90 short:scale-75 short:origin-top short:top-0">{renderMatchInfo()}</div>

      {/* 中間：對戰訊息公告欄（開關在指令列中間） */}
      {logOpen && (
        <div style={{ zIndex: Z.LOG }} className="absolute left-1/2 -translate-x-1/2 w-[94%] sm:w-[min(500px,34%)] top-[250px] sm:top-[178px] bottom-[300px] sm:bottom-[214px] short:top-[44px] short:bottom-[112px] short:w-[min(560px,46%)] pointer-events-auto flex flex-col">
          <div className="flex-1 min-h-0">{renderBattleLog()}</div>
        </div>
      )}

      {/* 下方：指令 */}
      <div style={{ zIndex: Z.CONTROLS }} className="absolute inset-x-2 sm:inset-x-3 bottom-2 pointer-events-auto">
        <div className="bt-panel">
          <div className="flex items-center gap-1.5 px-3 pt-2 short:pt-1 flex-wrap">
            {TABS.map(t => (
              <button key={t.key} onClick={() => setTacticalTab(t.key)} className="bt-tab" data-active={tacticalTab === t.key}>
                {t.label}{t.key === "ITEMS" && props.potionLimit ? <span className={`ml-1 tabular-nums ${props.potionLimit.left > 0 ? "text-amber-300" : "text-rose-400"}`}>{props.potionLimit.left}</span> : null}
              </button>
            ))}
            <span className="flex-1 min-w-0 truncate px-2 text-xs bt-muted max-sm:hidden">
              {phase === actPhaseSelect ? (isLocalPvp && actSide === "p2" ? "P2 請選擇指令" : "請選擇指令") : phase.includes("forced_switch") ? (isLocalPvp && (phase === "forced_switch_p2" || phase === "forced_switch_both") ? "P2 請選擇出戰精靈" : "請選擇出戰精靈") : (isLocalPvp ? PHASE_LABEL_PVP[phase] : PHASE_LABEL[phase]) || ""}
            </span>
            <button onClick={() => setLogOpen(v => !v)} className="bt-btn shrink-0" data-active={logOpen} data-log-toggle>{logOpen ? "收起對戰訊息" : "打開對戰訊息"}</button>
            <span className="flex-1 max-sm:hidden" />
            {renderBattleControls(false)}
            <button onClick={props.onBackToMenu} disabled={props.retreat?.allowed === false} title={props.retreat?.allowed === false ? '第 10 回合起可撤退' : props.retreat?.loss ? '撤退判負' : '撤退離開'} className="bt-btn !text-rose-300 !border-rose-800/70 disabled:opacity-40">{props.retreat?.loss && props.retreat.allowed ? '撤退判負' : '撤退'}</button>
          </div>
          <div inert={props.paused} className="p-3 pt-2.5 short:p-1.5 max-h-[30vh] sm:max-h-[150px] short:max-h-[70px] overflow-y-auto custom-scrollbar">
            {tacticalTab === "SKILLS" ? <SkillActionArea passOnly={passOnly} onPass={doPass}>{renderSkillRow()}</SkillActionArea> : renderTacticalOther()}
          </div>
        </div>
      </div>
    </div>
  );

  // ═══════════════ 原廠風版面（2026-11-07）═══════════════
  // 實用風（renderFixedLayout）完整保留；顯示設定或右側齒輪可切回。資料、判定與實用風共用，這裡只換版面。
  type GameFx = { key: string; kind: 'stage' | 'status' | 'sig' | 'mark' | 'turn'; name: string; desc?: string; icon?: string; glyph?: string; count?: string; turns?: number; sig?: string; stageLabel?: string; stageValue?: string; stat?: string; up?: boolean };
  const gameTrayRows = (side: "p1" | "p2", elf: Elf): { key: string; label: string; color: string; items: GameFx[] }[] => {
    if (hid(elf, side)) return [{ key: 'hidden', label: '隱匿', color: '#94a3b8', items: [{ key: 'concealed', kind: 'turn', name: '隱匿', desc: '隱匿中：效果不可見', glyph: '隱' }] }];
    const stageLabels: Record<string, string> = { atk: "攻擊", def: "防禦", spatk: "特攻", spdef: "特防", speed: "速度", accuracy: "命中" };
    const stages: GameFx[] = [];
    const st = (elf.statStages || {}) as Record<string, number>;
    if (disguiseBattleStates && Object.values(st).some(v => Number(v) > 0)) stages.push({ key: 'stage-nightmare', kind: 'status', name: '魘昧', desc: StatusRegistry["魘昧"].description, icon: statusVisual("魘昧")?.icon, count: '1' });
    for (const k of ["atk", "def", "spatk", "spdef", "speed", "accuracy"]) {
      const v = Number(st[k] || 0);
      if (!v || (disguiseBattleStates && v > 0)) continue;
      stages.push({ key: `stage-${k}`, kind: 'stage', name: `${stageLabels[k]}能力等級`, desc: stageDesc(k, v), stageLabel: stageLabels[k], stageValue: `${v > 0 ? '+' : ''}${v}`, stat: k, up: v > 0 });
    }
    const statuses: GameFx[] = [];
    const sts = getStatuses(elf) as Record<string, any>;
    const active = Object.entries(sts || {}).filter(([, t]) => Number(t) > 0);
    if (disguiseBattleStates && active.length) statuses.push({ key: 's-魘昧', kind: 'status', name: '魘昧', desc: StatusRegistry['魘昧'].description, icon: statusVisual('魘昧')?.icon, turns: 1 });
    else active.forEach(([id, turns]) => {
      const reg = (StatusRegistry as any)[id]; const cat = (EFFECT_CATALOG as any)[id];
      const name = reg?.name || cat?.label || id; const vis = statusVisual(name); const n = Number(turns);
      statuses.push({ key: `s-${id}`, kind: 'status', name, icon: vis?.icon || placeholderEffectIcon(name, reg?.description, 'negative'), turns: n > 0 && n < 99 ? n : undefined,
        desc: bossTraitInstanceText(elf, id) || vis?.desc || reg?.description || catalogDesc(cat, { remainingTurns: n }) || name });
    });
    // 常駐：抗性 → 特性／特質／異能（實際資料）→ 常駐機制。魂印在名字旁的「X」徽章。
    const passive: GameFx[] = [];
    if (elf.resistances) passive.push({ key: 'resist', kind: 'mark', name: '抗性', desc: formatResistanceDetail(elf.resistances), icon: signIconFor('抗性'), count: undefined, glyph: formatResistanceShort(elf.resistances) });
    for (const entry of effectDefinitionEntries(elf)) {
      if ((entry as any).soul) continue;
      const kind = String(entry.kind || '');
      const sig = kind.includes('特質') ? '特質' : kind.includes('異能') ? '異能' : '特性';
      passive.push({ key: `def-${kind}-${entry.name}`, kind: 'sig', sig, name: entry.name, desc: `${kind}\n${entry.description || ''}`, glyph: (entry.name || '?').slice(0, 1) });
    }
    const marks: GameFx[] = [], turns: GameFx[] = [];
    const views = activeEffectViews(elf, (side === "p1" ? p1Marks : p2Marks) || [], (side === "p1" ? p1Timers : p2Timers) || [],
      (side === 'p1' ? battle.p1RegistryState : battle.p2RegistryState) || {}, stateSignSourceText(side === 'p1' ? p1 : p2, side === 'p1' ? p2 : p1, side, viewMode));
    views.filter(v => v.category !== 'protection').forEach(v => {
      const fx: GameFx = { key: v.id, kind: v.category === 'mark' ? 'mark' : v.category === 'mechanism' ? 'sig' : 'turn', sig: '機制', name: `${v.sourceTag || ''}${v.label}`,
        desc: describeEffectMeta(v), icon: v.icon && v.icon !== UNKNOWN_EFFECT_ICON ? v.icon : placeholderEffectIcon(v.label, v.description, v.polarity), glyph: v.shortLabel || (v.label || '?').slice(0, 1), turns: v.turns !== undefined && !isUnlimitedCount(v.turns) ? v.turns : undefined,
        count: v.layers !== undefined ? `${v.layers}${v.maxLayers !== undefined ? `/${v.maxLayers}` : ''}` : v.turns === undefined && v.value !== undefined && !isUnlimitedCount(v.value) ? String(v.value) : undefined };
      (fx.kind === 'mark' ? marks : fx.kind === 'sig' ? passive : turns).push(fx);
    });
    return [
      { key: 'stages', label: '能力', color: '#e0b04a', items: stages },
      { key: 'statuses', label: '異常', color: '#ff8a9a', items: statuses },
      { key: 'passive', label: '常駐', color: '#7fd8c8', items: passive },
      { key: 'marks', label: '印記', color: '#e8b85a', items: marks },
      { key: 'turns', label: '回合', color: '#7cc4ff', items: turns },
    ].filter(r => r.items.length);
  };

  const renderGameTray = (side: "p1" | "p2", elf: Elf) => {
    const rows = gameTrayRows(side, elf);
    const total = rows.reduce((n, r) => n + r.items.length, 0);
    const toggle = <button type="button" className="btg-tray-toggle" data-tray-toggle onClick={() => layoutPrefs.setTrayHidden(!layoutPrefs.trayHidden)}
      title={layoutPrefs.trayHidden ? '展開效果列' : '收起效果列'}>{layoutPrefs.trayHidden ? `▸ 效果 ${total}` : '▾'}</button>;
    if (layoutPrefs.trayHidden || !rows.length) return <div className={`flex ${side === 'p2' ? 'justify-end' : ''}`}>{layoutPrefs.trayHidden && total > 0 ? toggle : null}</div>;
    return (
      <div className="btg-tray overflow-y-auto overscroll-contain custom-scrollbar pb-1" data-side={side} data-status-tray={side} style={{ maxHeight: hudTrayMaxHeight(fieldSize.h) }}>
        {rows.map(row => (
          <div key={row.key} className="btg-row" data-tray-row={row.key} data-dense={row.items.length > 4 || undefined}>
            <span className="btg-row-label" style={{ background: row.color }} title={row.label} aria-label={row.label} />
            {row.items.map(fx => fx.kind === 'stage'
              ? <button type="button" key={fx.key} className="btg-stage" data-up={fx.up} title={fog(`${fx.name}\n${fx.desc || ''}`)} aria-label={fx.name} onClick={() => setModalContent({ title: fog(fx.name), content: fog(fx.desc || fx.name) })}>
                  {/* 能力等級：中文全名＋數值（原廠直式方格）。圖示為可選，開啟時疊在名稱上方；
                      外框尺寸由 .btg-stage 固定（2.6rem 正方形），不因圖示開關而變形。 */}
                  {layoutPrefs.effectIconMode === 'icon' && <StageGlyph stat={fx.stat || ''} className="h-3 w-3" />}
                  <span className="text-[11px] leading-none">{fx.stageLabel}</span>
                  <b>{fx.stageValue}</b>
                </button>
              : <button type="button" key={fx.key} className="btg-fx" data-kind={fx.kind} data-sig={fx.sig} title={fog(`${fx.name}\n${fx.desc || ''}`)}
                  onClick={() => setModalContent({ title: fog(fx.name), content: fog(fx.desc || fx.name), icon: fx.icon })}>
                  <span className="ico">{fx.icon ? <ChainImage urls={[fx.icon]} fallback={<span className="text-xs font-black">{fx.glyph}</span>} /> : <span className="text-xs font-black">{fx.kind === 'sig' ? fog(fx.glyph) : fog(fx.glyph)}</span>}</span>
                  {fx.turns !== undefined && <span className="t" data-icon-turns>{fx.turns}</span>}
                  {fx.count && fx.key !== 'resist' && <span className="n" data-icon-amount>{fx.count}</span>}
                </button>)}
          </div>
        ))}
        <div className={`flex ${side === 'p2' ? 'justify-end' : ''}`}>{toggle}</div>
      </div>
    );
  };

  const renderGameHud = (side: "p1" | "p2") => {
    const isP1 = side === "p1";
    const elf = appearanceElf(elfForViewer(isP1 ? p1 : p2, side));
    if (!elf) return null;
    const idx = isP1 ? p1ActiveIndex : battle.p2ActiveIndex;
    const hidden = hid(elf, side);
    const hpPct = elf.maxHp > 0 ? Math.max(0, Math.min(100, (elf.currentHp / elf.maxHp) * 100)) : 0;
    const openDetail = () => !hidden && setSelectedElfDetail({ elf, side, idx });
    return (
      <div className={`flex flex-col gap-1.5 ${isP1 ? 'items-start' : 'items-end'}`}>
        <div className={`btg-hud w-full pointer-events-auto ${props.consoleShake?.[side] ? 'outline outline-2 outline-rose-500/80' : ''}`} data-side={side} data-hud={side}>
          <div className="flex shrink-0 flex-col items-center gap-1"><button type="button" className="btg-avatar" onClick={openDetail} title="精靈詳情">
            <ElfAvatar elf={elf} battleSide={side} kind="head" className="w-full h-full object-cover" />
          </button>{loadoutButton(side)}</div>
          <div className={`flex-1 min-w-0 flex flex-col gap-1.5 ${isP1 ? '' : 'items-end'}`}>
            <div className={`flex items-center gap-2 min-w-0 max-w-full ${isP1 ? '' : 'flex-row-reverse'}`}>
              {hidden ? <span className="btg-typeslot text-base font-black text-slate-300">?</span> : <TypeSlot type={elf.type} size={26} title={`${elf.type}系`} />}
              <button type="button" className="btg-name min-w-0" onClick={openDetail}>{hidden ? "未知精靈" : elf.name}</button>
              {!hidden && <span className="shrink-0 whitespace-nowrap rounded bg-slate-950/60 px-1 text-xs font-bold text-cyan-100">{battleLevelLabel((isP1 ? p1 : p2).level)}</span>}
              {!hidden && elf.soulMark && (
                <button type="button" onClick={() => setModalContent({ title: `專屬特性 · ${exclusiveTraitGlyph(elf.soulMark,elf)}`, content: elf.soulMark?.description || "" })} title={`專屬特性：${exclusiveTraitGlyph(elf.soulMark,elf)}`}
                  className="shrink-0 px-1.5 rounded bg-purple-900/70 border border-purple-500/50 text-xs font-black text-purple-200 hover:bg-purple-800/70">
                  {exclusiveTraitGlyph(elf.soulMark,elf)}
                </button>
              )}
            </div>
            <div className="btg-hp bt-hp w-full">
              {/* 掉血殘影：主條與跳字同一幀變化，殘影延遲收縮（原廠式），回復時殘影藏在主條後面 */}
              <i className={`btg-hp-trail ${isP1 ? 'left-0' : 'right-0'}`} style={{ width: `${hpPct}%` }} />
              <i className={`btg-hp-fill ${isP1 ? 'left-0' : 'right-0'} ${getHpBarColor(elf.currentHp, elf.maxHp)}`} style={{ width: `${hpPct}%` }} />
              <span className={isP1 ? 'left-2' : 'right-2'} title={hidden ? undefined : `${formatFullNumber(elf.currentHp)}/${formatFullNumber(elf.maxHp)}`}>{hidden ? '？/？' : `${formatCompactHud(elf.currentHp)}/${formatCompactHud(elf.maxHp)}`}</span>
              {!hidden && <span className={isP1 ? 'right-4' : 'left-4'}>{hpPct >= 10 ? Math.round(hpPct) : hpPct.toFixed(1)}%</span>}
            </div>
            {!hidden && (() => {
              // 2026-11-14：頂部顯示雙方當前能力值（含能力等級）與本回合體力淨變化；細項在 tooltip。
              const cs = (elf.calculatedStats || {}) as Record<string, number>, stg = (elf.statStages || {}) as Record<string, number>;
              const masked = disguiseBattleStates;
              const rows = ([['atk', '攻'], ['def', '防'], ['spatk', '特攻'], ['spdef', '特防'], ['speed', '速']] as const).map(([k, l]) => {
                const base = Number(cs[k]) || 0, lv = masked ? 0 : Number(stg[k]) || 0;
                return { k, l, v: calculateEffectiveStat(base, lv), lv, base };
              });
              const ts = isP1 ? p1TurnStats : p2TurnStats, net = Number(ts?.hpChange) || 0;
              const tip = ts ? `本回合體力淨變化 ${net > 0 ? '+' : ''}${net}\n技能 ${ts.skillDmg || 0}・固定 ${ts.fixedDmg || 0}・百分比 ${ts.percentDmg || 0}・真實 ${ts.trueDmg || 0}・回復 ${ts.heal || 0}` : '';
              return (
                <div className={`flex items-center gap-x-2 gap-y-0.5 flex-wrap text-[11px] leading-none tabular-nums ${isP1 ? '' : 'flex-row-reverse'}`} data-hud-stats={side}>
                  {rows.map(r => <span key={r.k} title={`${r.l}：面板 ${r.base}${r.lv ? `，等級 ${r.lv > 0 ? '+' : ''}${r.lv}` : ''}`}
                    style={{ color: r.lv > 0 ? '#ffb86b' : r.lv < 0 ? '#8ab4ff' : 'var(--g-muted, #9aa6b8)' }}>{r.l}<b className="ml-0.5 text-slate-100">{formatCompactHud(r.v)}</b></span>)}
                  {net !== 0 && <span data-hud-hp-delta={side} title={tip} className={`px-1 rounded font-black ${net > 0 ? 'text-emerald-300 bg-emerald-950/70' : 'text-rose-300 bg-rose-950/70'}`}>{net > 0 ? '+' : ''}{formatCompactHud(net)}</span>}
                </div>
              );
            })()}
            {!hidden && (elf.shield || 0) + (elf.barrier || 0) > 0 && (
              <div className={`flex gap-3 ${isP1 ? '' : 'flex-row-reverse'}`} data-protection={side}>
                {(elf.shield || 0) > 0 && <button type="button" className="btg-prot text-sky-200" title="護盾：優先吸收技能攻擊傷害" onClick={() => setModalContent({ title: "護盾", content: "優先吸收技能攻擊傷害。" })}>
                  <ChainImage urls={[effectIcon('護盾'), signIconFor('護盾')!]} className="h-6 w-6 object-contain" />{formatCompactHud(elf.shield || 0)}</button>}
                {(elf.barrier || 0) > 0 && <button type="button" className="btg-prot text-fuchsia-200" title="護罩：優先吸收固定與百分比傷害" onClick={() => setModalContent({ title: "護罩", content: "優先吸收固定與百分比傷害。" })}>
                  <ChainImage urls={[effectIcon('護罩'), signIconFor('護罩')!]} className="h-6 w-6 object-contain" />{formatCompactHud(elf.barrier || 0)}</button>}
              </div>
            )}
          </div>
        </div>
        <div className="w-full pointer-events-auto">{renderGameTray(side, elf)}</div>
      </div>
    );
  };

  const renderGameMatch = () => {
    const fogged = hid(p1, "p1") || hid(p2, "p2");
    const shownP1 = elfForViewer(p1, 'p1'), shownP2 = elfForViewer(p2, 'p2');
    const m1 = p1 && p2 ? getTypeMatchup(shownP1.type, shownP2.type) : 1;
    const m2 = p1 && p2 ? getTypeMatchup(shownP2.type, shownP1.type) : 1;
    const word = (m: number) => fogged ? '？' : m === 0 ? '無效' : m > 1 ? '克制' : m < 1 ? '微弱' : '普通';
    const tone = (m: number) => fogged ? '#9aa6b8' : m > 1 ? '#ff9a6a' : m === 0 ? '#7c8596' : m < 1 ? '#9fc4ef' : '#e6edf7';
    const fmt = (m: number) => fogged ? '×?' : `×${Number(m.toFixed(3))}`;
    const dots = (side: "p1" | "p2", extra: boolean) => {
      const team = side === "p1" ? p1Team : p2Team;
      const activeIdx = side === "p1" ? p1ActiveIndex : battle.p2ActiveIndex;
      return team.map((e, i) => {
        if (!e || !!e.isExtra !== extra) return null;
        const dead = e.isVanished || checkElfDead(e);
        const sheltered = !e.isVanished && e.currentHp <= 0 && e.deathImmunity && e.deathImmunity.deathImmuneTurns > 0;
        const activeNow = i === activeIdx;
        const bg = extra ? (dead ? '#5a4410' : '#f2c14e') : dead ? '#3a4252' : activeNow ? '#7de3ff' : sheltered ? '#b57cff' : '#3dd68c';
        // 場下精靈體力（2026-11-07）：點的填色＝剩餘體力比例；tooltip 寫出數值（隱匿者不顯示）。
        const hidden = hid(e, side);
        const ratio = dead || hidden ? (dead ? 0 : 1) : Math.max(0, Math.min(1, e.maxHp > 0 ? e.currentHp / e.maxHp : 0));
        const fill = `conic-gradient(${bg} ${ratio * 360}deg, rgba(10,14,22,.85) 0)`;
        return <button key={i} type="button" className={`btg-dot ${isExtraTarget(side, e) ? 'extra-attack-target' : ''}`} data-extra-attack-target={isExtraTarget(side, e) ? 'true' : undefined} aria-label={isExtraTarget(side, e) ? `${hidden ? '未知精靈' : elfForViewer(e, side).name}・額外攻擊目標（僅技能傷害）` : undefined} data-extra={extra} data-hp-ratio={hidden ? undefined : ratio.toFixed(3)} style={{ background: extra ? bg : fill, boxShadow: activeNow && !isExtraTarget(side, e) ? '0 0 6px #7de3ff' : undefined }}
          onClick={() => !hidden && setSelectedElfDetail({ elf: e, side, idx: i })}
          title={`${hidden ? "未知精靈" : elfForViewer(e, side).name}${extra ? "（額外精靈・不計勝負）" : ""}${e.isVanished ? "（消逝）" : dead ? "（陣亡）" : sheltered ? "（庇護中）" : activeNow ? "（出戰中）" : ""}${hidden || e.isVanished ? "" : `\n體力 ${formatFullNumber(Math.max(0, e.currentHp))} / ${formatFullNumber(e.maxHp)}（${Math.round(ratio * 100)}%）`}`} />;
      });
    };
    const extrasP1 = p1Team.some(e => e?.isExtra), extrasP2 = p2Team.some(e => e?.isExtra);
    const limit = battle.battleFormat === "peak_6v6" ? 50 : 0;
    return (
      <div className="relative flex flex-col items-center gap-1 pointer-events-auto" data-match-info>
        {props.turnClock}
        {extraTargetLegend}
        <span className="btg-ghost-turn" aria-hidden="true">{String(turnNumber).padStart(2, '0')}</span>
        <div className="btg-match">
          <div className="text-center leading-tight" title="我方屬性對對方的克制倍率"><div className="text-xl font-black" style={{ color: tone(m1) }}>{word(m1)}</div><div className="text-xs" style={{ color: 'var(--g-muted)' }}>{fmt(m1)}</div></div>
          <svg width="86" height="26" aria-hidden="true"><path d="M6 4l10 9-10 9M20 4l10 9-10 9" fill="none" stroke="var(--g-accent)" strokeWidth="3.5" strokeLinejoin="round" /><path d="M80 4l-10 9 10 9M66 4l-10 9 10 9" fill="none" stroke="#e9905c" strokeWidth="3.5" strokeLinejoin="round" /></svg>
          <div className="text-center leading-tight" title="對方屬性對我方的克制倍率"><div className="text-xl font-black" style={{ color: tone(m2) }}>{word(m2)}</div><div className="text-xs" style={{ color: 'var(--g-muted)' }}>{fmt(m2)}</div></div>
        </div>
        <div className="flex items-center gap-2.5" style={{ textShadow: '0 1px 3px #000' }}>
          <span className="flex gap-1" title={`剩餘 ${aliveCount(p1Team)} 隻（計入勝負）`}>{dots('p1', false)}</span>
          <b className="text-lg">第 {turnNumber} 回合</b>
          {limit > 0 && <span className="text-sm" style={{ color: 'var(--g-muted)' }} title="巔峰 6V6：滿 50 回合依存活精靈數判勝負（額外精靈不計）">/ {limit}</span>}
          <span className="flex gap-1 flex-row-reverse" title={`剩餘 ${aliveCount(p2Team)} 隻（計入勝負）`}>{dots('p2', false)}</span>
        </div>
        {(extrasP1 || extrasP2) && (
          <div className="flex items-center gap-6" title="額外精靈不計入勝負">
            <span className="flex gap-1.5 min-w-[2rem]">{extrasP1 && dots('p1', true)}</span>
            <span className="text-[10px] font-black tracking-widest text-amber-300/90">額外</span>
            <span className="flex gap-1.5 flex-row-reverse min-w-[2rem]">{extrasP2 && dots('p2', true)}</span>
          </div>
        )}
        <span className="text-xs font-bold max-w-[18rem] truncate" style={{ color: 'var(--g-muted)', textShadow: '0 1px 2px #000' }}>
          {phase === actPhaseSelect ? (isLocalPvp && actSide === "p2" ? "P2 請選擇指令" : "請選擇指令") : phase.includes("forced_switch") ? (isLocalPvp && (phase === "forced_switch_p2" || phase === "forced_switch_both") ? "P2 請選擇出戰精靈" : "請選擇出戰精靈") : (isLocalPvp ? PHASE_LABEL_PVP[phase] : PHASE_LABEL[phase]) || ""}
        </span>
        {fieldButton}
      </div>
    );
  };

  /** 技能卡共用判定（與實用風相同規則；轉化以操作側精靈判斷）。 */
  const gameSkillModel = (skill: Skill) => {
    const slot = skill.battleSlot!;
    const original = { ...actElf.skills[slot], battleSlot: slot };
    // 2026-11-16：與引擎同一判定（skillSelectionBlock）；第五技能與一般技能一致。
    const block = skillSelectionBlock(battle, actSide, actElf, slot);
    const disabled = phase !== actPhaseSelect || !!block;
    const reason = !disabled ? '' : block;
    const selected = skillSlot(actElf, actSelectedSkill) === slot;
    const converted = !!actElf.illusion && skill.name !== original.name;
    const skillHidden = hid(actElf, actSide) && (phase !== actPhaseSelect || !!winner);
    const hover = skillHidden ? { ...skill, name: UNKNOWN_SKILL, description: "", specialBadge: undefined, __concealed: true } as any
      : actElf.illusion && !actElf.isInherentInvalid && skill.name !== original.name ? { ...skill, __convertedFrom: original } : skill;
    const showTip = (e: React.MouseEvent<HTMLElement>) => {
      try {
        const rect = e.currentTarget.getBoundingClientRect();
        setHoveredSkillAnchor({ x: rect.left + rect.width / 2, y: rect.top, top: rect.top, bottom: rect.bottom });
        setHoveredSkill({ ...hover, __viewerContext: skillViewKey } as any);
      } catch { /* 略過 */ }
    };
    const onClick = (e: React.MouseEvent<HTMLElement>) => {
      if (disabled) { showTip(e); return; }
      if (phase === actPhaseSelect && selected && hoveredSkill?.battleSlot === slot) { setHoveredSkill(null); setHoveredSkillAnchor(null); return; }
      if (phase === actPhaseSelect) { props.onSkillSelect(actSide, original); showTip(e); }
    };
    return { slot, original, disabled, reason, selected, converted, skillHidden, showTip, onClick,
      abolished: !!original.isAbolished, invalid: !!actElf.isInherentInvalid,
      hide: () => { setHoveredSkill(null); setHoveredSkillAnchor(null); } };
  };

  const renderGameSkills = () => {
    const baseSkills = visibleSkills(actElf).slice(0, 5);
    const fifthSlot = fifthSkillSlot(actElf.skills);
    const ordered = orderBattleSkillsForDisplay(actElf.skills, baseSkills).filter(s => s.battleSlot !== fifthSlot);
    const all = visibleSkills(actElf).slice(0, 5).map(s => actElf.skills[s.battleSlot!]).filter(Boolean);
    const allAbolished = all.length > 0 && all.every(s => s.isAbolished);
    const lockReason = allAbolished ? '所有技能已廢除' : isElfSkillSelectionDisabled(actElf) && phase === actPhaseSelect ? '目前無法選擇技能' : '';
    return (
      <div className="relative h-full grid grid-cols-[11.5rem_minmax(0,1fr)_minmax(0,1fr)] auto-rows-[minmax(4.6rem,1fr)] gap-x-4 gap-y-3 pt-2.5 overflow-y-auto custom-scrollbar" data-act-side={actSide}>
        {renderGameFifth()}
        {ordered.map((skill, i) => {
          const m = gameSkillModel(skill);
          const tag = m.abolished ? null : m.converted ? { text: '轉化', color: '#1c7fb8' } : m.invalid ? { text: '固有效果失效', color: '#b8761c' } : null;
          const peek = m.converted && (convHover === m.slot || !!convPinned[m.slot]);
          const shown: Skill = m.converted && peek ? m.original : skill; // 預設顯示轉化後；切換鈕暫看原技能
          return (
            <button key={i} type="button" className="btg-skill" data-idx={String(i + 1).padStart(2, '0')} style={{ ['--type-c' as any]: typeAccent(m.skillHidden ? '' : skillDisplayType(shown)) }} onClick={m.onClick} onMouseEnter={m.showTip} onMouseLeave={m.hide}
              data-selected={m.selected} data-disabled={m.disabled} data-abolished={m.abolished} data-state={m.converted ? 'conv' : m.invalid ? 'invalid' : undefined}
              aria-disabled={m.disabled} data-skill-disabled={m.disabled ? "true" : "false"} data-skill-disabled-reason={m.reason || undefined}>
              {tag && !m.skillHidden && <span className="btg-tag" style={{ left: '.75rem', background: tag.color }}>{tag.text}</span>}
              {skill.specialBadge && !m.skillHidden && !m.abolished && (
                skill.specialBadge.icon ? (
                  <span title={skill.specialBadge.description} data-skill-badge={skill.specialBadge.text} data-badge-active={skill.isRuneActive ? "true" : "false"}
                    className={`absolute -top-3 right-2 z-[1] grid h-7 w-7 place-items-center overflow-hidden rounded-full border ${skill.specialBadge.border || "border-amber-400/60"} bg-slate-950/90 ${skill.isRuneActive ? skill.specialBadge.animate || "" : "opacity-70"}`}>
                    <img src={skill.specialBadge.icon} alt={skill.specialBadge.text} className="h-full w-full object-contain" draggable={false} />
                  </span>
                ) : (
                <span title={skill.specialBadge.description} data-skill-badge={skill.specialBadge.text} data-badge-active={skill.isRuneActive ? "true" : "false"} className={`absolute -top-2.5 right-2 px-1.5 rounded text-[12px] leading-4 font-black border z-[1] ${skill.specialBadge.bg || "bg-purple-900/90"} ${skill.specialBadge.color || "text-purple-200"} ${skill.specialBadge.border || "border-purple-500/40"} ${skill.isRuneActive ? skill.specialBadge.animate || "" : ""}`}>{skill.specialBadge.text}{skill.isRuneActive ? <span className="ml-0.5 text-[8px] align-middle">●</span> : null}</span>
                )
              )}
              <span className="type">
                {!m.skillHidden && <SkillTypeIcon skill={shown} size={34} />}
              </span>
              <span className="flex-1 min-w-0 flex flex-col gap-1.5">
                <span className="flex items-baseline gap-2 min-w-0">
                  <span className="nm" data-conv-view={m.converted ? (peek ? 'before' : 'after') : undefined} style={m.converted && !peek ? { color: '#9fdcff' } : undefined}>{m.skillHidden ? `${UNKNOWN_SKILL} ${m.slot + 1}` : shown.name}</span>
                  {/* 轉化：預設顯示轉化後；循環圖示暫看原技能（移上＝暫看，點一下＝釘住）。點卡片仍選原槽。 */}
                  {m.converted && !m.skillHidden && (
                    <span role="button" tabIndex={0} className="btg-conv" data-peek={peek ? 'true' : 'false'} data-conv-toggle={m.slot}
                      title={peek ? `轉化後：${skill.name}（${skillDisplayType(skill)}／${skill.category}${skill.category === '屬性' ? '' : `／威力${skill.power || 0}`}）` : `原技能：${m.original.name}（固有效果保留）`}
                      onMouseEnter={() => setConvHover(m.slot)} onMouseLeave={() => setConvHover(h => (h === m.slot ? null : h))}
                      onClick={e => { e.stopPropagation(); setConvPinned(v => ({ ...v, [m.slot]: !v[m.slot] })); }}
                      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); setConvPinned(v => ({ ...v, [m.slot]: !v[m.slot] })); } }}>
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden />
                      <span className="sr-only">原技能 {m.original.name}</span>
                    </span>
                  )}
                </span>
                <span className="flex items-center gap-1.5 flex-nowrap min-w-0 overflow-hidden">
                  <span className="btg-pill"><SkillResources elf={actElf} skill={skill} normalLabel="PP" anonymous={m.skillHidden} /></span>
                  <span className="btg-pill">{shown.category === "屬性" ? <b className="text-emerald-300">屬性</b> : <>威力 <b>{shown.power || 0}</b></>}</span>
                </span>
              </span>
              {m.disabled && m.reason && !m.abolished && !lockReason && !m.skillHidden && <span className="shrink-0 text-[11px] font-black text-rose-300">{m.reason}</span>}
              {m.abolished && <span className="btg-stamp">已廢除</span>}
            </button>
          );
        })}
        {lockReason && <div className="btg-lock" style={{ left: '12.5rem', color: allAbolished ? '#ff8a8e' : '#ffd27a' }}><span>{lockReason}</span></div>}
      </div>
    );
  };

  const renderGameFifth = () => {
    const fifthSlot = fifthSkillSlot(actElf.skills);
    const skill = fifthSlot >= 0 ? visibleSkills(actElf).find(s => s.battleSlot === fifthSlot) : undefined;
    if (!skill) return <div className="btg-fifth row-span-2 self-center opacity-40" aria-hidden="true"><svg viewBox="0 0 190 190"><circle cx="95" cy="95" r="88" fill="rgba(6,10,20,.6)" stroke="var(--g-line)" strokeWidth="2" strokeDasharray="6 8" /></svg></div>;
    const m = gameSkillModel(skill);
    const maxPp = getMaxPp(skill, actElf) || 1;
    const uses = skill.charge !== undefined ? skill.charge : skill.pp;
    return <FifthMedallion className="row-span-2 self-center" name={m.skillHidden ? UNKNOWN_SKILL : skill.name} type={m.skillHidden ? '' : skillDisplayType(skill)}
      ppText={<SkillResources elf={actElf} skill={skill} normalLabel="PP" anonymous={m.skillHidden} />} powerText={skill.category === '屬性' ? '屬性' : `威力 ${skill.power || 0}`}
      ppFrac={Math.max(0, Number(skill.pp) || 0) / maxPp} selected={m.selected} disabled={m.disabled} abolished={m.abolished} empty={uses <= 0}
      originalName={m.converted && !m.skillHidden ? m.original.name : undefined}
      tag={m.abolished ? null : m.converted ? { text: '轉化', color: '#1c7fb8' } : m.invalid ? { text: '固有效果失效', color: '#b8761c' } : null}
      runeBadge={skill.specialBadge && !m.skillHidden && !m.abolished ? (skill.specialBadge.icon
        ? <span title={skill.specialBadge.description} data-skill-badge={skill.specialBadge.text} className={`absolute top-2 right-2 grid h-7 w-7 place-items-center overflow-hidden rounded-full border ${skill.specialBadge.border || "border-amber-400/60"} bg-slate-950/90 ${skill.isRuneActive ? '' : 'opacity-70'}`}><img src={skill.specialBadge.icon} alt={skill.specialBadge.text} className="h-full w-full object-contain" draggable={false} /></span>
        : <span title={skill.specialBadge.description} data-skill-badge={skill.specialBadge.text} className={`absolute top-3 right-2 px-1.5 rounded text-[12px] leading-4 font-black border ${skill.specialBadge.bg || "bg-purple-900/90"} ${skill.specialBadge.color || "text-purple-200"} ${skill.specialBadge.border || "border-purple-500/40"}`}>{skill.specialBadge.text}{skill.isRuneActive ? '●' : ''}</span>) : undefined}
      reason={m.reason && !m.skillHidden ? m.reason : undefined}
      onClick={m.onClick} onMouseEnter={m.showTip} onMouseLeave={m.hide} />;
  };

  const renderGameTeam = () => {
    const focusIdx = gBenchFocus ?? actActiveIndex;
    const focusElf = actTeam[focusIdx];
    const oppForAct = actSide === 'p2' ? p1 : p2;
    const canSwitchPhase = phase === actPhaseSelect || phase.includes("forced_switch");
    const switchPicked = phase === actPhaseSelect && (actSide === 'p1' ? battle.p1RegistryState : battle.p2RegistryState)?.switchPickedRound === (battle.roundNumber ?? battle.turnNumber);
    // 陣亡後強制換人不受切換限制；一般選擇階段依統一判斷（個體／全隊）。
    const swLock = phase === actPhaseSelect ? switchRestrictions(battle, actSide) : { blocked: false, list: [] as ActionRestriction[] };
    const teamLock = swLock.list.some(r => r.scope === 'team'), elfLock = swLock.list.some(r => r.scope === 'elf');
    const deadOf = (elf: Elf) => checkElfDead(elf);
    /** 不能出戰的原因（空字串＝可以）；按鈕不鎖，只用來顯示與擋下動作。 */
    const switchBlock = (idx: number): string => {
      const elf = actTeam[idx];
      if (!elf) return '—';
      if (elf.isExtra) return '額外精靈不可出戰';
      if (idx === actActiveIndex) return '出場中';
      if (elf.isVanished) return '已消逝';
      if (deadOf(elf)) return '已陣亡';
      if (!canSwitchPhase) return '目前不是選擇階段';
      if (switchPicked) return '本回合已選擇切換';
      if (swLock.blocked) return swLock.list.map(restrictionText).join('、');
      return '';
    };
    const doSwitch = (idx: number) => { props.onSwitchElf(actSide, idx); setGBenchFocus(null); setTacticalTab("SKILLS"); };
    gDropRef.current = idx => { if (!switchBlock(idx)) doSwitch(idx); };
    /** 技能能否使用（背包檢視用）：空字串＝可用。 */
    const skillBlock = (elf: Elf, s: Skill, isActive: boolean): string => {
      const orig = elf.skills[s.battleSlot ?? 0] || s;
      if (orig.isAbolished) return '已廢除';
      if (isActive) return skillSelectionBlock(battle, actSide, elf, s.battleSlot ?? 0);
      const uses = s.charge !== undefined ? s.charge : s.pp;
      if (uses <= 0 && !isZeroPpExempt(elf, orig, oppForAct)) return s.charge !== undefined ? '充能不足' : 'PP 耗盡';
      return '';
    };
    const skillsOf = (elf: Elf) => {
      const f = fifthSkillSlot(elf.skills);
      const list = visibleSkills(elf).slice(0, 5);
      return [...list.filter(s => s.battleSlot === f), ...list.filter(s => s.battleSlot !== f)].map(s => ({ s, fifth: s.battleSlot === f }));
    };
    const focusLive = focusIdx === actActiveIndex ? actElf : focusElf;
    const focusSkills = focusLive && !hid(focusLive, actSide) ? skillsOf(focusLive) : [];
    // 拖曳換人：按住精靈拖到「出場中」上放開（觸控同樣適用）；點兩下出戰保留。
    const startDrag = (e: React.PointerEvent, idx: number) => {
      if (e.button !== 0 || switchBlock(idx)) return;
      gDragRef.current = { idx, x: e.clientX, y: e.clientY, moved: false, pointerId: e.pointerId };
    };
    const skillChip = (elf: Elf, s: Skill, fifth: boolean, isActive: boolean, key: React.Key) => {
      const block = skillBlock(elf, s, isActive);
      const maxPp = getMaxPp(s, elf) || 1;
      const uses = s.charge !== undefined ? s.charge : s.pp;
      return (
        <span key={key} className="btg-benchskill" data-fifth={fifth} data-unusable={block ? 'true' : undefined}
          title={`${s.name}${fifth ? '（第五技能）' : ''}${block ? `\n不可使用：${block}` : ''}\n${s.description ? skillDescriptionText(s) : ''}`}>
          <SkillTypeIcon skill={s} size={22} />
          <span className="min-w-0 flex-1 flex flex-col leading-tight">
            <b className="text-xs truncate">{s.name}</b>
            <span className="text-[10px] whitespace-nowrap" style={{ color: block ? '#ff9aa0' : 'var(--g-muted)' }}>
              {block || `${s.charge !== undefined ? `充能 ${uses}` : `PP ${uses}/${maxPp}`}・${s.category === '屬性' ? '屬性' : `威力 ${s.power || 0}`}`}
            </span>
            {s.charge === undefined && <span className="btg-ppbar" aria-hidden><span style={{ width: `${Math.max(0, Math.min(1, (Number(s.pp) || 0) / maxPp)) * 100}%` }} /></span>}
          </span>
        </span>
      );
    };
    return (
      <div className="h-full flex flex-col gap-2 pt-2 relative" data-team-side={actSide} data-team-lock={teamLock ? 'team' : elfLock ? 'elf' : undefined}>
        <div className="absolute right-0 -top-1 z-[2] btg-seg" role="tablist" aria-label="背包檢視">
          <button type="button" role="tab" aria-selected={gTeamView === 'elves'} data-active={gTeamView === 'elves'} onClick={() => setGTeamView('elves')}>精靈</button>
          <button type="button" role="tab" aria-selected={gTeamView === 'skills'} data-active={gTeamView === 'skills'} onClick={() => setGTeamView('skills')} data-team-view-skills>技能一覽</button>
        </div>
        {gTeamView === 'skills' ? (
          <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar flex flex-col gap-1.5 pr-1 pt-5" data-team-skill-table>
            {teamBagEntries.map(({ elf: teamElf, idx }, row) => {
              if (!teamElf) return null;
              const isActive = idx === actActiveIndex;
              // 在場者讀即時狀態（隊伍陣列可能尚未同步廢除、PP 等變化）。
              const elf = isActive ? actElf : teamElf;
              const hidden = hid(elf, actSide);
              return (
                <React.Fragment key={`${actSide}-st-${idx}`}>
                {(row === 0 || !!teamBagEntries[row - 1].elf?.isExtra !== !!teamElf.isExtra) && (
                  <h4 className="text-xs font-bold" style={{ color: 'var(--g-muted)' }}>
                    {teamElf.isExtra ? '額外精靈' : '普通精靈'}
                  </h4>
                )}
                <div className="flex items-center gap-2" data-dead={deadOf(elf) || !!elf.isVanished}>
                  <span className="w-[6.5rem] shrink-0 flex items-center gap-1.5 min-w-0">
                    <span className="block w-7 h-7 shrink-0 rounded-full overflow-hidden bg-slate-900"><ElfAvatar elf={elf} battleSide={actSide} kind="head" className="w-full h-full object-cover" /></span>
                    <span className="text-[11px] font-black truncate" style={{ color: isActive ? '#4fc3f7' : elf.isExtra ? '#e0b45a' : undefined }}>{hidden ? UNKNOWN_ELF : elf.name}</span>
                  </span>
                  {hidden ? <span className="text-xs bt-muted">{UNKNOWN_SKILL}</span>
                    : <span className="flex-1 min-w-0 grid grid-cols-5 gap-1.5">{skillsOf(elf).map(({ s, fifth }) => skillChip(elf, s, fifth, isActive, s.battleSlot ?? s.name))}</span>}
                </div>
                </React.Fragment>
              );
            })}
          </div>
        ) : (<>
        {/* 2026-11-14：背包可左右滑動（觸控滑、滑鼠滾輪橫移），超過 6 隻不再擠壓。 */}
        <div ref={gameBenchScroll.ref} {...gameBenchScroll.bind} tabIndex={0} aria-label="左右捲動精靈" onDragStart={e => e.preventDefault()} className="grid gap-2 h-[5.9rem] overflow-x-auto overflow-y-hidden custom-scrollbar snap-x" data-bench-scroll
          style={{ gridAutoFlow: 'column', gridAutoColumns: `max(5.5rem, calc((100% - ${5 * 0.5}rem) / 6))`, overscrollBehaviorX: 'contain' }}
          onWheel={e => { const el = e.currentTarget; if (el.scrollWidth > el.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) el.scrollLeft += e.deltaY; }}>
          {teamBagEntries.map(({ elf, idx }) => {
            if (!elf) return <span key={idx} />;
            const isExtra = !!elf.isExtra;
            const isDead = deadOf(elf);
            const sheltered = !!(elf.currentHp <= 0 && elf.deathImmunity && elf.deathImmunity.deathImmuneTurns > 0);
            const isActive = idx === actActiveIndex;
            const focused = idx === focusIdx;
            const block = switchBlock(idx);
            const canSwitch = !block;
            // 2026-12-05：個體放逐（banishedElves）也要用既有的鎖罩呈現，別讓玩家點下去才知道。
            const banishedLock = !isExtra && !isActive && !isDead && !elf.isVanished ? switchTargetRestriction(battle, actSide, elf) : null;
            const lockedCandidate = (swLock.blocked || !!banishedLock) && !isExtra && !isActive && !isDead && !elf.isVanished;
            const lockedReason = banishedLock ? banishedLock.reason : teamLock ? swLock.list.map(restrictionText).join('、') : swLock.list.filter(r => r.scope === 'elf').map(restrictionText).join('、');
            const tag = elf.isVanished ? ['消逝', '#6b21a8'] : isDead ? ['陣亡', '#8a2a33'] : sheltered ? ['庇護中', '#7a3ab8'] : isActive ? ['出場中', '#1c8fb8'] : isExtra ? ['額外精靈', '#b8761c'] : null;
            const pct = elf.maxHp > 0 ? (elf.currentHp / elf.maxHp) * 100 : 0;
            const dragOver = !!gDrag && isActive && gDrag.over;
            return (
              <div key={`${actSide}-g-${idx}`} className="btg-bench" data-focus={focused} data-active={isActive} data-extra={isExtra} data-dead={isDead || !!elf.isVanished}
                data-switch-lock={lockedCandidate ? (banishedLock ? 'elf' : teamLock ? 'team' : 'elf') : isActive && elfLock ? 'self' : undefined}
                data-drop-switch={isActive ? 'true' : undefined} data-drop-over={dragOver ? 'true' : undefined} data-dragging={gDrag?.idx === idx ? 'true' : undefined}>
                <button type="button" className="w-full h-full flex flex-col items-center justify-center gap-1 touch-pan-x" aria-disabled={!canSwitch && !isExtra}
                  data-bench-idx={idx}
                  title={`${hid(elf, actSide) ? UNKNOWN_ELF : elf.name}${canSwitch ? (focused ? '\n再點一下出戰，或拖曳左上角把手（消耗一回合）' : '\n點一下看技能，再點一下出戰；也可拖曳左上角把手') : !isActive && !isExtra ? `\n無法出戰：${block}` : ''}`}
                  onClick={() => {
                    if (gDragRef.current?.suppressClick) { gDragRef.current = null; return; }
                    if (!focused) { setGBenchFocus(idx); return; }
                    if (canSwitch) doSwitch(idx);
                    else if (!hid(elf, actSide)) setSelectedElfDetail({ elf, side: actSide, idx });
                  }}>
                  <span className="relative">
                    <span className="block w-11 h-11 rounded-full overflow-hidden bg-slate-900"><ElfAvatar elf={elf} battleSide={actSide} kind="head" className="w-full h-full object-cover" /></span>
                    {!hid(elf, actSide) && <span className="absolute -right-2 -bottom-1"><TypeIcon type={elf.type} size={16} /></span>}
                  </span>
                  <span className="text-[11px] font-black max-w-full truncate">{hid(elf, actSide) ? UNKNOWN_ELF : elf.name}</span>
                  <span className="w-4/5 h-1 rounded bg-black/50 overflow-hidden"><span className={`block h-full ${getHpBarColor(elf.currentHp, elf.maxHp)}`} style={{ width: `${pct}%` }} /></span>
                  {!hid(elf, actSide) && !elf.isVanished && <span className="text-[10px] font-bold tabular-nums leading-none" style={{ color: 'var(--g-muted)' }} data-bench-hp={idx}
                    title={`${formatFullNumber(Math.max(0, elf.currentHp))} / ${formatFullNumber(elf.maxHp)}`}>{formatCompactHud(Math.max(0, elf.currentHp))}/{formatCompactHud(elf.maxHp)}</span>}
                </button>
                {!hid(elf, actSide) && <button type="button" aria-label="精靈詳情" title="精靈詳情" onClick={() => setSelectedElfDetail({ elf, side: actSide, idx })}
                  className="absolute right-1 top-1 w-5 h-5 rounded-full border border-white/40 bg-black/55 text-[11px] font-black leading-none">i</button>}
                {canSwitch && <button type="button" aria-label="拖曳換人" title="拖到「出場中」以切換"
                  className="absolute left-1 top-1 z-[1] w-5 h-5 touch-none cursor-grab rounded border border-white/40 bg-black/55 text-[11px]"
                  onPointerDown={e => { e.stopPropagation(); startDrag(e, idx); }}
                  onClick={() => { if (!gDragRef.current?.suppressClick) setGBenchFocus(idx); }}>⠿</button>}
                {tag && <span className="absolute left-1 -top-2 px-1 rounded text-[10px] font-black text-white leading-4" style={{ background: tag[1] }}>{tag[0]}</span>}
                {isActive && elfLock && <span className="btg-lockchip" data-scope="elf" title={swLock.list.filter(r => r.scope === 'elf').map(restrictionText).join('\n')}>⛓ 個體</span>}
                {lockedCandidate && <span className="btg-lockcover" aria-hidden title={lockedReason || '無法主動切換上場'}>⛓</span>}
                {focused && canSwitch && <span className="absolute left-1/2 -bottom-2 -translate-x-1/2 px-2 rounded text-[10px] font-black leading-4 bg-amber-400 text-slate-900 whitespace-nowrap">再點出戰</span>}
                {dragOver && <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-slate-900 bg-amber-300/85 rounded-[inherit] pointer-events-none">放開換人</span>}
              </div>
            );
          })}
        </div>
        {swLock.blocked && (
          <div className="flex items-center gap-2 flex-wrap text-[11px] font-black" data-switch-lock>
            {swLock.list.map((r, i) => <span key={i} className="btg-lockline" data-scope={r.scope} title={r.source ? `來源：${r.source}` : undefined}>⛓ {r.scope === 'team' ? '全隊' : '在場精靈'}｜{restrictionText(r)}</span>)}
          </div>
        )}
        <div className="flex-1 min-h-0 flex items-center gap-2 px-2 rounded-xl border" style={{ borderColor: 'var(--g-line)', background: 'var(--g-pill)' }} data-bench-skills>
          <span className="text-xs font-black shrink-0 max-w-[7rem] truncate" style={{ color: 'var(--g-accent)' }}>{focusElf ? (hid(focusElf, actSide) ? UNKNOWN_ELF : focusElf.name) : ''}</span>
          {focusLive && focusSkills.map(({ s, fifth }) => skillChip(focusLive, s, fifth, focusIdx === actActiveIndex, s.battleSlot ?? s.name))}
          {focusElf && hid(focusElf, actSide) && <span className="text-xs bt-muted">{UNKNOWN_SKILL}</span>}
        </div>
        </>)}
        {gDrag?.moved && actTeam[gDrag.idx] && (
          <div className="fixed pointer-events-none z-[120] w-12 h-12 rounded-full overflow-hidden border-2 border-amber-300 shadow-[0_0_14px_rgba(255,210,122,.7)]" style={{ left: gDrag.x - 24, top: gDrag.y - 24 }} data-drag-ghost>
            <ElfAvatar elf={actTeam[gDrag.idx]} battleSide={actSide} kind="head" className="w-full h-full object-cover" />
          </div>
        )}
      </div>
    );
  };

  const renderGameLayout = () => {
    const cmds: { key: "SKILLS" | "TEAM" | "ITEMS" | "RETREAT"; label: string; en: string }[] = [
      { key: "SKILLS", label: "戰鬥", en: "FIGHT" }, { key: "ITEMS", label: "道具", en: "ITEM" }, { key: "TEAM", label: "精靈", en: "TEAM" }, { key: "RETREAT", label: "撤退", en: "ESCAPE" },
    ];
    return (
      <div className="absolute inset-0 btg">
        <div ref={fieldRef} className="absolute inset-x-0 top-[120px] bottom-[214px] pointer-events-none">
          {renderSprite("p1")}
          {renderSprite("p2")}
        </div>

        {(["p1", "p2"] as const).map(side => (
          <div key={side} ref={el => { hudRefs.current[side] = el; }} style={{ zIndex: Z.HUD }}
            className={`absolute top-[54px] ${side === "p1" ? "left-3" : "right-3"} w-[min(520px,32%)] pointer-events-none`}>
            {renderGameHud(side)}
          </div>
        ))}
        <div style={{ zIndex: Z.HUD }} className="absolute top-2 left-1/2 -translate-x-1/2">{renderGameMatch()}</div>

        {/* 對戰控制圓圈：放在指令列上方，展開往下，避免遮住上方印記／buff。 */}
        <div style={{ zIndex: Z.CONTROLS + 2 }} className="btg-controls-circle-anchor absolute bottom-[166px] right-4 pointer-events-auto">
          {renderBattleControls(true, true)}
        </div>

        {/* 戰報 */}
        <div style={{ zIndex: Z.LOG }} className="absolute left-1/2 -translate-x-1/2 bottom-[214px] w-[min(620px,40%)] flex flex-col items-center pointer-events-auto">
          {logOpen && <div className="w-full h-[min(46vh,420px)] min-h-0 flex">{<div className="flex-1 min-w-0">{renderBattleLog()}</div>}</div>}
          <button type="button" className="btg-logtab" data-log-toggle data-active={logOpen} onClick={() => setLogOpen(v => !v)}>{logOpen ? '戰報 ▾' : '戰報'}</button>
        </div>

        {/* 指令區 */}
        <div style={{ zIndex: Z.CONTROLS }} className="btg-dock absolute inset-x-0 bottom-0 h-[214px] pointer-events-auto flex items-end gap-4 px-4 pb-3">
          <span className="btg-dock-stripe" aria-hidden="true" />
          <span className="btg-dock-ghost" aria-hidden="true">BATTLE // ROUND {String(turnNumber).padStart(2, '0')}</span>
          <div inert={props.paused} className="flex-1 min-w-0 h-[196px]">
            {tacticalTab === "TEAM" || tacticalTab === "ITEMS" ? (
              <div className="h-full flex gap-4 items-center">
                {renderGameFifth()}
                <div className="flex-1 min-w-0 h-full">{tacticalTab === "TEAM" ? renderGameTeam() : <div className="h-full overflow-y-auto custom-scrollbar space-y-2 bt-panel p-2">{renderTacticalOther()}</div>}</div>
              </div>
            ) : <SkillActionArea passOnly={passOnly} onPass={doPass}>{renderGameSkills()}</SkillActionArea>}
          </div>
          <div className="grid grid-cols-2 gap-2.5 w-[17rem] h-[148px] mb-0 shrink-0" title="">
            {cmds.map(c => (
              <button key={c.key} type="button" className="btg-cmd" data-en={c.en} data-active={c.key !== 'RETREAT' && tacticalTab === c.key} data-danger={c.key === 'RETREAT'}
                disabled={c.key === 'RETREAT' && props.retreat?.allowed === false} title={c.key === 'RETREAT' && props.retreat?.allowed === false ? '第 10 回合起可撤退' : undefined}
                onClick={() => c.key === 'RETREAT' ? setGConfirmRetreat(true) : (setTacticalTab(c.key), setGBenchFocus(null))}>
                {c.label}
                {c.key === 'ITEMS' && props.potionLimit && <span className="btg-badge" style={props.potionLimit.left > 0 ? undefined : { background: '#e5484d', color: '#fff' }}>{props.potionLimit.left}</span>}
                {c.key === 'TEAM' && phase === actPhaseSelect && switchRestrictions(battle, actSide).blocked && <span className="btg-lockmark" title={switchRestrictions(battle, actSide).list.map(restrictionText).join('\n')}>⛓</span>}
                {c.key === 'ITEMS' && (() => { const it = itemRestrictions(battle, actSide); return it.blocked ? <span className="btg-lockmark" title={it.list.map(restrictionText).join('\n')}>🚫</span> : it.backlash ? <span className="btg-lockmark btg-lockmark-backlash" title={`${restrictionText(it.backlash)}：藥劑效果反轉`}>反噬</span> : null; })()}
              </button>
            ))}
          </div>
        </div>

        {gConfirmRetreat && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 pointer-events-auto" onClick={() => setGConfirmRetreat(false)}>
            <div className="bt-panel p-6 flex flex-col items-center gap-4 w-[22rem]" onClick={e => e.stopPropagation()}>
              <span className="text-lg font-black">{props.retreat?.loss ? '撤退判負？' : '確定撤退？'}</span>
              {props.retreat?.loss && <span className="text-xs text-slate-300">本局記為落敗（系列賽／天梯）。</span>}
              <div className="flex gap-3">
                <button type="button" className="bt-btn px-6 py-2 text-sm" onClick={() => setGConfirmRetreat(false)}>取消</button>
                <button type="button" className="bt-btn px-6 py-2 text-sm !text-rose-200 !border-rose-700" onClick={() => { setGConfirmRetreat(false); props.onBackToMenu(); }}>撤退</button>
              </div>
            </div>
          </div>
        )}
        {gInspector && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 p-4 pointer-events-auto" onClick={() => setGInspector(false)}>
            <div className="bt-panel w-full max-w-3xl max-h-[85vh] overflow-y-auto custom-scrollbar p-4" onClick={e => e.stopPropagation()}>
              <div className="flex justify-between items-center mb-3"><span className="bt-title">效果總覽</span><button type="button" className="bt-btn" onClick={() => setGInspector(false)}>✕</button></div>
              <Suspense fallback={detailLoading}><StatusInspector state={battle} /></Suspense>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div ref={battleRootRef} data-battle-root data-layout={gameLayout ? "game" : "classic"} data-gskin={layoutPrefs.skin} data-skin={interstellarBattleSkin(props.specialMode,props.interstellarVariant)} className="h-full w-full bg-transparent overflow-clip relative font-sans text-slate-200">
      <Suspense fallback={<div role="status" className="absolute inset-0 z-[10000] grid place-content-center gap-3 bg-slate-950/90 text-center"><p>載入戰鬥結算…</p><button type="button" className="bt-btn p-3" onClick={props.onBackToMenu}>返回</button></div>}>
      {winner && !props.specialMode && resultSummary && <BattleResult note={props.matchNote}
        onNextGame={props.onNextGame} seriesOver={props.seriesOver} confirmHome={props.confirmHome}
        winner={winner as any} battleMode={props.battleMode || "PVE"} summary={resultSummary} p1Team={resultTeams.p1} p2Team={resultTeams.p2} format={props.formatLabel || "自由戰"} onRestart={props.onReset} onHome={props.onBackToMenu} />}
      {winner && props.specialMode === "destiny" && resultSummary && <BattleResult winner={winner as any} battleMode={props.battleMode || "PVE"} summary={resultSummary} p1Team={resultTeams.p1} p2Team={resultTeams.p2} format="命運之輪" onHome={props.onBackToMenu} homeLabel="返回命運之輪" />}
      {winner && props.specialMode && (props.specialMode !== "destiny" || !resultSummary) && <SpecialBattleEndDialog winner={winner} mode={props.specialMode} variant={props.interstellarVariant} onBack={props.onBackToMenu} />}
      </Suspense>
      {/* 2026-11-02：動畫／結算期間不再全螢幕攔截點擊。
          改為只在戰場中央顯示半透明提示，玩家仍可 hover 技能、查看精靈、切換分頁。
          指令列本身由 phase 判定禁用（送出指令的按鈕會變灰），不影響檢視。 */}
      {/* 原廠風：階段文字已在回合欄下方，不再疊一顆浮動提示蓋住克制倍率 */}
      {!gameLayout && (phase === "resolving" || phase === "processing") && (
        <div className="pointer-events-none fixed left-1/2 top-6 z-[95] -translate-x-1/2 rounded-full border border-cyan-500/30 bg-slate-950/70 px-4 py-1.5 text-[11px] font-black text-cyan-200 backdrop-blur-sm">
          演出中…（可自由查看技能與精靈）
        </div>
      )}

      {/* Background Blueprint Grid - Lower Opacity to show theme background */}
      <div className="absolute inset-0 bg-[linear-gradient(rgba(6,182,212,0.02)_1px,transparent_1px),linear-gradient(90deg,rgba(6,182,212,0.02)_1px,transparent_1px)] bg-[size:40px_40px] [mask-image:radial-gradient(ellipse_at_center,black,transparent)] pointer-events-none" />

      {gameLayout ? renderGameLayout() : renderFixedLayout()}
      {/* 全屏演出層：FX_BACKDROP，鋪滿整個戰鬥畫面；在場地／訊息欄之上，HUD、指令列、飄字（battleLayers.ts）一律在它之上 */}
      <BattleFxLayer />


      {/* Trait / Soul Mark Modal */}
      <AnimatePresence>
        {modalContent && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setModalContent(null)}>
            <motion.div 
              initial={{ scale: 0.9, opacity: 0, y: 20 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.9, opacity: 0, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog" aria-modal="true" aria-label={modalContent.title}
              className="bt-panel max-w-xl w-full p-6 relative max-h-[85vh] flex flex-col overflow-hidden"
            >
              <button 
                onClick={() => setModalContent(null)} aria-label="關閉效果詳情"
                className="absolute top-4 right-4 text-slate-500 hover:text-white transition-colors bg-slate-800 rounded-full w-8 h-8 flex items-center justify-center z-10"
              >
                ✕
              </button>
              <h3 className="bt-title text-xl mb-4 pr-6 leading-tight shrink-0 flex items-center gap-3">
                {modalContent.icon && (
                  <img src={modalContent.icon} alt="" className="h-10 w-10 shrink-0 rounded-md border border-white/20 bg-slate-950/80 object-contain" draggable={false} />
                )}
                <span className="min-w-0">{modalContent.title}</span>
              </h3>
              <div className="overflow-y-auto custom-scrollbar pr-2">
                {modalContent.body ?? <EffectDescription description={modalContent.content ?? ""} className="text-sm text-slate-300 leading-relaxed font-medium" />}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {pickingItem && (
        <Suspense fallback={null}>
          <BagElfPickerModal teams={{ p1: p1Team, p2: p2Team }} viewerSide={actSide}
            filter={pickingItem.revivalTargetKey?x=>x.side===actSide&&x.zone==='active'&&x.elf.maxHp>0:undefined}
            title={`${pickingItem.name}：選擇精靈目標`}
            onClose={() => setPickingItem(null)}
            onPick={(side, battleId) => { const item = pickingItem; setPickingItem(null); props.onUseItem(actSide, { ...item, picked: { side, battleId } }); setTacticalTab("SKILLS"); }} />
        </Suspense>
      )}

      {/* Global Skill Tooltip - Moved to root level with dynamic positioning */}
      {/* key=skillViewKey：換操作方／階段／出戰精靈時整個浮窗層重建，上一方的技能內容立即離開 DOM（不播離場動畫，避免雙人同屏時對面瞥見殘影）；同一情境內滑鼠離開仍照常淡出。 */}
      {createPortal(<AnimatePresence key={skillViewKey}>
        {hoveredSkill && (hoveredSkill as any).__viewerContext === skillViewKey && hoveredSkillAnchor && (
          <div data-skill-tooltip
            style={(() => {
              const spaceAbove = hoveredSkillAnchor.top || hoveredSkillAnchor.y;
              const showBelow = spaceAbove < 350; // Tooltip is approx 320px tall
              // 轉化技能左右兩欄，浮窗較寬：左右邊界依實際半寬收斂。
              const half = (hoveredSkill as any).__convertedFrom ? Math.min(440, window.innerWidth / 2 - 8) : 260;
              return {
                position: 'fixed',
                left: Math.min(Math.max(half, hoveredSkillAnchor.x), window.innerWidth - half),
                top: showBelow ? (hoveredSkillAnchor.bottom || hoveredSkillAnchor.y) + 15 : (hoveredSkillAnchor.top || hoveredSkillAnchor.y) - 15,
                transform: showBelow ? 'translateX(-50%)' : 'translate(-50%, -100%)',
                zIndex: 10002,
                pointerEvents: 'none',
              };
            })()}
          >
            <motion.div 
              initial={{ opacity: 0, y: 10, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 10, scale: 0.9 }}
              className={`${(hoveredSkill as any).__convertedFrom ? "w-[min(880px,calc(100vw-16px))]" : "w-[500px]"} max-h-[calc(100vh-24px)] overflow-hidden bg-slate-950/95 border-2 border-cyan-500 rounded-2xl p-6 shadow-[0_0_100px_rgba(0,0,0,0.8),0_0_20px_rgba(6,182,212,0.3)] backdrop-blur-3xl ring-1 ring-white/10 pointer-events-none`}
            >
                <div className="flex justify-between items-start mb-4 border-b border-white/10 pb-4">
                  <div>
                    <h3 className="text-2xl font-black text-white tracking-tight flex items-center gap-3">
                      {hoveredSkill.name}
                      {!(hoveredSkill as any).__concealed && <span className={`px-2.5 py-1 rounded text-[11px] uppercase tracking-widest font-black ${getAttributeBadgeColor(skillDisplayType(hoveredSkill))} inline-flex items-center gap-1.5`}>
                        <SkillTypeIcon skill={hoveredSkill} size={18} showLabelWhenMissing={false} />{skillDisplayTypeLabel(hoveredSkill)}
                      </span>}
                    </h3>
                    <div className="flex gap-3 mt-2">
                      <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest bg-slate-800/80 px-2 py-0.5 rounded border border-white/5">種類: {hoveredSkill.category}</span>
                      <span className="text-[10px] text-slate-400 font-black bg-slate-800/80 px-2 py-0.5 rounded border border-white/5"><SkillResources elf={actElf} skill={hoveredSkill} anonymous={(hoveredSkill as any).__concealed} /></span>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-4xl font-black text-rose-500 italic leading-none drop-shadow-[0_0_15px_rgba(244,63,94,0.4)]">
                      {hoveredSkill.category === "屬性" ? "屬性" : (hoveredSkill.power || "--")}
                    </div>
                    <div className="text-[9px] text-slate-500 font-black uppercase tracking-widest mt-1.5 opacity-60">
                      {hoveredSkill.category === "屬性" ? "STATUS SKILL" : "ATTACK POWER"}
                    </div>
                  </div>
                </div>
                
                <div className="bg-slate-900/60 rounded-xl px-4 py-3 mb-4 border border-white/5 min-h-[60px] flex flex-col justify-center">
                  {(hoveredSkill as any).__convertedFrom ? (
                    <div className="grid grid-cols-2 gap-3 items-start" data-conv-boxes>
                      <div className="rounded-lg border border-cyan-400/60 bg-cyan-950/40 px-3 py-2" data-conv-box="after">
                        <div className="text-[11px] font-black text-cyan-300 mb-1">轉化後 · {hoveredSkill.name}</div>
                        {hoveredSkill.description ? <EffectDescription skill={hoveredSkill} description={hoveredSkill.description} className="text-slate-200 text-[13px] font-medium" /> : <p className="text-slate-400 text-sm">無描述</p>}
                      </div>
                      <div className="rounded-lg border border-dashed border-amber-400/50 bg-amber-950/20 px-3 py-2" data-conv-box="before" title="轉化前技能的固有效果保留">
                        <div className="text-[11px] font-black text-amber-300 mb-1">轉化前 · {(hoveredSkill as any).__convertedFrom.name}</div>
                        {(() => { const kept = inherentEffectLines((hoveredSkill as any).__convertedFrom); return (
                          <div className="mb-1.5 text-[11px] text-amber-200/90" data-conv-inherent={kept.length} title={kept.join('\n') || '無固有效果'}>
                            保留固有效果 {kept.length} 項{kept.length ? '：' : ''}{kept.map(t => <div key={t} className="pl-2 text-amber-100/90">■ {t}</div>)}
                          </div>); })()}
                        <EffectDescription skill={(hoveredSkill as any).__convertedFrom} description={(hoveredSkill as any).__convertedFrom.description || ''} className="text-slate-400 text-[11px]" />
                      </div>
                    </div>
                  ) : hoveredSkill.description ? (
                    <EffectDescription skill={hoveredSkill} description={hoveredSkill.description} className="text-slate-200 text-[13px] font-medium" />
                  ) : <p className="text-slate-400 text-sm">該技能尚未登載詳細描述文本。</p>}
                  {hoveredSkill.specialBadge && (
                    <div className={`mt-3 px-3 py-2 rounded-xl border text-xs font-bold flex flex-col gap-1 ${hoveredSkill.specialBadge.bg || 'bg-amber-950/80'} ${hoveredSkill.specialBadge.color || 'text-amber-200'} ${hoveredSkill.specialBadge.border || 'border-amber-500/40'}`}>
                      <div className="flex items-center justify-between font-black">
                        <span className="flex items-center gap-1.5 text-amber-300">
                          {hoveredSkill.specialBadge.icon
                            ? <img src={hoveredSkill.specialBadge.icon} alt={hoveredSkill.specialBadge.text} className="h-6 w-6 rounded-full border border-amber-400/60 bg-slate-950/90 object-contain" draggable={false} />
                            : '✨'} {hoveredSkill.specialBadge.text}
                        </span>
                        <span className={`text-[10px] px-1.5 py-0.5 rounded border ${hoveredSkill.isRuneActive ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' : 'bg-slate-800/80 text-slate-400 border-slate-700/60'}`}>
                          {hoveredSkill.isRuneActive ? '【已激活】' : '【未激活】'}
                        </span>
                      </div>
                      {hoveredSkill.specialBadge.description && (
                        <div className="text-[11px] font-normal text-slate-300 leading-normal">
                          {hoveredSkill.specialBadge.description}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex justify-between items-center text-[11px] font-black uppercase tracking-widest">
                  <div className="flex gap-5">
                    <span className="flex items-center gap-2 text-emerald-400"><div className="w-2 h-2 bg-emerald-500 rounded-full shadow-[0_0_8px_rgba(16,185,129,0.5)]" /> 基礎命中率: {skillFrameAccuracy(hoveredSkill)}% · 本次命中率: {Math.round(computeHitChance(actElf, actSide === "p1" ? p2 : p1, hoveredSkill, (e) => getStatuses(e), actSide === "p1" ? battle.p2RegistryState : battle.p1RegistryState, actSide === "p1" ? battle.p1RegistryState : battle.p2RegistryState) * 100)}%</span>
                    <span className="flex items-center gap-2 text-cyan-400"><div className="w-2 h-2 bg-cyan-500 rounded-full shadow-[0_0_8px_rgba(6,182,212,0.5)]" /> 先制級: {hoveredSkill.priority || 0}</span>
                    {hasInnateSureHit(hoveredSkill) && <span className="flex items-center gap-2 text-emerald-300"><div className="w-2 h-2 bg-emerald-300 rounded-full" /> 必中</span>}
                    {skillFrameCrit(hoveredSkill) && <span className="flex items-center gap-2 text-rose-300"><div className="w-2 h-2 bg-rose-400 rounded-full" /> 暴擊率: {skillFrameCrit(hoveredSkill)}</span>}
                  </div>
                  {hoveredSkill.category !== "屬性" && (
                    <span className="text-amber-400 bg-amber-500/10 px-3 py-1 rounded border border-amber-500/30 shadow-[0_0_10px_rgba(245,158,11,0.1)]">
                      {hoveredSkill.category === "物理" ? "物理攻擊" : "特殊攻擊"}
                    </span>
                  )}
                </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>, document.body)}

      {/* Display Settings Modal */}
      <AnimatePresence>
        {showDisplaySettings && (
          <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowDisplaySettings(false)}>
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-md bg-[#0A0D14]/95 border-2 border-cyan-500/60 rounded-2xl p-6 shadow-2xl backdrop-blur-xl text-slate-200"
            >
              <div className="flex justify-between items-center mb-4 pb-3 border-b border-cyan-500/20">
                <h3 className="text-base font-black text-white flex items-center gap-2">
                  <Layout className="w-5 h-5 text-cyan-400" />
                  <span>戰鬥卡片顯示設定</span>
                </h3>
                <button
                  onClick={() => setShowDisplaySettings(false)}
                  className="text-slate-400 hover:text-white text-sm font-bold px-2 py-1 bg-slate-800/80 rounded hover:bg-slate-700 transition-colors cursor-pointer"
                >
                  ✕
                </button>
              </div>

              <div className="flex items-center justify-between mb-4 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-xs font-bold text-slate-300" title="場上精靈全身圖的顯示方式">精靈立繪</span>
                <div className="ios-segment">
                  {([["show", "顯示"], ["dim", "半透明"], ["hide", "隱藏"]] as const).map(([k, l]) => (
                    <button key={k} data-active={spriteMode === k} onClick={() => setSpriteMode(k)}>{l}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between mb-4 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800" data-layout-style-setting>
                <span className="text-xs font-bold text-slate-300" title="原廠風：參照原廠排版的新介面；實用風：舊版資訊密集介面（手機直向固定使用實用風）">介面風格</span>
                <div className="ios-segment">
                  {([["game", "原廠風"], ["classic", "實用風"]] as const).map(([k, l]) => (
                    <button key={k} data-active={layoutPrefs.style === k} onClick={() => layoutPrefs.setStyle(k)}>{l}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between mb-4 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-xs font-bold text-slate-300" title="原廠風的外觀；星蝕迴廊固定黑漆鎏金">原廠風外觀</span>
                <div className="ios-segment">
                  {BATTLE_GAME_SKINS.map(([k, l]) => (
                    <button key={k} data-active={layoutPrefs.skin === k} onClick={() => layoutPrefs.setSkin(k)}>{l}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between mb-4 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800">
                <span className="text-xs font-bold text-slate-300" title="原廠風頭像下方的能力／異常／常駐／印記／回合整排">效果列</span>
                <div className="ios-segment">
                  {([[false, "顯示"], [true, "收起"]] as const).map(([k, l]) => (
                    <button key={l} data-active={layoutPrefs.trayHidden === k} onClick={() => layoutPrefs.setTrayHidden(k)}>{l}</button>
                  ))}
                </div>
              </div>
              <div className="flex items-center justify-between mb-4 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800" data-effect-icon-mode-setting>
                <span className="text-xs font-bold text-slate-300" title="文字方格：原廠直式正方形（名稱＋數值）；圖示模式：加上自繪圖示，格子會變寬">效果圖示</span>
                <div className="ios-segment">
                  {([["text", "文字方格"], ["icon", "圖示模式"]] as const).map(([k, l]) => (
                    <button key={k} data-active={layoutPrefs.effectIconMode === k} onClick={() => layoutPrefs.setEffectIconMode(k)}>{l}</button>
                  ))}
                </div>
              </div>
              <p className="text-xs text-slate-400 mb-4 leading-relaxed">
                卡片資訊區塊：
              </p>

              <div className="grid grid-cols-2 gap-3 mb-6">
                {Object.entries(SECTION_LABELS).map(([key, label]) => (
                  <label
                    key={key}
                    className="flex items-center gap-2.5 p-2.5 rounded-xl bg-slate-900/60 border border-slate-800 hover:border-cyan-500/40 cursor-pointer transition-all select-none group"
                  >
                    <input
                      type="checkbox"
                      checked={!!sectionVisibility[key]}
                      onChange={() => setSectionVisibility(prev => ({ ...prev, [key]: !prev[key] }))}
                      className="w-4 h-4 rounded border-slate-700 text-cyan-500 focus:ring-cyan-500/40 focus:ring-offset-0 bg-slate-800 cursor-pointer"
                    />
                    <span className="text-xs font-bold text-slate-300 group-hover:text-white transition-colors">
                      {label}
                    </span>
                  </label>
                ))}
              </div>

              <div className="flex justify-between items-center pt-3 border-t border-slate-800">
                <button
                  onClick={() => setSectionVisibility(DEFAULT_SECTION_VISIBILITY)}
                  className="text-xs text-slate-400 hover:text-cyan-400 font-bold transition-colors cursor-pointer"
                >
                  重置為預設全部顯示
                </button>
                <button
                  onClick={() => setShowDisplaySettings(false)}
                  className="px-4 py-1.5 bg-cyan-600 hover:bg-cyan-500 text-white font-bold text-xs rounded-xl shadow-lg transition-all cursor-pointer"
                >
                  完成
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Elf Detail Modal */}
      <AnimatePresence>
        {selectedElfDetail && (
          <div
            className="fixed inset-0 z-[10000] flex items-center justify-center bg-black/70 backdrop-blur-md p-4"
            onClick={() => setSelectedElfDetail(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 20 }}
              onClick={(e) => e.stopPropagation()}
              role="dialog" aria-modal="true" aria-label="戰鬥精靈介紹"
              className="bt-panel w-full max-w-4xl p-4 sm:p-6 max-h-[90vh] overflow-y-auto custom-scrollbar"
            >
              {(() => {
                const selectedTeam = selectedElfDetail.side === "p1" ? p1Team : p2Team;
                const member = selectedTeam[selectedElfDetail.idx] || selectedElfDetail.elf;
                const isActive = selectedElfDetail.idx === (selectedElfDetail.side === "p1" ? p1ActiveIndex : battle.p2ActiveIndex);
                const elf = isActive ? (selectedElfDetail.side === 'p1' ? p1 : p2) : member;
                if (hid(elf,selectedElfDetail.side)) return <button type="button" onClick={()=>setSelectedElfDetail(null)}>{UNKNOWN_ELF} · 關閉</button>;
                const marks = (isActive ? (selectedElfDetail.side === "p1" ? battle.p1Marks : battle.p2Marks) : (elf.marks || []))
                  .filter(mark => markAppliesToElf(mark, elf));
                return <Suspense fallback={detailLoading}><ElfReadOnlyProfile battleSide={selectedElfDetail.side} key={`${selectedElfDetail.side}-${selectedElfDetail.idx}`}
                  elf={elf} getSkillMaxPp={getMaxPp} subtitle={`${selectedElfDetail.side.toUpperCase()} · 精靈 #${selectedElfDetail.idx + 1} · ${battleLevelLabel(elf.level)}`}
                  effectiveBody={getEffectiveBody(elfForViewer(elf, selectedElfDetail.side), marks as any)} onClose={() => setSelectedElfDetail(null)}
                  battlePanel={isActive ? <section className="bt-sub p-4 space-y-3" data-battle-detail>
                    {elf.battleId && renderChips(selectedElfDetail.side, elf)}
                    <div style={{ zoom: 1.2 } as React.CSSProperties}>{renderElfDetails(selectedElfDetail.side, elf)}</div>
                  </section> : undefined}>
                  <section className="bt-sub p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-cyan-300">能力等級狀態</h3>
                    <Suspense fallback={detailLoading}><StatStagePanel elf={elf} isExpanded={true} disguiseAsNightmare={disguiseBattleStates} /></Suspense>
                  </section>
                  <section className="bt-sub p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-rose-300">異常狀態與效果</h3>
                    <Suspense fallback={detailLoading}><StatusBadgePanel elf={elf} registryState={isActive ? (selectedElfDetail.side === 'p1' ? battle.p1RegistryState : battle.p2RegistryState) : (selectedElfDetail.side === 'p1' ? battle.p1ElfState : battle.p2ElfState)?.[elf.battleId || elf.id]?.registry} emptyHint="無任何異常狀態或效果" disguiseAbnormalStatuses={disguiseBattleStates} /></Suspense>
                  </section>
                  {marks.length > 0 && <section className="bt-sub p-4 space-y-3">
                    <h3 className="text-sm font-semibold text-amber-300">目前印記</h3>
                    {marks.map((mark, i) => <details key={`${mark.id}-${i}`}>
                      <summary className="text-sm cursor-pointer">{mark.name} · {mark.count}</summary>
                      <RichDescription text={mark.description} className="text-sm text-slate-300 mt-2" />
                    </details>)}
                  </section>}
                </ElfReadOnlyProfile></Suspense>;
              })()}
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <style dangerouslySetInnerHTML={{ __html: `
        .custom-scrollbar::-webkit-scrollbar {
          width: 4px;
        }
        .custom-scrollbar::-webkit-scrollbar-track {
          background: rgba(6, 182, 212, 0.05);
        }
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: rgba(6, 182, 212, 0.2);
          border-radius: 10px;
        }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: rgba(6, 182, 212, 0.4);
        }
      `}} />
    </div>
  );
}
