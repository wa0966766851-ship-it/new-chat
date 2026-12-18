import React, { useState, useEffect, useMemo } from "react";
import { loadRun } from "../../../modes/interstellar/legacy/runState";
import {usePageBack} from '../../../shell/pageBack';
import { loadLegacyMeta, saveLegacyMeta, awardLegacyExperience, consumeLegacyBattleReturn } from "../../../modes/interstellar/legacy/meta";
import { Elf } from "../../../types";
import InterstellarRun from "./LegacyInterstellarRun";
import VoyageLaunchView from "./VoyageLaunchView";
import { SUIT_CATALOG } from "../../../data/suitsAndEyewears";
import { TITLE_CATALOG } from "../../../data/titles";
import { DIFFICULTY_MODIFIERS } from "../../../data/interstellarData";
import { clampLevel, sanitizeBans, voyageBanCap, elfBaseId } from "../../../modes/interstellar/legacy/voyageLevels";

interface InterstellarHubProps {
  allElves: Elf[];
  onBack: () => void;
  onStartBattle: (p1: Elf[], p2: Elf[], mode: any, options?: any) => void;
}

type MenuState = "mode_select" | "gear" | "setup" | "team" | "in_run";
const PREFS_KEY = "LEGACY_VOYAGE_PREFS";
function readPrefs(): { level: number; bans: string[]; modifiers: string[]; equipType: "suit" | "title"; equipId: string; startTeam: string[] } {
  try { const r = JSON.parse(localStorage.getItem(PREFS_KEY) || "null") || {}; const level = clampLevel(r.level);
    return { level, bans: sanitizeBans(r.bans, level), modifiers: Array.isArray(r.modifiers) ? r.modifiers.filter((x: unknown) => DIFFICULTY_MODIFIERS.some(m => m.id === x)) : [], equipType: r.equipType === "title" ? "title" : "suit", equipId: typeof r.equipId === "string" ? r.equipId : "morning_star", startTeam: Array.isArray(r.startTeam) ? r.startTeam.filter((x: unknown) => typeof x === "string").slice(0, 3) : [] };
  } catch { return { level: 0, bans: [], modifiers: [], equipType: "suit", equipId: "morning_star", startTeam: [] }; }
}

/** 局內畫面崩潰時不讓整個遠航卡死（對照星蝕迴廊 RunRecoveryBoundary）。 */
type RecoveryProps = { onToMenu: () => void; onAbandon: () => void; children: React.ReactNode };
class VoyageRecoveryBoundary extends React.Component<RecoveryProps, { error: Error | null }> {
  declare props: RecoveryProps;
  declare setState: React.Component<RecoveryProps, { error: Error | null }>["setState"];
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error) { console.error("[遠航航道] 局內畫面錯誤", error); }
  render() {
    if (!this.state.error) return this.props.children;
    return <div className="voyage-ui voyage-launch grid place-items-center p-6" data-battle-theme="default" role="alert" data-voyage-recovery>
      <section className="bt-panel voyage-dialog text-center">
        <h2 className="text-2xl font-black">航程存檔需要修復</h2>
        <p className="bt-muted text-sm mt-3" title={String(this.state.error?.message || "")}>這一局的畫面讀取失敗（通常是版本更新後的舊資料）。進度仍保留在存檔中。</p>
        <div className="voyage-dialog-actions justify-center mt-5">
          <button className="bt-btn" onClick={() => { this.setState({ error: null }); this.props.onToMenu(); }}>返回航道首頁</button>
          <button className="bt-btn text-rose-300" onClick={() => { this.setState({ error: null }); this.props.onAbandon(); }}>放棄本局</button>
        </div>
      </section>
    </div>;
  }
}

