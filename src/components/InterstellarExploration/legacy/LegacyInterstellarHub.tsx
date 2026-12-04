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

interface InterstellarHubProps {
  allElves: Elf[];
  onBack: () => void;
  onStartBattle: (p1: Elf[], p2: Elf[], mode: any, options?: any) => void;
}

type MenuState = "mode_select" | "basic_setup" | "in_run";

export default function InterstellarHub({ allElves, onBack, onStartBattle }: InterstellarHubProps) {
  // 對戰返回（仿 v2 ECLIPSE_RETURN）：有標記一律進 in_run，確保落在 Run 並顯示結算 modal。
  const [menuState, setMenuState] = useState<MenuState>(() => {
    const back = consumeLegacyBattleReturn(localStorage);
    const run = loadRun(localStorage);
    return run&&(back || run.lastBattleResult || run.pendingBattle) ? "in_run" : "mode_select";
  });
  const [hasActiveRun, setHasActiveRun] = useState(false);
  usePageBack(()=>{if(menuState==='mode_select')onBack();else setMenuState('mode_select');},menuState!=='in_run');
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
  const [selectedEquipType, setSelectedEquipType] = useState<"suit" | "title">("suit");
  const [selectedEquipId, setSelectedEquipId] = useState<string>("morning_star");
  const [selectedModifiers, setSelectedModifiers] = useState<string[]>([]);

  const handleAbandonRun = () => {
    localStorage.removeItem('INTERSTELLAR_ACTIVE_RUN');
    localStorage.removeItem('LEGACY_BATTLE_RETURN');
    localStorage.removeItem('interstellar_run_data');
    setHasActiveRun(false);
    setMenuState("basic_setup");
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

  const handleStartBasicRun = () => {
    if (corruptSave) return;
    if (!hasActiveRun) {
      localStorage.removeItem("INTERSTELLAR_ACTIVE_RUN");
    }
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
        <InterstellarRun
          allElves={allElves}
          startingDiamonds={startingDiamonds}
          initialEquipType={selectedEquipType}
          initialEquipId={selectedEquipId}
          selectedModifiers={selectedModifiers}
          onEndRun={(layer, exp) => handleRunEnd(layer, exp)}
          onStartBattle={onStartBattle}
          onLeave={() => setMenuState("mode_select")}
        />
    );
  }

  return <VoyageLaunchView setup={menuState==='basic_setup'} meta={metaData} run={hasActiveRun?loadRun(localStorage):null} corrupt={corruptSave} diamonds={startingDiamonds}
    equipType={selectedEquipType} equipId={selectedEquipId} suits={availableSuits} titles={availableTitles} modifiers={selectedModifiers} multiplier={scoreMultiplier}
    onEquip={(type,id)=>{setSelectedEquipType(type);setSelectedEquipId(id);}} onModifier={toggleModifier}
    onBack={()=>menuState==='mode_select'?onBack():setMenuState('mode_select')}
    onPrepare={()=>setMenuState(hasActiveRun&&!corruptSave?'in_run':'basic_setup')} onStart={handleStartBasicRun} onAbandon={handleAbandonRun}/>;
}
