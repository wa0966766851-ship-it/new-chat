/**
 * 背包頁控制邏輯（2026-11-30 從 StartScreen 機械式抽出，內容未改）。
 * 狀態、存檔同步、開戰／選禁／連線等規則都在這裡；新舊兩版背包畫面共用同一份。
 * 畫面（JSX）留在 StartScreen，依 presentation 決定新版或舊版外觀。
 */
import { prepareSavedBattleRoster } from '../data/prepareSavedBattleRoster';
import { slimTeamRecord, slimTeamPresets } from '../data/savedTeamCompact';
import { asRosterMember } from '../battle/rosterIdentity';
import { bindInitialCounterparts } from '../battle/illusionPresentation';
import React, { useState, useEffect, useMemo } from "react";
import { useElfFilter } from './shared/ElfPicker';
import { withAnnualBonus } from '../utils/elfStats';
import { getElfDisplayRank } from '../utils/elfDisplayRank';
import { readAnnualBonus, writeAnnualBonus } from '../battle/annualBonusPreference';
import { swapSlots } from '../utils/slotSwap';
import { Elf, BattleMode, Inscription } from "../types";
import { calculateElfStats, getAttributeBadgeColor } from "../utils/statCalculator";
import { ElfAvatar, TypeIcon } from "./SeerImages";
import { skillDisplayTypeLabel } from '../utils/skillPresentation';
import { validateSkillStoneLoadout } from "../data/skillStones";
import { plainDescription } from "../utils/descFormat";
import { DEFAULT_ELVES } from "../data/defaultElves";
import { Plus, Crown, RotateCcw, Move } from "lucide-react";
import { readEquipment } from "../shell/equipment";
import { consumeOnlineRequest } from "../online/onlineEntry";
import { useGameData } from "../contexts/GameDataContext";
import { applySavedSkillCorrections } from '../data/savedSkillCorrections';
import { PoolBadge, PoolUsageBar, overPoolIds } from './PoolBadges';
import { canAddToPeakTeam, peakPickIssues, peakTeamIssues, readPeakRuleSet, writePeakRuleSet, type PeakRuleSet } from '../battle/peakRuleSet';
import { ensureMatchSession } from '../battle/matchSession';
import { EXPERT_POOL_MIN } from '../battle/expertDraft';

/** 新版背包頁的巔峰選禁（2026-11-30）：用目前背包；舊版殼仍用原本的選禁畫面。 */

export interface StartScreenProps {
  /** Aegis 殼：背包與編成頁用自己的版面（2026-10-22） */
  presentation?: "legacy" | "aegis";
  /** 返回首頁（Aegis 的背包與編成頁需要自己的返回鈕） */
  onBackToLobby?: () => void;
  /** 2026-10-22 補回：沒這個 prop 時巔峰/3V3 進背包會被重設成自由戰 */
  initialBattleFormat?: "normal_6v6" | "solo_1v1" | "peak_6v6" | "peak_3v3";
  initialBattleMode?: BattleMode;
  allElves?: Elf[];
  onStartBattle: (
    mode: BattleMode,
    team1: Elf[],
    team2: Elf[],
    starter1Id: string,
    starter2Id: string,
    p1Suit?: string,
    p1Eyewear?: string,
    p2Suit?: string,
    p2Eyewear?: string,
    p1Title?: string,
    p2Title?: string,
    format?: "normal_6v6" | "solo_1v1" | "peak_6v6" | "peak_3v3"
  ) => void;
  hostPlayer?: "p1" | "p2";
  onHostPlayerChange?: (host: "p1" | "p2") => void;
  onNavigateToCustom: () => void;
  onNavigateToDestinyWheel?: (mode?: BattleMode) => void;
  onNavigateToInterstellar?: () => void;
  onEditElf?: (elf: Elf) => void;
}

interface TeamInstance extends Elf {
  battleId: string;
}

/** 已保存陣容的預設精靈：技能 PP／PP上限以目前資料為準（避免舊存檔的 PP 值殘留） */
function syncSavedSkillPp(e: any) {
  Object.assign(e,applySavedSkillCorrections(e,DEFAULT_ELVES));
  const def: any = DEFAULT_ELVES.find((d: any) => d.name === e?.name);
  if (!def || !Array.isArray(e?.skills)) return;
  const all = [...(def.skills || []), ...(def.skillPool || [])];
  e.skills.forEach((s: any) => {
    const d = all.find((x: any) => x.name === s.name);
    if (!d) return;
    s.pp = d.pp;
    s.maxPp = d.maxPp !== undefined ? d.maxPp : d.pp;
    if (d.category === "屬性" && d.type) s.type = d.type; // 屬性技能圖示以目前資料為準（無屬性）
  });
}

