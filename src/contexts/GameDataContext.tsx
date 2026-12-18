import React, { createContext, useContext, useState, useEffect } from "react";
import { slimTeamRecord, slimTeamPresets, compactBuiltinOverrides } from '../data/savedTeamCompact';
import {withDefaultResistances} from '../battle/resistances';
import { Elf, Skill } from "../types";
import { GLOBAL_ELVES } from "../data/gameData";
import { getDefaultElvesRevision, subscribeDefaultElves } from "../data/defaultElves";
import { syncOtherworldReyDescriptions } from "../data/otherworldReyDescriptions";
import { resolveElfCatalog } from "../utils/elfCatalog";
import { ELF_ID_MAPPING } from "../data/elfRegistry";
import { normalizeElfStats, normalizeStoredElfStats } from "../utils/elfStats";
import {applySavedSkillCorrections} from '../data/savedSkillCorrections';

interface GameDataContextProps {
  allElves: Elf[];
  customElves: Elf[];
  addCustomElf: (elf: Elf) => void;
  updateElf: (elf: Elf, oldId?: string) => void;
  deleteCustomElf: (id: string) => void;
  restoreDeletedElves: () => void;
  deletedCount: number;
  clearLocalCache: () => void;
  forceReloadData: () => void;
}

const GameDataContext = createContext<GameDataContextProps | null>(null);

const migrateTeamArray = (team: any[]) => {
  if (!Array.isArray(team)) return team;
  return team.map((member: any) => {
    if (member && member.id) {
      const nextId = ELF_ID_MAPPING[member.id] || member.id;
      if (nextId !== member.id) {
        return { ...member, id: nextId };
      }
    }
    return member;
  });
};

