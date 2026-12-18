import {battleClipCache} from '../battle/petClipPool';
import { canRetreat, describeMatch, recordMatchResult, retreatCountsAsLoss } from '../battle/matchSession';
import { purgeMemory } from '../utils/memoryGovernor';
import {createBattleEndDelivery} from '../battle/battleEndDelivery';
import {usePageBack} from '../shell/pageBack';
import { modelDecisionSummary } from '../battle/ai/modelSummary';
import React, { useReducer, useEffect, useRef, useMemo } from "react";
import { Skill, BattleItem } from "../types";
import { BattleState, BattleAction, EffectItem } from "./BattleManager";
import { BATTLE_ANIMATION_EVENT, readAnimationSettings, effectiveAnimationSettings, type BattleAnimationSettings } from '../battle/animationSettings';
import { BattleScreenUI } from "./BattleScreen.ui.tsx";
import { createBattleEngine, type BattleEngine, type LockstepSelection } from "../engine/battleEngine";
import { Elf, BattleMode } from "../types";
import { createAssistedAIClient } from '../battle/ai/assistedClient';
import { useTurnTimer } from './battle/useTurnTimer';
import { useLocalRelay } from './battle/useLocalRelay';
import { useBattlePause } from './battle/useBattlePause';
import { decisionStillCurrent } from '../battle/ai/decisionContext';
import {createBattleRecorder} from '../battle/records/recorder';
import { readAISettings, publishDecision, clearDecisions } from '../battle/ai/settings';
import './battle/battleFx.css';
import { BattleIntro } from './battle/BattleIntro';
import { BattleViewModeContext, toViewMode } from '../battle/viewerMode';
import { planIntro, prefersReducedMotion, createActionGate, formatLabel } from '../battle/introPlan';

export { normalizeDamageType } from "../battle/damageSemantics";
export { checkElfDead } from "../engine/battleEngine";
// TurnDamageStats is imported from BattleManager

export interface BattleContextProps extends BattleState {
  dispatch: React.Dispatch<BattleAction>;
  addLog: (text: string, logType?: string) => void;
  trackCodeExec: (side: "p1" | "p2", code: string, metadata: any) => void;
  pushEffect: (effect: EffectItem) => void;
  /** 雙人同屏：目前由哪一側操作（PVE 恆 p1） */
  activeControlSide?: "p1" | "p2";
  onSkillSelect: (skill: Skill) => void;
  onSwitchElf: (index: number) => void;
  onUseItem: (item: any) => void;
}

export const BattleContext = React.createContext<BattleContextProps | null>(null);

export function useBattle() {
  const context = React.useContext(BattleContext);
  if (!context) throw new Error("useBattle must be used within a BattleContext.Provider");
  return context;
}

interface BattleScreenProps {
  localRelay?: boolean;
  key?: any;
  initialP1Team: Elf[];
  initialP2Team: Elf[];
  p1StarterId: string;
  p2StarterId: string;
  p1Suit?: string;
  p1Eyewear?: string;
  p2Suit?: string;
  p2Eyewear?: string;
  p1Title?: string;
  p2Title?: string;
  battleMode: BattleMode;
  onBackToMenu: () => void;
  onRestartBattle: () => void;
  /** 系列賽下一局：回到選禁，沿用 sessionStorage 中進行中的場次與比分。 */
  onNextGame?: () => void;
  onBattleEnd?: (winner: "p1" | "p2" | "exit" | "draw", team?: Elf[]) => void;
  preparedTeams?: boolean;
  specialMode?: "destiny" | "interstellar";
  fieldId?:string;
  battleFormat?: "normal_6v6" | "solo_1v1" | "peak_6v6" | "peak_3v3";
  /** 重來（非首次進入）：入戰動畫播縮短版 */
  introReplay?: boolean;
  interstellarOptions?: {variant?:import('../modes/interstellar/presentation').InterstellarVariant;onPotionUse?:()=>boolean;onBattleEnd?:Function;relics?:string[];enemyRelics?:string[];battleSeed?:number};
  /** 戰鬥火焰（data/battleFlames.ts）。 */
  battleFlames?: { p1?: string; p2?: string };
  /** 固定戰鬥亂數種子（可重現的對局；缺省為隨機） */
  randomSeed?: number;
  onDriverInit?: (driver: {
    getState: () => any;
    getSyncState?: () => any;
    onSkillSelect: (side: "p1" | "p2", skill: Skill) => void;
    onSwitchElf: (side: "p1" | "p2", index: number) => void;
    onUseItem: (side: "p1" | "p2", item: BattleItem) => void;
  }) => void;
  onStateChange?: (state: any) => void;
  /** 雙人連線：本機只操作 localSide；對手的選擇經 onDriverInit 的 applyRemoteSelection 送入。 */
  lockstep?: { localSide: 'p1' | 'p2'; onLocalSelection: (selection: LockstepSelection, meta: { paired: boolean }) => void };
}