export function useBackpackController(props: StartScreenProps) {
  const {
  presentation = "legacy",
  onBackToLobby,
  initialBattleFormat,
  initialBattleMode,
  hostPlayer = "p1",
  onHostPlayerChange,
  onStartBattle,
  onNavigateToCustom,
  onNavigateToDestinyWheel,
  onNavigateToInterstellar,
  onEditElf,
} = props;
  const { allElves, customElves, updateElf, deleteCustomElf, restoreDeletedElves, deletedCount, clearLocalCache, forceReloadData } = useGameData();
  
  // Map context functions to old prop names used in the file
  const onUpdateElf = updateElf;
  const onDeleteCustomElf = deleteCustomElf;
  const onRestoreDeletedElves = restoreDeletedElves;

  const [battleMode, setBattleMode] = useState<BattleMode>(initialBattleMode ?? "PVE");
  const [showOriginalManagement, setShowOriginalManagement] = useState(false);
  const libraryFilter = useElfFilter();
  const filteredLibrary = useMemo(()=>libraryFilter.filter(allElves),[libraryFilter.filter,allElves]);
  const [showIntroduction,setShowIntroduction] = useState(false);
  // 新版背包頁的雙人連線視窗；「雙人連線」捷徑或首頁按鈕進來時自動打開。
  const [onlineOpen, setOnlineOpen] = useState(false);
  const [aegisDraft, setAegisDraft] = useState<{ p1: TeamInstance[]; p2: TeamInstance[] } | null>(null);
  useEffect(() => { if (presentation === "aegis" && consumeOnlineRequest()) setOnlineOpen(true); }, [presentation]);
  const [isAnalyzing, setIsAnalyzing] = useState<string | null>(null);
  const [replacingSlotIndex, setReplacingSlotIndex] = useState<number | null>(null);
  const [deleteConfirmState, setDeleteConfirmState] = useState<Record<string, number>>({});

  const [p1Suit, setP1Suit] = useState<string>(() => localStorage.getItem("seer_p1_suit") || "");
  const [p1Eyewear, setP1Eyewear] = useState<string>(() => localStorage.getItem("seer_p1_eyewear") || "");
  const [p2Suit, setP2Suit] = useState<string>(() => localStorage.getItem("seer_p2_suit") || "");
  const [p2Eyewear, setP2Eyewear] = useState<string>(() => localStorage.getItem("seer_p2_eyewear") || "");
  const [p1Title, setP1Title] = useState<string>(() => localStorage.getItem("seer_p1_title") || "");
  const [p2Title, setP2Title] = useState<string>(() => localStorage.getItem("seer_p2_title") || "");

  const writeStorageSafe = (key: string, value: string): boolean => {
    try {
      localStorage.setItem(key, value);
      return true;
    } catch {
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith("seer_before_builtin_kit_repair_") || k.startsWith("seer_before_desktop_restore_"))) {
          try { localStorage.removeItem(k); } catch {}
        }
      }
      try { localStorage.setItem(key, value); return true; } catch { return false; }
    }
  };

  const handleSetP1Suit = (val: string) => {
    setP1Suit(val);
    writeStorageSafe("seer_p1_suit", val);
  };
  const handleSetP1Eyewear = (val: string) => {
    setP1Eyewear(val);
    writeStorageSafe("seer_p1_eyewear", val);
  };
  const handleSetP2Suit = (val: string) => {
    setP2Suit(val);
    writeStorageSafe("seer_p2_suit", val);
  };
  const handleSetP2Eyewear = (val: string) => {
    setP2Eyewear(val);
    writeStorageSafe("seer_p2_eyewear", val);
  };
  const handleSetP1Title = (val: string) => {
    setP1Title(val);
    writeStorageSafe("seer_p1_title", val);
  };
  const handleSetP2Title = (val: string) => {
    setP2Title(val);
    writeStorageSafe("seer_p2_title", val);
  };

  const handleClearCacheWithConfirm = () => {
    if (window.confirm("這會清除所有自訂精靈與修改記錄，確定要繼續嗎？")) {
      clearLocalCache();
      alert("本地緩存已清空，精靈資料已重置！");
    }
  };

  const handleForceReload = () => {
    forceReloadData();
    alert("資料重新載入與清理流程執行成功！");
  };

  const [analyzeText, setAnalyzeText] = useState<string>("");
  const [showAnalyzeModal, setShowAnalyzeModal] = useState<Elf | null>(null);
  const [showDetailModal, setShowDetailModal] = useState<Elf | null>(null);
  useEffect(()=>{if(!showDetailModal)setShowIntroduction(false);},[showDetailModal]);
  const detailStats = useMemo(() => showDetailModal ? calculateElfStats(
    showDetailModal.baseStats, showDetailModal.level || 100, showDetailModal.ivs,
    showDetailModal.evs, showDetailModal.natureModifiers,
    showDetailModal.inscriptions as Inscription[], showDetailModal.guildBonuses,
    showDetailModal.hasAnnualBonus
  ) : null, [showDetailModal]);

  const updateTraining = (changes: Pick<Elf, "evs" | "natureModifiers">) => {
    if (!showDetailModal) return;
    const nextElf = { ...showDetailModal, ...changes };
    const stats = calculateElfStats(nextElf.baseStats, nextElf.level || 100, nextElf.ivs,
      nextElf.evs, nextElf.natureModifiers, nextElf.inscriptions as Inscription[],
      nextElf.guildBonuses, nextElf.hasAnnualBonus);
    nextElf.calculatedStats = stats;
    nextElf.maxHp = stats.hp;
    nextElf.currentHp = stats.hp;
    setShowDetailModal(nextElf);
    onUpdateElf(nextElf);
  };
  // Esc 關閉：先關技能替換庫，再關詳情
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (replacingSlotIndex !== null) setReplacingSlotIndex(null);
      else if (showDetailModal) setShowDetailModal(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [replacingSlotIndex, showDetailModal]);
  const [isEffectModalOpen, setIsEffectModalOpen] = useState<boolean>(false);
  const [editingModalInscIndex, setEditingModalInscIndex] = useState<number | null>(null);

  // Multi-Elf teams states
  const [p1Team, setP1Team] = useState<TeamInstance[]>([]);
  const [p2Team, setP2Team] = useState<TeamInstance[]>([]);
  const [p1StarterId, setP1StarterId] = useState<string>("");
  const [p2StarterId, setP2StarterId] = useState<string>("");
  const [p1SelectedIdx, setP1SelectedIdx] = useState<number | null>(null);
  const [p2SelectedIdx, setP2SelectedIdx] = useState<number | null>(null);
  const [showSelectionModal, setShowSelectionModal] = useState<{ player: "p1" | "p2"; slotIndex: number } | null>(null);
  const [p1AnnualBonus, setP1AnnualBonus] = useState<boolean>(() => readAnnualBonus('p1'));
  const [p2AnnualBonus, setP2AnnualBonus] = useState<boolean>(() => readAnnualBonus('p2'));
  useEffect(() => writeAnnualBonus('p1', p1AnnualBonus), [p1AnnualBonus]);
  useEffect(() => writeAnnualBonus('p2', p2AnnualBonus), [p2AnnualBonus]);
  const p1Preview = useMemo(() => p1Team.map(e => withAnnualBonus(e, p1AnnualBonus)), [p1Team, p1AnnualBonus]);
  const p2Preview = useMemo(() => p2Team.map(e => withAnnualBonus(e, p2AnnualBonus)), [p2Team, p2AnnualBonus]);
  const [draggedSlot, setDraggedSlot] = useState<{ player: "p1" | "p2"; index: number } | null>(null);

  const handleSwapTeams = () => {
    const tempP1 = [...p1Team];
    const tempP2 = [...p2Team];
    const tempP1Starter = p1StarterId;
    const tempP2Starter = p2StarterId;
    const tempP1Bonus = p1AnnualBonus;
    const tempP2Bonus = p2AnnualBonus;
    const tempP1Suit = p1Suit;
    const tempP2Suit = p2Suit;
    const tempP1Eye = p1Eyewear;
    const tempP2Eye = p2Eyewear;
    const tempP1Title = p1Title;
    const tempP2Title = p2Title;

    setP1Team(tempP2);
    setP2Team(tempP1);
    setP1StarterId(tempP2Starter);
    setP2StarterId(tempP1Starter);
    setP1AnnualBonus(tempP2Bonus);
    setP2AnnualBonus(tempP1Bonus);
    handleSetP1Suit(tempP2Suit);
    handleSetP2Suit(tempP1Suit);
    handleSetP1Eyewear(tempP2Eye);
    handleSetP2Eyewear(tempP1Eye);
    handleSetP1Title(tempP2Title);
    handleSetP2Title(tempP1Title);
  };

  // Peak Arena BP & Format States
  const [battleFormat, setBattleFormat] = useState<"normal_6v6" | "solo_1v1" | "peak_6v6" | "peak_3v3">(initialBattleFormat ?? "normal_6v6");
  // 2026-11-14：預設改為原廠傳統 ban 3（巔峰 3V3 為 2）。
  const [banCount, setBanCount] = useState<number>(() => initialBattleFormat === "peak_3v3" ? 2 : 3);
  const [pickCount, setPickCount] = useState<number>(6);
  const [peakRules, setPeakRulesState] = useState<PeakRuleSet>(() => readPeakRuleSet());
  const setPeakRules = (next: PeakRuleSet) => { setPeakRulesState(next); writePeakRuleSet(next); };
  const [bpPhase, setBpPhase] = useState<"closed" | "ban_p1" | "ban_p2" | "pick_p1" | "pick_p2" | "pick_standby_p1" | "pick_standby_p2">("closed");
  const [p1BannedIds, setP1BannedIds] = useState<string[]>([]);
  const [p2BannedIds, setP2BannedIds] = useState<string[]>([]);
  const [p1PickedIds, setP1PickedIds] = useState<string[]>([]);
  const [p2PickedIds, setP2PickedIds] = useState<string[]>([]);
  const [p1StandbyIds, setP1StandbyIds] = useState<string[]>([]);
  const [p2StandbyIds, setP2StandbyIds] = useState<string[]>([]);
  const [p1BpStarterId, setP1BpStarterId] = useState<string>("");
  const [p2BpStarterId, setP2BpStarterId] = useState<string>("");

  // Loadout Backpack & Last Used Record State
  const [lastUsedRecord, setLastUsedRecord] = useState<{ team: TeamInstance[]; starterId: string; timestamp?: string } | null>(() => {
    try {
      const sanitizeTeam = (team: any[]) => {
        return team.map((e: any) => {
          if (e.skills) {
            e.skills.forEach((s: any) => {
              if (s.category === '屬性') s.type = '無屬性';
            });
            syncSavedSkillPp(e);
          }
          return e;
        });
      };

      const stored = localStorage.getItem("seer_last_used_p1_team");
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && parsed.team) {
          parsed.team = sanitizeTeam(parsed.team);
        }
        return parsed;
      }
    } catch (e) {}
    return null;
  });

  const [lastUsedRecordP2, setLastUsedRecordP2] = useState<{ team: TeamInstance[]; starterId: string } | null>(() => {
    try {
      const record = JSON.parse(localStorage.getItem("seer_last_used_p2_team") || "null");
      if (!Array.isArray(record?.team)) return null;
      record.team = record.team.filter((e: any) => e?.calculatedStats && Array.isArray(e.skills));
      record.team.forEach(syncSavedSkillPp);
      return record;
    } catch { return null; }
  });
  const handleSaveLastUsedP2 = () => {
    if (!p2Team.length) { alert("請先在 P2 加入至少 1 隻精靈才能保存紀錄！"); return; }
    const record = structuredClone({ team: p2Team, starterId: p2StarterId });
    const saved = writeStorageSafe("seer_last_used_p2_team", JSON.stringify(slimTeamRecord(record)));
    setLastUsedRecordP2(record);
    setSaveSuccessMsg(saved ? "已保存 P2 陣容紀錄" : "儲存空間不足，P2 陣容僅保留於目前畫面");
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };
  const handleLoadLastUsedP2 = () => {
    if (!lastUsedRecordP2?.team.length) return;
    const team = lastUsedRecordP2.team.map(e => createInstance(e, true));
    const index = lastUsedRecordP2.team.findIndex(e => e.battleId === lastUsedRecordP2.starterId);
    setP2Team(team); setP2StarterId(team[Math.max(0, index)]?.battleId || "");
  };

  const [backpackPresets, setBackpackPresets] = useState<Record<number, { name: string; team: TeamInstance[]; starterId: string }>>(() => {
    try {
      const sanitizeTeam = (team: any[]) => {
        return team.map((e: any) => {
          if (e.skills) {
            e.skills.forEach((s: any) => {
              if (s.category === '屬性') s.type = '無屬性';
            });
            syncSavedSkillPp(e);
          }
          return e;
        });
      };

      const stored = localStorage.getItem("seer_p1_backpack_presets");
      if (stored) {
        const parsed = JSON.parse(stored);
        for (const key in parsed) {
          if (parsed[key] && parsed[key].team) {
            parsed[key].team = sanitizeTeam(parsed[key].team);
          }
        }
        return parsed;
      }
    } catch (e) {}
    return {
      1: { name: "配裝壹·巔峰競技隊", team: [], starterId: "" },
      2: { name: "配裝貳·特化測試隊", team: [], starterId: "" },
      3: { name: "配裝參·自定娛樂隊", team: [], starterId: "" }
    };
  });

  const [backpackPresetsP2, setBackpackPresetsP2] = useState<Record<number, { name: string; team: TeamInstance[]; starterId: string }>>(() => {
    try {
      const sanitizeTeam = (team: any[]) => {
        return team.map((e: any) => {
          if (e.skills) {
            e.skills.forEach((s: any) => {
              if (s.category === '屬性') s.type = '無屬性';
            });
            syncSavedSkillPp(e);
          }
          return e;
        });
      };

      const stored = localStorage.getItem("seer_p2_backpack_presets");
      if (stored) {
        const parsed = JSON.parse(stored);
        for (const key in parsed) {
          if (parsed[key] && parsed[key].team) {
            parsed[key].team = sanitizeTeam(parsed[key].team);
          }
        }
        return parsed;
      }
    } catch (e) {}
    return {
      1: { name: "配裝壹·巔峰競技隊", team: [], starterId: "" },
      2: { name: "配裝貳·特化測試隊", team: [], starterId: "" },
      3: { name: "配裝參·自定娛樂隊", team: [], starterId: "" }
    };
  });

  const [showBackpackModal, setShowBackpackModal] = useState(false);
  const [showBackpackModalP2, setShowBackpackModalP2] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState("");

  // 雙方各自還原保存的配裝及首發；沒有紀錄才建立預設陣容。
  useEffect(() => {
    if (!allElves.length) return;
    const initialize = (side: "p1" | "p2") => {
      const team = side === "p1" ? p1Team : p2Team;
      if (team.length) return;
      const record = side === "p1" ? lastUsedRecord : lastUsedRecordP2;
      const setTeam = side === "p1" ? setP1Team : setP2Team;
      const setStarter = side === "p1" ? setP1StarterId : setP2StarterId;
      if (record?.team?.length) {
        const restored = record.team.map(e => createInstance(e, true));
        const index = record.team.findIndex(e => e.battleId === record.starterId);
        setTeam(restored); setStarter(restored[Math.max(0, index)]?.battleId || "");
      } else {
        const initial = allElves.slice(0, 12).map((_, i) => createInstance(allElves[(i + (side === "p2" ? 1 : 0)) % allElves.length]));
        setTeam(initial); setStarter(initial[0]?.battleId || "");
      }
    };
    initialize("p1"); initialize("p2");
  }, [allElves]);

  // Dynamically sync p1Team and p2Team when allElves changes (e.g. inscriptions or skills updated)
  useEffect(() => {
    const syncTeam = (
      team: TeamInstance[],
      setTeam: React.Dispatch<React.SetStateAction<TeamInstance[]>>,
      teamKey: "p1" | "p2",
      starterId: string,
      setStarterId: (id: string) => void
    ) => {
      if (team.length === 0) return;
      const validTeam = team.filter((inst) =>
        allElves.some((e) => e && ((e.id && e.id === inst.id) || e.name === inst.name))
      );

      let changed = validTeam.length !== team.length;
      const synced = prepareSavedBattleRoster(validTeam, allElves, teamKey === 'p1' ? p1AnnualBonus : p2AnnualBonus, teamKey).map((latest, i) => {
        const inst = validTeam[i];
        // 定義與配置取目前倉庫；只保留此隊伍實例的身分及準備畫面狀態。
        const next = {
          ...latest,
          currentHp: Math.min(inst.currentHp, latest.maxHp),
          skills: latest.skills.map(skill => ({ ...skill,
            currentPp: inst.skills?.find(old => old.name === skill.name)?.currentPp ?? skill.pp,
          })),
        } as TeamInstance;
        if (JSON.stringify(next) === JSON.stringify(inst)) return inst;
        changed = true;
        return next;
      });

      if (changed) {
        setTeam(synced);
        if (starterId && !synced.some((e) => e.battleId === starterId)) {
          setStarterId(synced[0]?.battleId || "");
        }
      }
    };

    syncTeam(p1Team, setP1Team, "p1", p1StarterId, setP1StarterId);
    syncTeam(p2Team, setP2Team, "p2", p2StarterId, setP2StarterId);
  }, [allElves, p1Team, p2Team, p1AnnualBonus, p2AnnualBonus]);

  const createInstance = (elf: Elf, preserveConfiguration = false): TeamInstance => {
    const source = preserveConfiguration
      ? prepareSavedBattleRoster([elf], allElves, elf.hasAnnualBonus ?? true, "roster")[0]
      : allElves.find((e) => e && ((e.id && e.id === elf.id) || e.name === elf.name)) || elf;
    const latest = asRosterMember(JSON.parse(JSON.stringify(source)) as Elf);
    return {
      ...latest,
      battleId: `${elf.id}_inst_${Math.random().toString(36).substr(2, 9)}`,
      statStages: { atk: 0, def: 0, spatk: 0, spdef: 0, speed: 0, accuracy: 0 },
      battleStatus: "normal",
      battleStatusDuration: 0,
      shield: 0,
      currentHp: latest.calculatedStats.hp,
      skills: latest.skills.map(s => ({ ...s, currentPp: s.pp }))
    };
  };

  const handleSaveModalInscription = (updated?: Inscription) => {
    if (!showDetailModal || editingModalInscIndex === null) return;
    const nextInsc = [
      showDetailModal.inscriptions?.[0],
      showDetailModal.inscriptions?.[1],
      showDetailModal.inscriptions?.[2],
    ];
    nextInsc[editingModalInscIndex] = updated;
    
    const nextStats = calculateElfStats(
      showDetailModal.baseStats,
      showDetailModal.level || 100,
      showDetailModal.ivs,
      showDetailModal.evs,
      showDetailModal.natureModifiers,
      nextInsc as Inscription[], showDetailModal.guildBonuses, showDetailModal.hasAnnualBonus
    );

    const nextElf: Elf = {
      ...showDetailModal,
      inscriptions: nextInsc as Inscription[],
      calculatedStats: nextStats,
      maxHp: nextStats.hp,
      currentHp: nextStats.hp,
    };

    setShowDetailModal(nextElf);
    onUpdateElf?.(nextElf);

    // Immediately sync matching instances in p1Team and p2Team
    const syncInstant = (team: TeamInstance[], setTeam: React.Dispatch<React.SetStateAction<TeamInstance[]>>, teamKey: "p1" | "p2") => {
      let changed = false;
      const next = team.map(inst => {
        if ((inst?.id === nextElf?.id || inst?.name === nextElf?.name)) {
          changed = true;
          return {
            ...inst,
            inscriptions: nextElf.inscriptions,
            calculatedStats: nextStats,
            maxHp: nextStats.hp,
            currentHp: Math.min(inst.currentHp, nextStats.hp)
          };
        }
        return inst;
      });
      if (changed) {
        setTeam(next);
      }
    };
    syncInstant(p1Team, setP1Team, "p1");
    syncInstant(p2Team, setP2Team, "p2");

    setEditingModalInscIndex(null);
  };

  const handleAddP1 = (elf: Elf) => {
    if (p1Team.length >= 12) return;
    const inst = createInstance(elf);
    setP1Team((prev) => {
      const next = [...prev, inst];
      if (!p1StarterId || prev.length === 0) {
        setP1StarterId(inst.battleId);
      }
      return next;
    });
  };

  const handleReplaceSlot = (player:'p1'|'p2',index:number,elf:Elf) => {
    if(!Number.isInteger(index)||index<0||index>=12)return;
    const nextElf=createInstance(elf),team=player==='p1'?p1Team:p2Team;
    // 空格只能接在現有隊伍末端，避免稀疏陣列壓縮後換錯欄位。
    if(index>team.length)return;
    const next=[...team];next[index]=nextElf;
    if(player==='p1'){
      setP1Team(next);
      if(!p1StarterId||team[index]?.battleId===p1StarterId)setP1StarterId(nextElf.battleId);
    }else{
      setP2Team(next);
      if(!p2StarterId||team[index]?.battleId===p2StarterId)setP2StarterId(nextElf.battleId);
    }
  };

  const handleAddP2 = (elf: Elf) => {
    if (p2Team.length >= 12) return;
    const inst = createInstance(elf);
    setP2Team((prev) => {
      const next = [...prev, inst];
      if (!p2StarterId || prev.length === 0) {
        setP2StarterId(inst.battleId);
      }
      return next;
    });
  };

  const handleRemoveP1 = (battleId: string) => {
    setP1Team((prev) => {
      const next = prev.filter((e) => e.battleId !== battleId);
      if (p1StarterId === battleId) {
        setP1StarterId(next[0]?.battleId || "");
      }
      return next;
    });
  };

  const handleRemoveP2 = (battleId: string) => {
    setP2Team((prev) => {
      const next = prev.filter((e) => e.battleId !== battleId);
      if (p2StarterId === battleId) {
        setP2StarterId(next[0]?.battleId || "");
      }
      return next;
    });
  };

  const handleSetP1Starter = (battleId: string) => {
    setP1StarterId(battleId);
  };

  const handleSetP2Starter = (battleId: string) => {
    setP2StarterId(battleId);
  };

  const handleSlotSwap = (player: "p1" | "p2", fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    const team = player === "p1" ? p1Team : p2Team;
    const setTeam = player === "p1" ? setP1Team : setP2Team;
    const starterId = player === "p1" ? p1StarterId : p2StarterId;
    const setStarterId = player === "p1" ? setP1StarterId : setP2StarterId;

    if (fromIdx >= team.length) return;

    const newTeam = swapSlots<TeamInstance>(team, fromIdx, toIdx);
    setTeam(newTeam);

    const newStarterIdx = newTeam.findIndex(e => e.battleId === starterId);
    if (newStarterIdx >= 6 || newStarterIdx === -1) {
      if (newTeam[0]) setStarterId(newTeam[0].battleId);
    }
  };

  const handleSwapAllActiveStandby = (player: "p1" | "p2") => {
    const team = player === "p1" ? p1Team : p2Team;
    const setTeam = player === "p1" ? setP1Team : setP2Team;
    const starterId = player === "p1" ? p1StarterId : p2StarterId;
    const setStarterId = player === "p1" ? setP1StarterId : setP2StarterId;

    if (team.length <= 6) {
      alert("目前精靈數量未超過 6 隻，全部於【出戰背包】，無【待命背包】精靈可對調！");
      return;
    }
    const active = team.slice(0, 6);
    const standby = team.slice(6, 12);
    const newTeam = [...standby, ...active];
    setTeam(newTeam);

    const newStarterIdx = newTeam.findIndex(e => e.battleId === starterId);
    if (newStarterIdx >= 6 || newStarterIdx === -1) {
      if (newTeam[0]) setStarterId(newTeam[0].battleId);
    }
  };

  // Automated AI configuration functions
  const handleRandomizeAI = () => {
    if (allElves.length === 0) return;
    const tempTeam: TeamInstance[] = [];
    const shuffled = [...allElves].sort(() => Math.random() - 0.5);
    const size = Math.min(12, Math.max(12, allElves.length));
    for (let i = 0; i < 12; i++) {
      const randElf = shuffled[i % shuffled.length];
      tempTeam.push(createInstance(randElf));
    }
    setP2Team(tempTeam);
    setP2StarterId(tempTeam[0]?.battleId || "");
  };

  const handleRandomizeP1 = () => {
    if (allElves.length === 0) return;
    const tempTeam: TeamInstance[] = [];
    const shuffled = [...allElves].sort(() => Math.random() - 0.5);
    const size = Math.min(12, Math.max(12, allElves.length));
    for (let i = 0; i < 12; i++) {
      const randElf = shuffled[i % shuffled.length];
      tempTeam.push(createInstance(randElf));
    }
    setP1Team(tempTeam);
    setP1StarterId(tempTeam[0]?.battleId || "");
  };

  const handleSaveLastUsed = () => {
    if (p1Team.length === 0) {
      alert("請先在 PLAYER 1 加入至少 1 隻精靈才能保存紀錄！");
      return;
    }
    const record = {
      team: structuredClone(p1Team),
      starterId: p1StarterId,
      timestamp: new Date().toLocaleTimeString()
    };
    const saved = writeStorageSafe("seer_last_used_p1_team", JSON.stringify(slimTeamRecord(record)));
    setLastUsedRecord(record);
    setSaveSuccessMsg(saved ? "✅ 已成功保存當前陣容至「上次使用紀錄」！(需點保存成功)" : "⚠️ 儲存空間不足，本次陣容僅保留於畫面");
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };

  const handleLoadLastUsed = () => {
    if (!lastUsedRecord || !lastUsedRecord.team || lastUsedRecord.team.length === 0) {
      alert("目前尚無儲存的上次使用紀錄！");
      return;
    }
    const restoredTeam = lastUsedRecord.team.map(e => {
      return createInstance(e, true);
    });
    const sIdx = lastUsedRecord.team.findIndex(e => e.battleId === lastUsedRecord.starterId);
    setP1Team(restoredTeam);
    setP1StarterId(restoredTeam[sIdx >= 0 ? sIdx : 0]?.battleId || "");
    setSaveSuccessMsg("📂 已成功載入上次使用的精靈隊伍！");
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };

  const handleSavePreset = (slot: number) => {
    if (p1Team.length === 0) {
      alert("請先配置至少 1 隻精靈才能儲存背包插槽！");
      return;
    }
    const updated = {
      ...backpackPresets,
      [slot]: {
        ...backpackPresets[slot],
        team: structuredClone(p1Team),
        starterId: p1StarterId
      }
    };
    setBackpackPresets(updated);
    const saved = writeStorageSafe("seer_p1_backpack_presets", JSON.stringify(slimTeamPresets(updated)));
    setSaveSuccessMsg(saved ? `💾 已成功保存隊伍至【背包插槽 #${slot}】！` : `⚠️ 儲存空間不足，【背包插槽 #${slot}】未能寫入本機`);
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };

  const handleLoadPreset = (slot: number) => {
    const preset = backpackPresets[slot];
    if (!preset || !preset.team || preset.team.length === 0) {
      alert(`【背包插槽 #${slot}】目前是空的，請先配置精靈並保存！`);
      return;
    }
    const restoredTeam = preset.team.map(e => {
      return createInstance(e, true);
    });
    const sIdx = preset.team.findIndex(e => e?.battleId === preset?.starterId);
    setP1Team(restoredTeam);
    setP1StarterId(restoredTeam[sIdx >= 0 ? sIdx : 0]?.battleId || "");
    setSaveSuccessMsg(`📂 已成功載入【背包插槽 #${slot}: ${preset.name}】！`);
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };

  const handleSavePresetP2 = (slot: number) => {
    if (p2Team.length === 0) {
      alert("請先配置至少 1 隻精靈才能儲存背包插槽！");
      return;
    }
    const updated = {
      ...backpackPresetsP2,
      [slot]: {
        ...backpackPresetsP2[slot],
        team: structuredClone(p2Team),
        starterId: p2StarterId
      }
    };
    setBackpackPresetsP2(updated);
    const saved = writeStorageSafe("seer_p2_backpack_presets", JSON.stringify(slimTeamPresets(updated)));
    setSaveSuccessMsg(saved ? `💾 已成功保存隊伍至【P2 背包插槽 #${slot}】！` : `⚠️ 儲存空間不足，【P2 背包插槽 #${slot}】未能寫入本機`);
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };

  const handleLoadPresetP2 = (slot: number) => {
    const preset = backpackPresetsP2[slot];
    if (!preset || !preset.team || preset.team.length === 0) {
      alert(`【P2 背包插槽 #${slot}】目前是空的，請先配置精靈並保存！`);
      return;
    }
    const restoredTeam = preset.team.map(e => {
      return createInstance(e, true);
    });
    const sIdx = preset.team.findIndex(e => e?.battleId === preset?.starterId);
    setP2Team(restoredTeam);
    setP2StarterId(restoredTeam[sIdx >= 0 ? sIdx : 0]?.battleId || "");
    setSaveSuccessMsg(`📂 已成功載入【P2 背包插槽 #${slot}: ${preset.name}】！`);
    setTimeout(() => setSaveSuccessMsg(""), 3500);
  };

  const handleCopyP1ToAI = () => {
    if (p1Team.length === 0) return;
    const tempTeam = p1Team.map((e) => {
      const cloned = createInstance(e, true);
      return cloned;
    });
    setP2Team(tempTeam);
    // Try to match starter index
    const sIndex = p1Team.findIndex((e) => e.battleId === p1StarterId);
    setP2StarterId(tempTeam[sIndex >= 0 ? sIndex : 0]?.battleId || "");
  };

  const handleCopyAIToP1 = () => {
    if (p2Team.length === 0) return;
    const tempTeam = p2Team.map((e) => {
      const cloned = createInstance(e, true);
      return cloned;
    });
    setP1Team(tempTeam);
    // Try to match starter index
    const sIndex = p2Team.findIndex((e) => e.battleId === p2StarterId);
    setP1StarterId(tempTeam[sIndex >= 0 ? sIndex : 0]?.battleId || "");
  };

  const handleClearP1Team = () => {
    if (window.confirm("確定要清空 Player 1 的所有精靈嗎？")) {
      setP1Team([]);
      setP1StarterId("");
    }
  };

  const handleClearP2Team = () => {
    if (window.confirm("確定要清空 Player 2 的所有精靈嗎？")) {
      setP2Team([]);
      setP2StarterId("");
    }
  };

  const renderTeamGrid = (player: "p1" | "p2", team: TeamInstance[], starterId: string, startIndex: number, type: "active" | "standby") => {
    const selectedIdx = player === "p1" ? p1SelectedIdx : p2SelectedIdx;
    const setSelectedIdx = player === "p1" ? setP1SelectedIdx : setP2SelectedIdx;
    const handleSetStarter = player === "p1" ? handleSetP1Starter : handleSetP2Starter;
    const handleRemove = player === "p1" ? handleRemoveP1 : handleRemoveP2;
    // 所在模式套用限制池時：格內顯示禁／限2／限3，超過上限的閃紅。
    const poolRules = battleFormat.startsWith("peak") && peakRules.usePool ? peakRules : undefined;
    const overIds = poolRules ? overPoolIds(team, poolRules) : null;

    return (
      <div className="grid grid-cols-2 gap-3 mb-2">
        {Array.from({ length: 6 }).map((_, idx) => {
          const index = startIndex + idx;
          const elf = team[index];
          if (elf) {
            const isStarter = elf.battleId === starterId;
            return (
              <div
                key={`${elf.battleId}_${player}_${index}`}
                draggable={true}
                onDragStart={() => setDraggedSlot({ player, index })}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  if (draggedSlot && draggedSlot.player === player) {
                    handleSlotSwap(player, draggedSlot.index, index);
                    setDraggedSlot(null);
                  }
                }}
                onClick={() => {
                  if (selectedIdx === null) {
                    setSelectedIdx(index);
                  } else if (selectedIdx === index) {
                    setSelectedIdx(null);
                  } else {
                    handleSlotSwap(player, selectedIdx, index);
                    setSelectedIdx(null);
                  }
                }}
                onDoubleClick={() => setShowSelectionModal({ player, slotIndex: index })}
                className={`relative bg-white/[0.045] border ${
                  selectedIdx === index
                    ? "border-amber-400 shadow-[0_0_15px_rgba(251,191,36,0.3)] ring-1 ring-amber-400"
                    : isStarter
                    ? "border-amber-500 shadow-[0_0_12px_rgba(245,158,11,0.08)]"
                    : "border-white/[0.08]"
                } rounded-[18px] p-3 flex flex-col justify-between min-h-[150px] transition-all duration-200 group cursor-pointer hover:border-slate-600`}
              >
                <div className="flex justify-between items-start gap-1">
                  <div className="flex items-center gap-1 truncate max-w-[70%]">
                    <span className="text-[10.5px] text-slate-500 font-mono font-bold shrink-0">#{index + 1}</span>
                    {elf && <span className="w-6 h-6 shrink-0 rounded-full overflow-hidden border border-slate-700 bg-slate-900"><ElfAvatar elf={elf} kind="head" className="w-full h-full object-cover" fallbackClassName="w-full h-full flex items-center justify-center text-[10px] font-black text-slate-400" /></span>}
                    <span className="font-bold text-slate-200 text-xs truncate" title={elf?.name}>
                      {elf?.name}
                    </span>
                    {poolRules
                      ? <PoolBadge elf={elf} rules={poolRules} over={overIds?.has(String(elf.battleId || elf.id))} />
                      : elf && <span className="rank-mini text-[10px] font-black px-1 rounded border border-amber-500/40 text-amber-300 bg-amber-500/10" title="命運之輪等級">{getElfDisplayRank(elf)}</span>}
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setShowSelectionModal({ player, slotIndex: index });
                      }}
                      className="p-1 hover:bg-slate-800 rounded text-blue-400 opacity-0 group-hover:opacity-100 transition-opacity"
                      title="更換精靈"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <span className={`text-[10.5px] px-1 py-0.5 rounded ${getAttributeBadgeColor(elf.type)} font-bold shrink-0 inline-flex items-center gap-0.5`}>
                      <TypeIcon type={elf.type} size={14} showLabelWhenMissing={false} />{elf.type}
                    </span>
                  </div>
                </div>

                <div className="mt-1.5 space-y-1.5">
                  <div className="flex justify-between items-center text-[10px] font-mono font-bold">
                    <span className="text-slate-500">HP</span>
                    <span className={elf.currentHp <= 0 ? "text-rose-500" : "text-emerald-400"}>
                      {Math.max(0, Math.floor(elf.currentHp))} / {elf.calculatedStats.hp}
                    </span>
                  </div>
                  <div className="w-full h-1 bg-slate-800 rounded-full overflow-hidden border border-slate-700/50">
                    <div 
                      className={`h-full transition-all duration-300 ${
                        (elf.currentHp / elf.calculatedStats.hp) > 0.5 ? "bg-emerald-500" : 
                        (elf.currentHp / elf.calculatedStats.hp) > 0.2 ? "bg-amber-500" : "bg-rose-500"
                      }`}
                      style={{ width: `${Math.min(100, Math.max(0, (elf.currentHp / elf.calculatedStats.hp) * 100))}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1 text-[10px] font-mono text-slate-500">
                    <div className="flex flex-col">
                      <span>攻 {elf.calculatedStats.atk}</span>
                      <span>特攻 {elf.calculatedStats.spatk}</span>
                    </div>
                    <div className="flex flex-col">
                      <span>防 {elf.calculatedStats.def}</span>
                      <span>特防 {elf.calculatedStats.spdef}</span>
                    </div>
                    <div className="flex flex-col items-end">
                      <span className="text-blue-400">速 {elf.calculatedStats.speed}</span>
                    </div>
                  </div>
                </div>
                
                <div className="flex items-center justify-between mt-1 select-none">
                  <div className="flex items-center gap-1">
                    <span className="text-[10.5px] text-slate-500 font-bold truncate max-w-[40px]">{elf.soulMark.name}</span>
                    <span className="inline-flex items-center justify-center w-4 h-4 rounded bg-violet-950/50 border border-violet-500/30 text-violet-400 font-black text-[10.5px] cursor-help transition-all shadow-sm" title={elf.soulMark.description}>
                      {elf.soulMark.badgeChar || elf.soulMark.name?.[0] || "魂"}
                    </span>
                  </div>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedIdx(selectedIdx === index ? null : index);
                    }}
                    className="text-[10.5px] text-blue-400 hover:text-blue-300 font-bold flex items-center gap-0.5 px-1 py-0.5 rounded bg-blue-950/40 border border-blue-500/20"
                  >
                    <Move className="w-2.5 h-2.5" />
                    {selectedIdx === index ? "取消" : "移動"}
                  </button>
                </div>

                <div className="flex items-center justify-between mt-2 pt-1.5 border-t border-white/[0.06]">
                  {isStarter ? (
                    <span className="text-[10.5px] text-amber-500 font-bold flex items-center gap-0.5">
                      <Crown className="w-3 h-3 text-amber-500" />
                      首發成員
                    </span>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleSetStarter(elf.battleId);
                      }}
                      className="text-[10.5px] text-slate-400 hover:text-amber-500 font-bold cursor-pointer transition-all"
                    >
                      設為首發
                    </button>
                  )}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleRemove(elf.battleId);
                    }}
                    className="text-[10.5px] text-rose-500 hover:text-rose-400 font-bold cursor-pointer transition-all"
                  >
                    移出
                  </button>
                </div>
              </div>
            );
          }
          return (
            <div
              key={`${player}-empty-${index}`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                if (draggedSlot && draggedSlot.player === player) {
                  handleSlotSwap(player, draggedSlot.index, index);
                  setDraggedSlot(null);
                }
              }}
              onClick={() => {
                if (selectedIdx !== null && selectedIdx !== index) {
                  handleSlotSwap(player, selectedIdx, index);
                  setSelectedIdx(null);
                } else {
                  setShowSelectionModal({ player, slotIndex: index });
                }
              }}
              className={`border border-dashed ${
                selectedIdx !== null ? "border-amber-500/50 hover:border-amber-400 cursor-pointer bg-amber-500/5" : "border-slate-800 bg-[#050608]/20 hover:border-blue-500/40 hover:bg-blue-500/5 cursor-pointer"
              } rounded-2xl p-3 flex flex-col items-center justify-center min-h-[140px] text-slate-600 select-none text-[10px] transition-all group`}
            >
              <Plus className="w-5 h-5 mb-1 text-slate-700 group-hover:text-blue-500 transition-colors" />
              <span>位置 #{index + 1} ({type === "active" ? "出戰" : "待命"})</span>
              <span className="text-[10px] text-slate-700 mt-1">{selectedIdx !== null ? "點擊放置至此" : "點擊加入精靈"}</span>
            </div>
          );
        })}
      </div>
    );
  };

  const ensureBattleTeam = (team: TeamInstance[], defaultStarterId: string, format: string, customPick?: number): { team: TeamInstance[]; starterId: string } => {
    let result = team.map(asRosterMember);
    if (result.length === 0 && allElves.length > 0) {
      result.push(createInstance(allElves[0]));
    }
    const activeLimit = customPick !== undefined ? customPick : (format === "solo_1v1" ? 1 : format === "peak_6v6" ? 6 : format === "peak_3v3" ? 3 : 6);
    const minNeeded = format.startsWith("peak") && peakRules.preset === "expert" ? EXPERT_POOL_MIN : Math.max(activeLimit + banCount + 3, format === "solo_1v1" ? 1 : format === "peak_6v6" ? 12 : format === "peak_3v3" ? 8 : 6);
    // 自動補位不得造成違規（競技：不重複、限制池）；可用精靈不足時停止補位。
    const peak = format.startsWith("peak");
    for (let i = 0, tries = 0; result.length < minNeeded && allElves.length > 0 && tries < allElves.length * 2; i++, tries++) {
      const source = allElves[i % allElves.length];
      if (peak && !canAddToPeakTeam(result, source, peakRules)) continue;
      result.push(createInstance(source));
    }
    result = result.map(asRosterMember);
    const st = result.find(e => e.battleId === defaultStarterId)?.battleId || result[0]?.battleId || "";
    return { team: result, starterId: st };
  };

  const handleStart = () => {
    if (p1Team.length === 0 || p2Team.length === 0 || !p1StarterId || !p2StarterId) return;
    try { for (const elf of [...p1Team, ...p2Team]) validateSkillStoneLoadout(elf, elf.skills); }
    catch (error) { alert(`隊伍技能石配置不合法：${(error as Error).message}。請先更換多餘技能石；原背包不會被刪除。`); return; }
    if (battleFormat.startsWith("peak")) {
      const issues = (["p1", "p2"] as const).flatMap(side => peakTeamIssues(side === "p1" ? p1Team : p2Team, peakRules).map(t => `${side.toUpperCase()} ${t}`));
      if (issues.length) { alert(`隊伍不符合巔峰規則：\n${issues.join("\n")}`); return; }
    }
    // 系列賽／天梯：同賽制同規則的進行中系列沿用，否則依偏好開新場次（見 battle/matchSession）。
    ensureMatchSession(battleFormat, battleFormat.startsWith("peak") ? peakRules.preset : undefined, battleMode);
    if (battleFormat === "normal_6v6" || battleFormat === "solo_1v1") {
      // 舊存檔與待命快照都先清理身分，再綁定背包。
      let p1Active = p1Team.map(e => {
        return withAnnualBonus(asRosterMember(e), p1AnnualBonus);
      });
      let p2Active = p2Team.map(e => {
        return withAnnualBonus(asRosterMember(e), p2AnnualBonus);
      });
      p1Active = bindInitialCounterparts(p1Active, 6).slice(0, 6);
      p2Active = bindInitialCounterparts(p2Active, 6).slice(0, 6);
      const st1 = p1Active.find(e => e.battleId === p1StarterId)?.battleId || p1Active[0]?.battleId || p1StarterId;
      const st2 = p2Active.find(e => e.battleId === p2StarterId)?.battleId || p2Active[0]?.battleId || p2StarterId;
      if (battleFormat === "solo_1v1") {
        p1Active = p1Active.filter(e => e.battleId === st1);
        p2Active = p2Active.filter(e => e.battleId === st2);
      }
      onStartBattle(battleMode, p1Active, p2Active, st1, st2, p1Suit, p1Eyewear, p2Suit, p2Eyewear, p1Title, p2Title, battleFormat);
    } else {
      const p1Ready = ensureBattleTeam(p1Team, p1StarterId, battleFormat, pickCount);
      const p2Ready = ensureBattleTeam(p2Team, p2StarterId, battleFormat, pickCount);
      setP1Team(p1Ready.team);
      setP2Team(p2Ready.team);
      setP1StarterId(p1Ready.starterId);
      setP2StarterId(p2Ready.starterId);
      // 新版背包頁：改開新版選禁畫面（禁用／選用規則與 AI 禁選同原本，見 AegisPeakDraftView）。
      // 專家模式只有新版選禁畫面（舊版首頁也用它，覆蓋在頁面上）。
      if (presentation === "aegis" || peakRules.preset === "expert") { setAegisDraft({ p1: p1Ready.team, p2: p2Ready.team }); return; }

      setP1BannedIds([]);
      setP2BannedIds([]);
      setP1PickedIds([]);
      setP2PickedIds([]);
      setP1BpStarterId("");
      setP2BpStarterId("");

      let aiBans: string[] = [];
      if (battleMode === "PVE" && banCount > 0) {
        aiBans = [...p1Ready.team]
          .sort((a, b) => {
            const sumA = Object.values(a.baseStats).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
            const sumB = Object.values(b.baseStats).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
            return Number(sumB) - Number(sumA);
          })
          .slice(0, Math.min(banCount, p1Ready.team.length - 1))
          .map(e => e.battleId);
        setP2BannedIds(aiBans);
      }

      if (banCount > 0) {
        setBpPhase("ban_p1");
      } else {
        setBpPhase("pick_p1");
        if (battleFormat === "peak_6v6" || battleFormat === "peak_3v3") {
          const pickNum = pickCount;
          const initialP1 = p1Ready.team.slice(0, pickNum).map(e => e.battleId);
          setP1PickedIds(initialP1);
          setP1BpStarterId(initialP1[0] || "");
          if (battleMode === "PVE") {
            const sortedAI = [...p2Ready.team].sort((a, b) => {
              const sumA = Object.values(a.baseStats).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
              const sumB = Object.values(b.baseStats).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
              return Number(sumB) - Number(sumA);
            });
            const aiPicked = sortedAI.slice(0, pickNum).map(e => e.battleId);
            setP2PickedIds(aiPicked);
            setP2BpStarterId(aiPicked[0] || "");
          } else {
            const initialP2 = p2Ready.team.slice(0, pickNum).map(e => e.battleId);
            setP2PickedIds(initialP2);
            setP2BpStarterId(initialP2[0] || "");
          }
        }
      }
    }
  };

  const handleConfirmBansAndEnterPick = () => {
    setBpPhase("pick_p1");
    const pickNum = pickCount;
    
    // P1 initial pick setup
    const nonBannedP1 = p1Team.filter(e => !p2BannedIds.includes(e.battleId)).map(e => e.battleId);
    const initialP1 = nonBannedP1.slice(0, pickNum);
    setP1PickedIds(initialP1);
    if (!p1BpStarterId || p2BannedIds.includes(p1BpStarterId) || !initialP1.includes(p1BpStarterId)) {
      setP1BpStarterId(initialP1[0] || "");
    }

    // P2 initial pick setup
    const nonBannedP2 = p2Team.filter(e => !p1BannedIds.includes(e.battleId));
    if (battleMode === "PVE") {
      const sortedAI = [...nonBannedP2].sort((a, b) => {
        const sumA = Object.values(a.baseStats).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
        const sumB = Object.values(b.baseStats).reduce<number>((acc, val) => acc + (Number(val) || 0), 0);
        return Number(sumB) - Number(sumA);
      });
      const aiPicked = sortedAI.slice(0, pickNum).map(e => e.battleId);
      setP2PickedIds(aiPicked);
      setP2BpStarterId(aiPicked[0] || nonBannedP2[0]?.battleId || "");
    } else {
      const initialP2 = nonBannedP2.slice(0, pickNum).map(e => e.battleId);
      setP2PickedIds(initialP2);
      if (!p2BpStarterId || p1BannedIds.includes(p2BpStarterId) || !initialP2.includes(p2BpStarterId)) {
        setP2BpStarterId(initialP2[0] || "");
      }
    }
  };

  /** 新版選禁確認後開戰：與 handleLaunchPeakBattle 相同的組隊規則（選中＋年費加成、首發、配裝取目前設定）。 */
  const launchAegisPeak = (draft: { picked: Record<'p1'|'p2', string[]>; banned: Record<'p1'|'p2', string[]>; starters: Record<'p1'|'p2', string> }, teams: Record<'p1'|'p2', Elf[]>, count: number) => {
    for (const elf of [...teams.p1, ...teams.p2]) validateSkillStoneLoadout(elf, elf.skills);
    const build = (side: 'p1' | 'p2', annual: boolean) => {
      const team = teams[side] as TeamInstance[];
      const active = team.filter(e => draft.picked[side].includes(e.battleId)).map(e => withAnnualBonus({ ...e, isExtra: false }, annual));
      if (active.length !== count) throw Error(`${side.toUpperCase()} 尚未選滿 ${count} 隻`);
      return bindInitialCounterparts([...active, ...team.filter(e => !draft.picked[side].includes(e.battleId) && !draft.banned[side].includes(e.battleId)).map(asRosterMember)], active.length).slice(0, active.length);
    };
    const t1 = build('p1', p1AnnualBonus), t2 = build('p2', p2AnnualBonus);
    const e1 = readEquipment('p1'), e2 = readEquipment('p2');
    setAegisDraft(null);
    onStartBattle(battleMode, t1, t2, draft.starters.p1 || t1[0]?.battleId, draft.starters.p2 || t2[0]?.battleId,
      e1.suit, e1.eyewear, e2.suit, e2.eyewear, e1.title, e2.title, battleFormat);
  };

  /** 「選擇精靈」視窗選定後放入該格（舊版與新版視窗共用同一個規則）。 */
  const pickForSelectionSlot = (elf: Elf) => {
    if (!showSelectionModal) return;
    const newElf = createInstance(elf);
    if (showSelectionModal.player === "p1") {
      const newTeam = [...p1Team];
      newTeam[showSelectionModal.slotIndex] = newElf;
      setP1Team(newTeam.filter(Boolean));
      if (!p1StarterId || p1Team[showSelectionModal.slotIndex]?.battleId === p1StarterId) setP1StarterId(newElf.battleId);
    } else {
      const newTeam = [...p2Team];
      newTeam[showSelectionModal.slotIndex] = newElf;
      setP2Team(newTeam.filter(Boolean));
      if (!p2StarterId || p2Team[showSelectionModal.slotIndex]?.battleId === p2StarterId) setP2StarterId(newElf.battleId);
    }
    setShowSelectionModal(null);
  };

  const handleLaunchPeakBattle = () => {
    try { for (const elf of [...p1Team, ...p2Team]) validateSkillStoneLoadout(elf, elf.skills); }
    catch (error) { alert(`隊伍技能石配置不合法：${(error as Error).message}。請先更換多餘技能石；原背包不會被刪除。`); return; }
    const finalP1Active = p1Team.filter(e => p1PickedIds.includes(e.battleId)).map(e => {
      return withAnnualBonus({ ...e, isExtra: false }, p1AnnualBonus);
    });

    const finalP2Active = p2Team.filter(e => p2PickedIds.includes(e.battleId)).map(e => {
      return withAnnualBonus({ ...e, isExtra: false }, p2AnnualBonus);
    });

    // 未完成選出時不得把整個候選池送進戰場。
    if (finalP1Active.length !== pickCount || finalP2Active.length !== pickCount) return;
    const budgetIssues = [...peakPickIssues(finalP1Active, peakRules).map(t => `P1 ${t}`), ...peakPickIssues(finalP2Active, peakRules).map(t => `P2 ${t}`)];
    if (budgetIssues.length) { alert(`出戰陣容超出大師競技點預算：\n${budgetIssues.join("\n")}`); return; }
    setBpPhase("closed");
    const starter1 = p1BpStarterId || finalP1Active[0]?.battleId || p1StarterId;
    const starter2 = p2BpStarterId || finalP2Active[0]?.battleId || p2StarterId;
    
    onStartBattle(
      battleMode,
      finalP1Active.length > 0 ? bindInitialCounterparts([...finalP1Active, ...p1Team.filter(e => !p1PickedIds.includes(e.battleId) && !p2BannedIds.includes(e.battleId)).map(asRosterMember)], finalP1Active.length).slice(0, finalP1Active.length) : p1Team,
      finalP2Active.length > 0 ? bindInitialCounterparts([...finalP2Active, ...p2Team.filter(e => !p2PickedIds.includes(e.battleId) && !p1BannedIds.includes(e.battleId)).map(asRosterMember)], finalP2Active.length).slice(0, finalP2Active.length) : p2Team,
      starter1,
      starter2,
      p1Suit,
      p1Eyewear,
      p2Suit,
      p2Eyewear,
      p1Title,
      p2Title,
      battleFormat
    );
  };


  const [copiedSection, setCopiedSection] = useState<string | null>(null);
  const [blockView, setBlockView] = useState(false);
  useEffect(() => { setBlockView(false); }, [showDetailModal?.id]);

  const handleCopyText = (type: 'full' | 'soulMark' | 'skill', data?: any) => {
    if (!showDetailModal) return;
    let textToCopy = "";

    if (type === 'full') {
      textToCopy += `【精靈名稱】：${showDetailModal.name}\n`;
      textToCopy += `【精靈屬性】：${showDetailModal.type}系\n`;
      textToCopy += `【基本資料】：身高 ${showDetailModal.height || 0}cm / 體重 ${showDetailModal.weight || 0}kg / 性別 ${showDetailModal.gender || '無性別'}\n`;
      if (showDetailModal.specialModeRating && showDetailModal.specialModeRating !== '未評級') {
        textToCopy += `【特殊模式評級】：${showDetailModal.specialModeRating}\n`;
      }
      textToCopy += `【基礎種族值】：體力 ${showDetailModal.baseStats.hp} / 攻擊 ${showDetailModal.baseStats.atk} / 防禦 ${showDetailModal.baseStats.def} / 特攻 ${showDetailModal.baseStats.spatk} / 特防 ${showDetailModal.baseStats.spdef} / 速度 ${showDetailModal.baseStats.speed}\n\n`;
      if (showDetailModal.soulMark) {
        textToCopy += `【魂印】 - ${showDetailModal.soulMark.name}\n${showDetailModal.soulMark.description.replace(/([；;])\s*/g, '$1\n')}\n\n`;
      }
      if (showDetailModal.alienTraits) {
        if (showDetailModal.alienTraits.gen2Trait) {
          textToCopy += `【二代特質】 - ${showDetailModal.alienTraits.gen2Trait.name}\n${showDetailModal.alienTraits.gen2Trait.description}\n\n`;
        }
        if (showDetailModal.alienTraits.exclusiveTrait) {
          textToCopy += `【專屬刻印 / 特質】 - ${showDetailModal.alienTraits.exclusiveTrait.name}\n${showDetailModal.alienTraits.exclusiveTrait.description}\n\n`;
        }
        for (const trait of showDetailModal.alienTraits.exclusiveTraits || []) {
          textToCopy += `【專屬刻印 / 特質】 - ${trait.name}\n${plainDescription(trait.description)}\n\n`;
        }
        if (showDetailModal.alienTraits.alienTrait) {
          textToCopy += `【異能】 - ${showDetailModal.alienTraits.alienTrait.name}\n${showDetailModal.alienTraits.alienTrait.description}\n\n`;
        }
        if (showDetailModal.alienTraits.generalTrait) {
          textToCopy += `【通用特性】 - ${showDetailModal.alienTraits.generalTrait.name}\n${showDetailModal.alienTraits.generalTrait.description}\n\n`;
        }
      }
      if (showDetailModal.resistances) {
        textToCopy += `【抗性配置】：\n`;
        textToCopy += `- 致命一擊抗性：${showDetailModal.resistances.damageResist.crit}%\n`;
        textToCopy += `- 固定傷害抗性：${showDetailModal.resistances.damageResist.fixed}%\n`;
        textToCopy += `- 百分比傷害抗性：${showDetailModal.resistances.damageResist.percent}%\n`;
        if (showDetailModal.resistances.statusResist.allImmune) {
           textToCopy += `- 異常抗性：5% 全免抗性開啟\n`;
        }
        if (showDetailModal.resistances.statusResist.selectedStatuses?.length > 0) {
           textToCopy += `- 自選異常抗性：${showDetailModal.resistances.statusResist.selectedStatuses.join('、')}\n`;
        }
        textToCopy += `\n`;
      }
      if (showDetailModal.skills && showDetailModal.skills.length > 0) {
        textToCopy += `【核心技能組】\n`;
        showDetailModal.skills.forEach(sk => {
          const typeStr = skillDisplayTypeLabel(sk);
          const fifthStr = sk.isFifthSkill ? ' (第五技能)' : '';
          textToCopy += `[${sk.name}] ${typeStr} ${sk.category}技能${fifthStr}\n威力：${sk.power} | PP：${sk.pp}\n效果：${sk.description.replace(/([；;])\s*/g, '$1\n')}\n\n`;
        });
      }
    } else if (type === 'soulMark' && showDetailModal.soulMark) {
      textToCopy = `【魂印】 - ${showDetailModal.soulMark.name}\n${showDetailModal.soulMark.description.replace(/([；;])\s*/g, '$1\n')}`;
    } else if (type === 'skill' && data) {
      const typeStr = skillDisplayTypeLabel(data);
      const fifthStr = data.isFifthSkill ? ' (第五技能)' : '';
      textToCopy = `[${data.name}] ${typeStr} ${data.category}技能${fifthStr}\n威力：${data.power} | PP：${data.pp}\n效果：${data.description.replace(/([；;])\s*/g, '$1\n')}`;
    }

    if (textToCopy) {
      navigator.clipboard.writeText(textToCopy).then(() => {
        setCopiedSection(type + (data ? '-' + data.name : ''));
        setTimeout(() => {
          setCopiedSection(null);
        }, 2000);
      });
    }
  };

  const handleAnalyzeElf = async () => {
    if (!showAnalyzeModal || !analyzeText.trim()) return;
    
    setIsAnalyzing(showAnalyzeModal.id);
    try {
      const res = await fetch("/api/analyze-elf", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          elf: showAnalyzeModal, 
          description: analyzeText 
        }),
      });
      
      const result = await res.json();
      if (result.success) {
        const updatedElf: Elf = {
          ...result.data,
          id: showAnalyzeModal.id || result.data.id || showAnalyzeModal.name,
          name: showAnalyzeModal.name || result.data.name,
          isCustom: true,
          description: analyzeText
        };

        if (onUpdateElf) {
          onUpdateElf(updatedElf);
        }
        if (showDetailModal && (showDetailModal.id === updatedElf.id || showDetailModal.name === updatedElf.name)) {
          setShowDetailModal(updatedElf);
        }

        alert("精靈邏輯已由 AI 實時修正並重新實裝！資料已自動更新保存至精靈庫。");
      } else {
        alert("AI 解析失敗: " + result.error);
      }
    } catch (e) {
      console.error(e);
      alert("AI 請求失敗，請檢查網絡連線。");
    } finally {
      setIsAnalyzing(null);
      setShowAnalyzeModal(null);
    }
  };

  return { peakRules, setPeakRules, allElves, customElves, updateElf, deleteCustomElf, restoreDeletedElves, deletedCount, clearLocalCache, forceReloadData, onUpdateElf, onDeleteCustomElf, onRestoreDeletedElves, battleMode, setBattleMode, showOriginalManagement, setShowOriginalManagement, libraryFilter, filteredLibrary, showIntroduction, setShowIntroduction, onlineOpen, setOnlineOpen, aegisDraft, setAegisDraft, isAnalyzing, setIsAnalyzing, replacingSlotIndex, setReplacingSlotIndex, deleteConfirmState, setDeleteConfirmState, p1Suit, setP1Suit, p1Eyewear, setP1Eyewear, p2Suit, setP2Suit, p2Eyewear, setP2Eyewear, p1Title, setP1Title, p2Title, setP2Title, handleSetP1Suit, handleSetP1Eyewear, handleSetP2Suit, handleSetP2Eyewear, handleSetP1Title, handleSetP2Title, handleClearCacheWithConfirm, handleForceReload, analyzeText, setAnalyzeText, showAnalyzeModal, setShowAnalyzeModal, showDetailModal, setShowDetailModal, detailStats, updateTraining, isEffectModalOpen, setIsEffectModalOpen, editingModalInscIndex, setEditingModalInscIndex, p1Team, setP1Team, p2Team, setP2Team, p1StarterId, setP1StarterId, p2StarterId, setP2StarterId, p1SelectedIdx, setP1SelectedIdx, p2SelectedIdx, setP2SelectedIdx, showSelectionModal, setShowSelectionModal, p1AnnualBonus, setP1AnnualBonus, p2AnnualBonus, setP2AnnualBonus, p1Preview, p2Preview, draggedSlot, setDraggedSlot, handleSwapTeams, battleFormat, setBattleFormat, banCount, setBanCount, pickCount, setPickCount, bpPhase, setBpPhase, p1BannedIds, setP1BannedIds, p2BannedIds, setP2BannedIds, p1PickedIds, setP1PickedIds, p2PickedIds, setP2PickedIds, p1StandbyIds, setP1StandbyIds, p2StandbyIds, setP2StandbyIds, p1BpStarterId, setP1BpStarterId, p2BpStarterId, setP2BpStarterId, lastUsedRecord, setLastUsedRecord, lastUsedRecordP2, setLastUsedRecordP2, handleSaveLastUsedP2, handleLoadLastUsedP2, backpackPresets, setBackpackPresets, backpackPresetsP2, setBackpackPresetsP2, showBackpackModal, setShowBackpackModal, showBackpackModalP2, setShowBackpackModalP2, saveSuccessMsg, setSaveSuccessMsg, createInstance, handleSaveModalInscription, handleAddP1, handleReplaceSlot, handleAddP2, handleRemoveP1, handleRemoveP2, handleSetP1Starter, handleSetP2Starter, handleSlotSwap, handleSwapAllActiveStandby, handleRandomizeAI, handleRandomizeP1, handleSaveLastUsed, handleLoadLastUsed, handleSavePreset, handleLoadPreset, handleSavePresetP2, handleLoadPresetP2, handleCopyP1ToAI, handleCopyAIToP1, handleClearP1Team, handleClearP2Team, renderTeamGrid, ensureBattleTeam, handleStart, handleConfirmBansAndEnterPick, launchAegisPeak, pickForSelectionSlot, handleLaunchPeakBattle, copiedSection, setCopiedSection, blockView, setBlockView, handleCopyText, handleAnalyzeElf };
}

export type BackpackController = ReturnType<typeof useBackpackController>;