export const GameDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [customElves, setCustomElves] = useState<Elf[]>(() => {
    const stored = localStorage.getItem("seer_custom_elves");
    if (!stored) return [];
    try {
      const parsed = JSON.parse(stored) as Elf[];
      const migrated = parsed.map(elf => {
        let updatedElf = { ...elf };
        if (elf.id && ELF_ID_MAPPING[elf.id]) {
          updatedElf.id = ELF_ID_MAPPING[elf.id];
        }
        if (updatedElf.inscriptions) {
          updatedElf.inscriptions = updatedElf.inscriptions.map(insc => {
            if (insc && insc.id === "wuxu_qianghua") {
              return { ...insc, id: "liuren_qianghua" };
            }
            return insc;
          });
        }
        return updatedElf;
      });

      // Filter out duplicate system elf remnants that are completely identical to system defaults
      return migrated.filter(elf => {
        if (elf.id && elf.id.startsWith("custom_")) {
          return true;
        }
        const systemElf = GLOBAL_ELVES.find(ge => ge.id === elf.id);
        if (!systemElf) return true;

        // Compare skills, inscriptions, and base stats
        const hasCustomSkills = JSON.stringify(elf.skills) !== JSON.stringify(systemElf.skills);
        const hasCustomInsc = JSON.stringify(elf.inscriptions) !== JSON.stringify(systemElf.inscriptions);
        const hasCustomStats = JSON.stringify(elf.baseStats) !== JSON.stringify(systemElf.baseStats);

        const isIdentical = !hasCustomSkills && !hasCustomInsc && !hasCustomStats;
        if (isIdentical) {
          console.log(`[ID Migration] Cleaned up duplicate system elf remnant: ${elf.name} (${elf.id})`);
          return false;
        }
        return true;
      });
    } catch (e) {
      return [];
    }
  });

  const [defaultElvesOverrides, setDefaultElvesOverrides] = useState<Record<string, Elf>>(() => {
    const stored = localStorage.getItem("seer_default_elves_overrides");
    if (!stored) return {};
    try {
      const parsed = JSON.parse(stored) as Record<string, Elf>;
      const next: Record<string, Elf> = {};
      Object.entries(parsed).forEach(([key, elf]) => {
        const nextKey = ELF_ID_MAPPING[key] || key;
        const nextId = elf.id ? (ELF_ID_MAPPING[elf.id] || elf.id) : undefined;
        next[nextKey] = { ...elf, id: nextId };
      });
      return next;
    } catch (e) {
      return {};
    }
  });

  // 相容舊版的隱藏清單；所有目錄入口都套用，避免新版與舊版數量不同。
  const [legacyDeletedIds] = useState<string[]>(() => {
    try { const value = JSON.parse(localStorage.getItem('seer_deleted_elves') || '[]'); return Array.isArray(value) ? value.filter(v=>typeof v==='string') : []; } catch { return []; }
  });
  const [deletedElves, setDeletedElves] = useState<Elf[]>([]);

  // 預設清單在掛載後才補入匯入精靈時（正常流程由 main.tsx 在首次繪製前載入完成）重算 allElves。
  const [defaultElvesRevision, setDefaultElvesRevision] = useState(getDefaultElvesRevision);
  useEffect(() => {
    const unsubscribe = subscribeDefaultElves(() => setDefaultElvesRevision(getDefaultElvesRevision()));
    setDefaultElvesRevision(getDefaultElvesRevision());
    return unsubscribe;
  }, []);

  // One-time team and preset migrations
  useEffect(() => {
    try {
      // 1. Last used team
      const lastUsed = localStorage.getItem("seer_last_used_p1_team");
      if (lastUsed) {
        const parsed = JSON.parse(lastUsed);
        let changed = false;
        if (parsed) {
          if (parsed.team && Array.isArray(parsed.team)) {
            const nextTeam = migrateTeamArray(parsed.team);
            if (JSON.stringify(nextTeam) !== JSON.stringify(parsed.team)) {
              parsed.team = nextTeam;
              changed = true;
            }
          }
          if (parsed.starterId && ELF_ID_MAPPING[parsed.starterId]) {
            parsed.starterId = ELF_ID_MAPPING[parsed.starterId];
            changed = true;
          }
          if (changed) {
            localStorage.setItem("seer_last_used_p1_team", JSON.stringify(slimTeamRecord(parsed)));
          }
        }
      }

      // 2. Presets P1
      const presetsP1 = localStorage.getItem("seer_p1_backpack_presets");
      if (presetsP1) {
        const parsed = JSON.parse(presetsP1);
        let changed = false;
        if (parsed) {
          for (const key in parsed) {
            if (parsed[key]) {
              if (parsed[key].team && Array.isArray(parsed[key].team)) {
                const nextTeam = migrateTeamArray(parsed[key].team);
                if (JSON.stringify(nextTeam) !== JSON.stringify(parsed[key].team)) {
                  parsed[key].team = nextTeam;
                  changed = true;
                }
              }
              if (parsed[key].starterId && ELF_ID_MAPPING[parsed[key].starterId]) {
                parsed[key].starterId = ELF_ID_MAPPING[parsed[key].starterId];
                changed = true;
              }
            }
          }
          if (changed) {
            localStorage.setItem("seer_p1_backpack_presets", JSON.stringify(slimTeamPresets(parsed)));
          }
        }
      }

      // 3. Presets P2
      const presetsP2 = localStorage.getItem("seer_p2_backpack_presets");
      if (presetsP2) {
        const parsed = JSON.parse(presetsP2);
        let changed = false;
        if (parsed) {
          for (const key in parsed) {
            if (parsed[key]) {
              if (parsed[key].team && Array.isArray(parsed[key].team)) {
                const nextTeam = migrateTeamArray(parsed[key].team);
                if (JSON.stringify(nextTeam) !== JSON.stringify(parsed[key].team)) {
                  parsed[key].team = nextTeam;
                  changed = true;
                }
              }
              if (parsed[key].starterId && ELF_ID_MAPPING[parsed[key].starterId]) {
                parsed[key].starterId = ELF_ID_MAPPING[parsed[key].starterId];
                changed = true;
              }
            }
          }
          if (changed) {
            localStorage.setItem("seer_p2_backpack_presets", JSON.stringify(slimTeamPresets(parsed)));
          }
        }
      }
    } catch (e) {
      console.error("ID migration failed:", e);
    }
    // 2026-11-14 存檔瘦身：既有陣容紀錄一次性去除可重建的重資料（逐 key，失敗不影響其他）。
    for (const [key, slim] of [["seer_last_used_p1_team", slimTeamRecord], ["seer_last_used_p2_team", slimTeamRecord], ["seer_p1_backpack_presets", slimTeamPresets], ["seer_p2_backpack_presets", slimTeamPresets]] as const) {
      try {
        const raw = localStorage.getItem(key); if (!raw) continue;
        const next = JSON.stringify((slim as (v: any) => any)(JSON.parse(raw)));
        if (next.length < raw.length) localStorage.setItem(key, next);
      } catch { /* 單一 key 失敗略過 */ }
    }
  }, []);

  // 資料遷移：同步預設精靈的身高、體重、性別到現有的自訂精靈與覆蓋資料中
  useEffect(() => {
    let changed = false;

    // 1. 同步自訂精靈
    const nextCustomElves = customElves.map(elf => {
      let name = elf.name;

      // 正規化名稱以便匹配 (處理 . 與 · 與 ・ 的差異)
      const normalize = (s: string) => s.replace(/[·.・]/g, '');
      const normalizedName = normalize(name);

      // 尋找對應的預設精靈
      const globalMatch = GLOBAL_ELVES.find(ge => 
        normalize(ge.name) === normalizedName || 
        (ge.id === elf.id && !elf.id?.startsWith('custom_'))
      );
      
      if (globalMatch) {
        const needsUpdate = name !== elf.name || 
                           (!elf.height && globalMatch.height) || 
                           (!elf.weight && globalMatch.weight) || 
                           (!elf.gender && globalMatch.gender);
        
        if (needsUpdate) {
          changed = true;
          return {
            ...elf,
            name: (name === elf.name && globalMatch.name !== name) ? globalMatch.name : name,
            height: elf.height || globalMatch.height,
            weight: elf.weight || globalMatch.weight,
            gender: elf.gender || globalMatch.gender,
          };
        }
      }
      return name !== elf.name ? { ...elf, name } : elf;
    });

    // 2. 同步覆蓋資料
    const nextOverrides = { ...defaultElvesOverrides };
    Object.keys(nextOverrides).forEach(id => {
      const override = nextOverrides[id];
      const globalMatch = GLOBAL_ELVES.find(ge => ge.id === id);
      if (globalMatch) {
        // 同步名稱格式 (處理點號)
        if (globalMatch.name !== override.name && override.name.replace(/[·.]/g, '') === globalMatch.name.replace(/[·.]/g, '')) {
          override.name = globalMatch.name;
          changed = true;
        }
        if ((!override.height && globalMatch.height) || 
            (!override.weight && globalMatch.weight) || 
            (!override.gender && globalMatch.gender)) {
          nextOverrides[id] = {
            ...override,
            height: override.height || globalMatch.height,
            weight: override.weight || globalMatch.weight,
            gender: override.gender || globalMatch.gender,
          };
          changed = true;
        }
      }
    });

    if (changed) {
      setCustomElves(nextCustomElves);
      setDefaultElvesOverrides(nextOverrides);
    }
  }, []); // 僅在初次載入時執行一次

  const saveStorageItem = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // 若曾留有舊一次性備份鍵，先清掉再重試一次，避免不必要地爆配額。
      for (let i = localStorage.length - 1; i >= 0; i--) {
        const k = localStorage.key(i);
        if (k && (k.startsWith("seer_before_builtin_kit_repair_") || k.startsWith("seer_before_desktop_restore_"))) {
          try { localStorage.removeItem(k); } catch { /* 略過 */ }
        }
      }
      try { localStorage.setItem(key, value); } catch (error) { console.warn(`[存檔] 無法寫入 ${key}（儲存空間不足）`, error); }
    }
  };

  useEffect(() => {
    saveStorageItem("seer_custom_elves", JSON.stringify(customElves));
  }, [customElves]);

  useEffect(() => {
    saveStorageItem("seer_default_elves_overrides", JSON.stringify(compactBuiltinOverrides(defaultElvesOverrides, GLOBAL_ELVES)));
  }, [defaultElvesOverrides]);

  const allElves = React.useMemo(() => {
    // 優先使用自訂精靈數據 (customElves)，其後才是系統預設精靈 (GLOBAL_ELVES)，並且套用 override
    const overriddenGlobalElves = GLOBAL_ELVES.map(elf => {
      const override = defaultElvesOverrides[elf.id!];
      return syncOtherworldReyDescriptions(override ? normalizeStoredElfStats(applySavedSkillCorrections({ ...elf, ...override },GLOBAL_ELVES)) : elf);
    });
    const combined = [...customElves.map(elf => withDefaultResistances(syncOtherworldReyDescriptions(normalizeStoredElfStats(applySavedSkillCorrections(elf,GLOBAL_ELVES))))), ...overriddenGlobalElves];
    const uniqueMap = new Map();
    combined.forEach(elf => {
      const key = elf.id || elf.name; // id優先，只有真的沒有id時才退回用名字
      if (!uniqueMap.has(key)) {
        uniqueMap.set(key, elf);
      }
    });
    return resolveElfCatalog(Array.from(uniqueMap.values()), GLOBAL_ELVES, legacyDeletedIds);
  }, [customElves, defaultElvesOverrides, defaultElvesRevision, legacyDeletedIds]);

  const addCustomElf = (elf: Elf) => {
    setCustomElves(prev => [...prev, normalizeElfStats({ ...elf, id: `custom_${Date.now()}` })]);
  };

  const updateElf = (updated: Elf, oldId?: string) => {
    const lookupId = oldId || updated.id;
    const nextId = updated.id ? (ELF_ID_MAPPING[updated.id] || updated.id) : undefined;
    const finalElf = normalizeElfStats(nextId !== updated.id ? { ...updated, id: nextId } : updated);

    if (lookupId?.startsWith("custom_")) {
      setCustomElves(prev => {
        const exists = prev.some(e => e.id === lookupId);
        if (exists) {
          return prev.map(e => e.id === lookupId ? finalElf : e);
        } else {
          return [...prev, finalElf];
        }
      });
    } else if (lookupId) {
      setDefaultElvesOverrides(prev => {
        const nextOverrides = { ...prev };
        if (oldId && oldId !== finalElf.id) {
          delete nextOverrides[oldId];
        }
        nextOverrides[finalElf.id!] = finalElf;
        return nextOverrides;
      });
    }
  };

  const deleteCustomElf = (id: string) => {
    const elf = customElves.find(e => e.id === id);
    if (elf) {
      setDeletedElves(prev => [...prev, elf]);
      setCustomElves(prev => prev.filter(e => e.id !== id));
    }
  };

  const restoreDeletedElves = () => {
    setCustomElves(prev => [...prev, ...deletedElves]);
    setDeletedElves([]);
  };

  const clearLocalCache = () => {
    localStorage.removeItem("seer_custom_elves");
    localStorage.removeItem("seer_default_elves_overrides");
    setCustomElves([]);
    setDefaultElvesOverrides({});
  };

  const forceReloadData = () => {
    const stored = localStorage.getItem("seer_custom_elves");
    let nextCustom: Elf[] = [];
    if (stored) {
      try {
        const parsed = JSON.parse(stored) as Elf[];
        const migrated = parsed.map(elf => {
          let updatedElf = { ...elf };
          if (elf.id && ELF_ID_MAPPING[elf.id]) {
            updatedElf.id = ELF_ID_MAPPING[elf.id];
          }
          if (updatedElf.inscriptions) {
            updatedElf.inscriptions = updatedElf.inscriptions.map(insc => {
              if (insc && insc.id === "wuxu_qianghua") {
                return { ...insc, id: "liuren_qianghua" };
              }
              return insc;
            });
          }
          return updatedElf;
        });

        nextCustom = migrated.filter(elf => {
          if (elf.id && elf.id.startsWith("custom_")) {
            return true;
          }
          const systemElf = GLOBAL_ELVES.find(ge => ge.id === elf.id);
          if (!systemElf) return true;

          const hasCustomSkills = JSON.stringify(elf.skills) !== JSON.stringify(systemElf.skills);
          const hasCustomInsc = JSON.stringify(elf.inscriptions) !== JSON.stringify(systemElf.inscriptions);
          const hasCustomStats = JSON.stringify(elf.baseStats) !== JSON.stringify(systemElf.baseStats);

          const isIdentical = !hasCustomSkills && !hasCustomInsc && !hasCustomStats;
          return !isIdentical;
        });
      } catch (e) {
        nextCustom = [];
      }
    }
    setCustomElves(nextCustom);

    const storedOverrides = localStorage.getItem("seer_default_elves_overrides");
    let nextOverrides: Record<string, Elf> = {};
    if (storedOverrides) {
      try {
        const parsed = JSON.parse(storedOverrides) as Record<string, Elf>;
        Object.entries(parsed).forEach(([key, elf]) => {
          const nextKey = ELF_ID_MAPPING[key] || key;
          const nextId = elf.id ? (ELF_ID_MAPPING[elf.id] || elf.id) : undefined;
          nextOverrides[nextKey] = { ...elf, id: nextId };
        });
      } catch (e) {
        nextOverrides = {};
      }
    }
    setDefaultElvesOverrides(nextOverrides);
  };

  return (
    <GameDataContext.Provider value={{
      allElves,
      customElves,
      addCustomElf,
      updateElf,
      deleteCustomElf,
      restoreDeletedElves,
      deletedCount: deletedElves.length,
      clearLocalCache,
      forceReloadData
    }}>
      {children}
    </GameDataContext.Provider>
  );
};

export const useGameData = () => {
  const context = useContext(GameDataContext);
  if (!context) throw new Error("useGameData must be used within GameDataProvider");
  return context;
};