/**
 * 戰鬥畫面：只負責輸入、狀態訂閱與播放。回合結算全部在 src/engine/battleEngine.ts。
 * 精靈專屬邏輯一律寫在註冊表（見 AGENTS.md），這裡與引擎都不得出現精靈名稱判斷。
 */
export default function BattleScreen(props: BattleScreenProps) {
  // 防卡頓：URL ?fast=1 自動開啟省動畫模式（引擎讀 window.__BATTLE_FAST__）。
  if (typeof window !== 'undefined' && !(window as any)._battleFastInit) {
    (window as any)._battleFastInit = true;
    try {
      if (new URLSearchParams(window.location.search).get('fast') === '1') (window as any).__BATTLE_FAST__ = true;
    } catch { /* 非瀏覽器環境略過 */ }
  }

  const animationSettingsRef = useRef<BattleAnimationSettings>(readAnimationSettings());
  useEffect(() => {
    const refresh = () => { animationSettingsRef.current = readAnimationSettings(); };
    window.addEventListener(BATTLE_ANIMATION_EVENT, refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener(BATTLE_ANIMATION_EVENT, refresh); window.removeEventListener('storage', refresh); };
  }, []);

  const [potionsUsed, setPotionsUsed] = React.useState(0);
  const potionsUsedRef = useRef(0);
  const [presentationVersion, updatePresentation] = useReducer((n: number) => n + 1, 0);
  const commitRef = useRef<(s: BattleState) => void>(() => {});
  const presentRef = useRef<() => void>(() => {});
  const propsRef = useRef(props);
  propsRef.current = props;
  const endDeliveryRef=useRef<ReturnType<typeof createBattleEndDelivery<Elf>>|null>(null);
  if(!endDeliveryRef.current)endDeliveryRef.current=createBattleEndDelivery<Elf>(()=>propsRef.current.onBattleEnd);

  // 入戰動畫：純展示；動畫期間行動閘門關閉（AI／托管等到結束才出手），引擎照常建立。
  const [intro] = React.useState(() => planIntro({ enabled: effectiveAnimationSettings(readAnimationSettings()).intro !== false, specialMode: props.specialMode, replay: props.introReplay, reducedMotion: prefersReducedMotion() }));
  const [introOn, setIntroOn] = React.useState(intro.play);
  const gateRef = useRef<ReturnType<typeof createActionGate>>(null as any);
  if (!gateRef.current) { gateRef.current = createActionGate(); if (intro.play) gateRef.current.hold(); }
  useEffect(() => () => gateRef.current.open(), []);

  const battlePause = useBattlePause();
  const engineRef = useRef<BattleEngine | null>(null);
  const recorderRef=useRef<ReturnType<typeof createBattleRecorder>|null>(null);
  if(!recorderRef.current)recorderRef.current=createBattleRecorder({battleMode:props.battleMode,battleFormat:props.battleFormat,specialMode:props.specialMode,loadouts:{
      p1:{suit:props.p1Suit,eyewear:props.p1Eyewear,title:props.p1Title,flame:props.battleFlames?.p1},
      p2:{suit:props.p2Suit,eyewear:props.p2Eyewear,title:props.p2Title,flame:props.battleFlames?.p2}},aiSettings:readAISettings()});
  const aiRef = useRef<ReturnType<typeof createAssistedAIClient> | null>(null);
  if (!aiRef.current) aiRef.current = createAssistedAIClient(undefined,undefined,request => decisionStillCurrent(request,engineRef.current?.getState()));
  const [aiThinking, setAiThinking] = React.useState<{ side: 'p1' | 'p2'; model: boolean; started: number } | null>(null);
  const aiThinkingSerial = useRef(0);
  /** 連線預選鎖定／套用時重繪（預選不改引擎戰況，需另外觸發）。 */
  const [lockstepVersion, bumpLockstep] = useReducer((n: number) => n + 1, 0);
  if (!engineRef.current) {
    engineRef.current = createBattleEngine({
      ...props,
      ...(props.lockstep ? { lockstep: { ...props.lockstep, onPendingChange: bumpLockstep } } : {}),
      // 結算已完成，等畫面播完最後的演出再通知外層
      onBattleEnd: (w, team) => { void engineRef.current?.presentation.wait().then(() => { if (engineRef.current?.isAlive()) endDeliveryRef.current?.notify(w,team); }); },
      onBattleAction: action => recorderRef.current?.action(action),
      onStateCommit: s => {recorderRef.current?.observe(s,engineRef.current?.ledger);commitRef.current(s);},
      onPresentationChange: () => presentRef.current(),
      animationSettings: () => animationSettingsRef.current,
      actionGate: () => gateRef.current.wait() ?? battlePause.wait(),
      isInputPaused: battlePause.isPaused,
      prepareAi: request => aiRef.current?.prepare(request),
      selectAi: request => {
        // 思考超過半秒才顯示提示（開啟模型時可能要等幾秒），避免看起來像卡住。
        const token = ++aiThinkingSerial.current, started = performance.now();
        const show = setTimeout(() => { if (aiThinkingSerial.current === token) setAiThinking({ side: request.side, model: !!request.settings.modelEnabled, started }); }, 500);
        return aiRef.current!.decide(request).then(report=>{recorderRef.current?.decision(report);return report;})
          .finally(() => { clearTimeout(show); if (aiThinkingSerial.current === token) setAiThinking(null); });
      },
      aiSettings: readAISettings,
      onAIDecision: report => {
        if (readAISettings().explain) publishDecision(report);
        // 開啟模型時，每一步都在戰報寫明模型是否被採用（否決、逾時、錯誤都看得到）。
        const note = modelDecisionSummary(report);
        if (note) engineRef.current?.pushEffect({ type: 'log', side: report.side, data: { text: `${report.side.toUpperCase()} ${note}`, type: 'info' } });
      },
      potionRemaining: () => propsRef.current.interstellarOptions?.onPotionUse
        ? Math.max(0, (Number((propsRef.current.interstellarOptions as any).maxPotionUsage) || 0) - potionsUsedRef.current) : undefined,
      onPotionUsed: () => { potionsUsedRef.current++; setPotionsUsed(potionsUsedRef.current); },
    });
  }
  const engine = engineRef.current;
  const presentation = engine.presentation;

  // 引擎狀態（已算完）只給 onStateChange／驅動用；畫面一律顯示播放時間軸上的狀態（presentation.view），
  // 日誌、異常、能力、回合階段都跟著動畫進度出現，不會先於動畫劇透。
  const [engineState, rawDispatch] = useReducer((_: BattleState, a: { state: BattleState }) => a.state, engine.getState());
  commitRef.current = s => rawDispatch({ state: s });
  presentRef.current = () => updatePresentation();
  if (!presentation.view) void presentation.stage(engine.getState());
  const state: BattleState = presentation.view ?? engineState;
  const relay = useLocalRelay(engine,state,!!props.localRelay && !props.lockstep && props.battleMode==='PVE',props.initialP1Team,introOn);
  const turnTimer = useTurnTimer(engine,engineState,props.battleMode,introOn || relay.active,battlePause.isPaused,props.lockstep?.localSide);
  useEffect(() => { aiRef.current?.sync(); }, [engineState]);

  useEffect(() => {
    const leaveClipCache = battleClipCache.enter();
    engine.mount();
    recorderRef.current?.observe(engine.getState(),engine.ledger);
    if (propsRef.current.battleMode === 'PVE') aiRef.current?.start();
    engine.start();
    return () => {
      engine.unmount();
      queueMicrotask(leaveClipCache);
      queueMicrotask(() => { if (!engine.isAlive()) {recorderRef.current?.finish(engine.getState(),engine.ledger); aiRef.current?.dispose(); clearDecisions();
        // 離開戰鬥：等動畫元件都放手後，立刻釋放閒置的動畫圖集等大型快取（不等 15 秒保溫）。
        setTimeout(() => purgeMemory('scene', '離開戰鬥'), 1500); } });
    };
  }, []);

  useEffect(() => { propsRef.current.onStateChange?.(engineState); }, [engineState]);
  // 系列賽／天梯結算：一般對戰（非命運之輪、星際、連線）結束時記一次；撤退在 leaveBattle 記。
  const matchRecordedRef = React.useRef(false), [matchNote, setMatchNote] = React.useState<string>();
  // 2026-12-05：保留完整結算結果，讓結算畫面能顯示「下一局」與離開確認。
  const [matchResult, setMatchResult] = React.useState<ReturnType<typeof recordMatchResult>>(undefined);
  const countsForMatch = !props.specialMode && !props.lockstep && !props.interstellarOptions;
  useEffect(() => {
    if (!countsForMatch || !engineState.winner || matchRecordedRef.current) return;
    matchRecordedRef.current = true;
    const r = recordMatchResult(engineState.winner as 'p1' | 'p2' | 'draw', engineState.turnNumber - 1);
    if (r) { setMatchNote(describeMatch(r)); setMatchResult(r); }
  }, [engineState.winner]);

  useEffect(() => {
    if (relay.active) return;
    propsRef.current.onDriverInit?.({
      getState: () => engine.getState(),
      getSyncState: () => engine.getState(),
      onSkillSelect: (side, skill) => engine.onSkillSelect(side, skill),
      onSwitchElf: (side, index) => engine.onSwitchElf(side, index),
      onUseItem: (side, item) => engine.onUseItem(side, item),
      /** 畫面仍在播放（引擎已算完、動畫還沒播完）。 */
      isPresenting: () => engine.presentation.busy,
      applyRemoteSelection: (selection: LockstepSelection) => engine.applyRemoteSelection(selection),
      lockstepChoice: () => engine.lockstepChoice(),
      lockstepPending: () => engine.lockstepPending(),
    } as any);
  }, []);

  const potionLimit = props.interstellarOptions?.onPotionUse ? { max: Number((props.interstellarOptions as any).maxPotionUsage) || 0, left: Math.max(0, (Number((props.interstellarOptions as any).maxPotionUsage) || 0) - potionsUsed) } : undefined;
  const { dispatch, pushEffect } = engine;
  const { onSkillSelect, onSwitchElf, onUseItem } = relay.controls;

  // Provider value 只在 state 改變時重建
  // 連線 P2 的預選時間：畫面當作已輪到 P2（動畫播完、畫面追上引擎後才開放）。
  const preselectPhase = props.lockstep && state.phase === engineState.phase ? engine.lockstepPreselectPhase() : undefined;
  const contextValue = useMemo<BattleContextProps>(() => ({
    ...state,
    ...(preselectPhase ? { phase: preselectPhase as BattleState['phase'] } : {}),
    turnNumber: presentation.turnNumber,
    battleFormat: props.battleFormat,
    p1: { ...state.p1, currentHp: presentation.hp.get(`p1:${state.p1.battleId || state.p1.id}`) ?? state.p1.currentHp },
    p2: { ...state.p2, currentHp: presentation.hp.get(`p2:${state.p2.battleId || state.p2.id}`) ?? state.p2.currentHp },
    floatingDamagePopups: presentation.popups,
    lastActionInfo: null,
    // DSH 20261020：受擊晃動由播放層 shakeSide 驅動（收尾幀與體變化同幀）。
    consoleShake: { p1: presentation.shakeSide === 'p1', p2: presentation.shakeSide === 'p2' },
    dispatch, pushEffect,
    addLog: (text, type) => pushEffect({ type: 'log', side: 'p1', data: { text, type } }),
    trackCodeExec: () => {},
    // 雙人同屏（DSH 20261019）：Context 暴露當前操作側——PVP 依 phase 推導，PVE 恆 p1。
    // 雙人連線：固定由本機這一側操作。
    activeControlSide: props.lockstep ? props.lockstep.localSide : props.battleMode === 'PVP' ? (state.phase === 'p2_select' ? 'p2' : 'p1') : 'p1',
    // 操作接口保留單側簽名（既有 UI 元件依賴），但依 activeControlSide 分流：
    onSkillSelect: (skill) => {
      const side = props.lockstep ? props.lockstep.localSide : props.battleMode === 'PVP' && state.phase === 'p2_select' ? 'p2' : 'p1';
      onSkillSelect(side, skill);
    },
    onSwitchElf: (index) => {
      const side = props.lockstep ? props.lockstep.localSide : props.battleMode === 'PVP' && state.phase === 'p2_select' ? 'p2' : 'p1';
      onSwitchElf(side, index);
    },
    onUseItem: (item) => {
      const side = props.lockstep ? props.lockstep.localSide : props.battleMode === 'PVP' && state.phase === 'p2_select' ? 'p2' : 'p1';
      onUseItem(side, item);
    }
  }), [state, presentationVersion, props.battleMode, preselectPhase, lockstepVersion, relay.controls]);

  const leaveBattle=()=>{const st=engine.getState();if(countsForMatch&&!st.winner&&!matchRecordedRef.current){matchRecordedRef.current=true;recordMatchResult('exit',st.turnNumber-1);}if(!endDeliveryRef.current?.delivered())endDeliveryRef.current?.notify(st.winner||'exit',structuredClone(st.p1Team));props.onBackToMenu();};
  usePageBack(leaveBattle,props.specialMode==='interstellar');
  return (
    <BattleContext.Provider value={contextValue}>
      {aiThinking && <AiThinkingPill {...aiThinking} />}
      <BattleViewModeContext.Provider value={toViewMode(props.battleMode)}>
      <BattleScreenUI 
        onSkillSelect={onSkillSelect}
        onSwitchElf={onSwitchElf}
        onUseItem={onUseItem}
        onPass={relay.controls.onPass}
        potionLimit={potionLimit}
        specialMode={props.specialMode}
        interstellarVariant={props.interstellarOptions?.variant}
          fieldId={props.fieldId}
        loadouts={{
          p1: { suit: props.p1Suit, eyewear: props.p1Eyewear, title: props.p1Title, flame: props.battleFlames?.p1 },
          p2: { suit: props.p2Suit, eyewear: props.p2Eyewear, title: props.p2Title, flame: props.battleFlames?.p2 },
        }}
        onReset={props.onRestartBattle}
        onBackToMenu={leaveBattle}
        paused={battlePause.paused}
        onPauseToggle={engineState.winner || introOn || props.lockstep ? undefined : battlePause.toggle}
        onAutoBattleToggle={() => { if (props.lockstep || relay.active) return; if(battlePause.isPaused())return; if(engine.getState().isAutoBattle)aiRef.current?.cancel();dispatch({ type: 'SET_AUTO_BATTLE', isAuto: !engine.getState().isAutoBattle }); }}
        activeSkillAnim={presentation.skillAnim}
        floatingDamagePopups={presentation.popups}
        consoleShake={{ p1: false, p2: false }}
        illusionMorph={presentation.morphSide}
        damageDealt={state.damageDealt}
        ledger={engine.ledger}
        battleMode={props.battleMode}
        formatLabel={formatLabel(props.battleFormat)}
        matchNote={matchNote}
        onNextGame={matchResult && !matchResult.seriesOver ? props.onNextGame : undefined}
        seriesOver={matchResult?.seriesOver ?? true}
        confirmHome={matchResult && !matchResult.seriesOver ? '系列賽尚未結束，離開後目前比分仍會保留；下次以相同賽制開戰可續戰。' : undefined}
        retreat={countsForMatch ? { allowed: canRetreat(props.battleFormat, engineState.turnNumber - 1), loss: retreatCountsAsLoss(props.battleFormat) } : undefined}
        turnClock={relay.active ? <span className="rounded-full bg-cyan-950 px-3 py-1 text-xs text-cyan-100">共鬥 · {relay.seat || '換人中'}</span> : (turnTimer.enabled || turnTimer.autoP2 || (battlePause.paused && !engineState.winner)) && (
          <div className="flex items-center gap-2 whitespace-nowrap rounded-full border border-cyan-400/25 bg-slate-950/90 px-2 py-0.5 text-xs font-semibold tabular-nums text-cyan-200" data-testid="turn-timer">
            {(turnTimer.enabled || battlePause.paused) && <span role={battlePause.paused ? 'status' : 'timer'}>
              {battlePause.paused
                ? (turnTimer.remaining !== null ? `已暫停 · 剩餘 ${turnTimer.remaining} 秒` : engineState.phase === 'resolving' ? '本回合結算後暫停' : '對戰已暫停')
                : (turnTimer.remaining !== null ? `${turnTimer.side?.toUpperCase()} 剩餘 ${turnTimer.remaining} 秒` : turnTimer.waitingForPresentation || engineState.phase === 'resolving' ? '演出／結算中' : '等待操作階段')}
            </span>}
            {turnTimer.autoP2 && <button type="button" onClick={() => {aiRef.current?.cancel();turnTimer.stopP2();}}>P2 託管中 · 點此關閉</button>}
          </div>
        )}
      />
      {relay.overlay}
      {introOn && <BattleIntro p1={state.p1} p2={state.p2} format={formatLabel(props.battleFormat)} plan={intro}
        onDone={() => { gateRef.current.open(); setIntroOn(false); }} />}
      </BattleViewModeContext.Provider>
    </BattleContext.Provider>
  );
}

/** AI 思考提示：顯示誰在想、是否在等模型、已等幾秒。 */
function AiThinkingPill({ side, model, started }: { side: 'p1' | 'p2'; model: boolean; started: number }) {
  const [, tick] = useReducer((n: number) => n + 1, 0);
  useEffect(() => { const t = setInterval(tick, 500); return () => clearInterval(t); }, []);
  const secs = Math.max(0, (performance.now() - started) / 1000);
  return <p role="status" aria-live="polite" title={model ? '等待 Gemini 模型回覆；上限可在 AI 設定調整' : '本地引擎推演中'}
    style={{ position: 'fixed', left: '50%', top: 10, transform: 'translateX(-50%)', zIndex: 70, margin: 0, padding: '3px 12px', borderRadius: 999,
      background: '#0f172acc', border: '1px solid #22d3ee55', color: '#a5f3fc', fontSize: 12, pointerEvents: 'none' }}>
    {side.toUpperCase()} {model ? '模型思考中' : 'AI 思考中'} · {secs.toFixed(1)}s
  </p>;
}