export default function InterstellarHub({ allElves, onBack, onStartBattle }: InterstellarHubProps) {
  // 對戰返回（仿 v2 ECLIPSE_RETURN）：有標記一律進 in_run，確保落在 Run 並顯示結算 modal。
  const [menuState, setMenuState] = useState<MenuState>(() => {
    const back = consumeLegacyBattleReturn(localStorage);
    const run = loadRun(localStorage);
    return run&&(back || run.lastBattleResult || run.pendingBattle) ? "in_run" : "mode_select";
  });
  const [hasActiveRun, setHasActiveRun] = useState(false);
  usePageBack(()=>{if(menuState==='mode_select')onBack();else setMenuState(menuState==='team'?'setup':menuState==='setup'?'gear':'mode_select');},menuState!=='in_run');
  const corruptSave = !!localStorage.getItem("INTERSTELLAR_ACTIVE_RUN") && !loadRun(localStorage);

  useEffect(() => {
    const active = localStorage.getItem("INTERSTELLAR_ACTIVE_RUN");
    setHasActiveRun(!!active);
  }, [menuState]);

  // Meta-progression states：v1 專用 key，首次進入才從 v2 META 唯讀複製，不互相覆蓋。
  const [metaData, setMetaData] = useState(() => loadLegacyMeta(localStorage));

  const baseDiamonds = 3;
  const bonusDiamonds = metaData.lastLayerReached >= 3 ? 2 : 0;
  const startingDiamonds = baseDiamonds + bonusDiamonds;

  // Save meta data whenever it changes：只寫 v1 的 key，v2 完全不動。
  useEffect(() => {
    saveLegacyMeta(localStorage, metaData);
  }, [metaData]);

  // Equipment Selection for basic setup
  const [prefs0] = useState(readPrefs);
  const [selectedEquipType, setSelectedEquipType] = useState<"suit" | "title">(prefs0.equipType);
  const [selectedEquipId, setSelectedEquipId] = useState<string>(prefs0.equipId);
  const [selectedModifiers, setSelectedModifiers] = useState<string[]>(prefs0.modifiers);
  const [voyageLevel, setVoyageLevel] = useState(prefs0.level);
  const [bans, setBans] = useState<string[]>(prefs0.bans);
  const [startTeam, setStartTeam] = useState<string[]>(prefs0.startTeam);
  useEffect(() => { try { localStorage.setItem(PREFS_KEY, JSON.stringify({ level: voyageLevel, bans, modifiers: selectedModifiers, equipType: selectedEquipType, equipId: selectedEquipId, startTeam })); } catch { /* 無痕模式 */ } }, [voyageLevel, bans, selectedModifiers, selectedEquipType, selectedEquipId, startTeam]);
  const setLevel = (n: number) => { const lv = clampLevel(n); setVoyageLevel(lv); setBans(b => b.slice(0, voyageBanCap(lv))); };

  const handleAbandonRun = () => {
    localStorage.removeItem('INTERSTELLAR_ACTIVE_RUN');
    localStorage.removeItem('LEGACY_BATTLE_RETURN');
    localStorage.removeItem('interstellar_run_data');
    setHasActiveRun(false);
    setMenuState("gear");
  };

  const availableSuits = useMemo(() => Object.values(SUIT_CATALOG).map(s => ({
    id: s.id,
    name: s.name,
    desc: s.description,
    locked: false // All unlocked as requested
  })), []);

  const availableTitles = useMemo(() => Object.values(TITLE_CATALOG).map(t => ({
    id: t.id,
    name: t.name,
    desc: t.description,
    locked: false // All unlocked as requested
  })), []);

  const scoreMultiplier = useMemo(() => {
    return selectedModifiers.reduce((acc, id) => {
      const mod = DIFFICULTY_MODIFIERS.find(m => m.id === id);
      return acc + (mod?.scoreMult || 0);
    }, 1).toFixed(2);
  }, [selectedModifiers]);

  const toggleModifier = (id: string) => {
    setSelectedModifiers(prev => 
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  const banPool = useMemo(() => { const seen = new Set<string>(); return allElves.filter(e => e && !e.isExtra && !seen.has(elfBaseId(e)) && seen.add(elfBaseId(e))); }, [allElves]);

  const handleStartBasicRun = () => {
    if (corruptSave) return;
    // 從設定頁啟航一律是新局（有存檔時首頁只會「返回航道」，不會走到這裡）
    localStorage.removeItem("INTERSTELLAR_ACTIVE_RUN");
    setMenuState("in_run");
  };

  const handleRunEnd = (finalLayer: number, earnedExp: number) => {
    if (!loadRun(localStorage)) return; // 同一局結束回呼只能領一次經驗
    localStorage.removeItem("INTERSTELLAR_ACTIVE_RUN");
    setMetaData(prev=>awardLegacyExperience(prev,earnedExp,finalLayer));
    setMenuState("mode_select");
  };

  if (menuState === "in_run") {
    return (
      <VoyageRecoveryBoundary onToMenu={() => setMenuState("mode_select")} onAbandon={handleAbandonRun}>
        <InterstellarRun
          allElves={allElves}
          startingDiamonds={startingDiamonds}
          initialEquipType={selectedEquipType}
          initialEquipId={selectedEquipId}
          selectedModifiers={selectedModifiers}
          voyageLevel={voyageLevel}
          bans={bans}
          startTeam={startTeam}
          onEndRun={(layer, exp) => handleRunEnd(layer, exp)}
          onStartBattle={onStartBattle}
          onLeave={() => setMenuState("mode_select")}
        />
      </VoyageRecoveryBoundary>
    );
  }

  return <VoyageLaunchView view={menuState==='gear'||menuState==='setup'||menuState==='team'?menuState:'command'} onView={v=>setMenuState(v==='command'?'mode_select':v)}
    startTeam={startTeam} onStartTeam={setStartTeam}
    level={voyageLevel} onLevel={setLevel} bans={bans} onBans={ids=>{const next=sanitizeBans(ids,voyageLevel);setBans(next);setStartTeam(t=>t.filter(id=>!next.includes(id)));}} pool={banPool} meta={metaData} run={hasActiveRun?loadRun(localStorage):null} corrupt={corruptSave} diamonds={startingDiamonds}
    equipType={selectedEquipType} equipId={selectedEquipId} suits={availableSuits} titles={availableTitles} modifiers={selectedModifiers} multiplier={scoreMultiplier}
    onEquip={(type,id)=>{setSelectedEquipType(type);setSelectedEquipId(id);}} onModifier={toggleModifier}
    onBack={()=>menuState==='mode_select'?onBack():setMenuState(menuState==='team'?'setup':menuState==='setup'?'gear':'mode_select')}
    onPrepare={()=>setMenuState(hasActiveRun&&!corruptSave?'in_run':'gear')} onStart={handleStartBasicRun} onAbandon={handleAbandonRun}/>;
}
