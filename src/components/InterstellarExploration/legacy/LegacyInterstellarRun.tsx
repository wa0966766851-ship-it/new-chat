import React, { useState, useEffect, useMemo, useRef } from "react";
import { loadRun, saveRun, prepareBattle, settleStoredBattle, consumePotion, moveRun, newRunId, recruitRun, isFuelStranded, rescueRun,acknowledgeBattleResult } from "../../../modes/interstellar/legacy/runState";
import { clampLevel, sanitizeBans, voyagePool, voyageStart, voyageEnemyStats, voyageTraits, withVoyageTraits, voyageEnemyPool, voyageEnemyLevel } from "../../../modes/interstellar/legacy/voyageSetup";
import {usePageBack} from '../../../shell/pageBack';
import { generateLayerMap,nodeTravelCost } from "../../../modes/interstellar/legacy/map";
import { buildExplorationSnapshot,snapshotRunMember } from "../../../modes/interstellar/legacy/battleSnapshot";
import { markLegacyBattleReturn } from "../../../modes/interstellar/legacy/meta";
import { Elf } from "../../../types";
import VoyageRunHeader from "./VoyageRunHeader";
import VoyageBag from "./VoyageBag";
import BeanIcon from "./BeanIcon";
import VoyageRecruit from "./VoyageRecruit";
import VoyageEquipmentDialog from "./VoyageEquipmentDialog";
import {changeRunEquipment,moveRunMember,setRunStarter,restoreExpeditionMember,legacyRecruitPrice,canRecruitWith,legacyGrade,advanceRunMember,canAdvance,memberLevel,ADVANCE_STEP,type RecruitPayment} from "../../../modes/interstellar/legacy/management";
import { isAliveBySurvivalRule } from "../../../battle/survivalRules";

import { ElfAvatar, TypeIcon } from "../../SeerImages";
import { TitleDefinition } from "../../../data/titles";
import { SuitDefinition } from "../../../data/suitsAndEyewears";
import {
  Rocket, Diamond, Zap, Coins, Map as MapIcon, ShieldAlert,
  Tent, Sparkles, Building2, Skull, ChevronRight, ArrowRight,
  Shield, Trophy, FlaskConical, Settings, RefreshCw, Package, X, Heart, Sword, Info, Star, ChevronDown, Check, Users, Search
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { SUIT_CATALOG } from "../../../data/suitsAndEyewears";
import { TITLE_CATALOG } from "../../../data/titles";
import { INTERSTELLAR_COLLECTIBLES, DIFFICULTY_MODIFIERS, Collectible } from "../../../data/interstellarData";

interface InterstellarRunProps {
  allElves: Elf[];
  startingDiamonds: number;
  initialEquipType: "suit" | "title";
  initialEquipId: string;
  selectedModifiers: string[];
  /** 航道等級 0–10（敵方／首領數值、經驗倍率）。 */
  voyageLevel?: number;
  /** 禁用精靈本體編號：從招募池與敵方池移除。 */
  bans?: string[];
  /** 開局自選的隊伍（精靈本體編號）；空的話開局直接打開招募。 */
  startTeam?: string[];
  onEndRun: (layer: number, earnedExp: number) => void;
  onStartBattle: (p1: Elf[], p2: Elf[], mode: any, options?: any) => void;
  /** 暫離：保留進度回到模式選擇（仿 v2 InterstellarRun）。 */
  onLeave?: () => void;
}

type NodeStatus = "unvisited" | "current" | "occupied";
type NodeType = "combat" | "elite" | "boss" | "event_chance" | "event_destiny" | "shop" | "bank" | "heal" | "growth";

interface MapNode {
  id: string;
  type: NodeType;
  status: NodeStatus;
  name: string;
  x: number; // 0-100 percentage
  y: number; // 0-100 percentage
  connections: string[];
  occupied?: boolean;
}

interface LayerData {
  id: number;
  name: string;
  nodes: MapNode[];
}

export default function InterstellarRun({
  allElves: allElvesRaw,
  startingDiamonds,
  initialEquipType,
  initialEquipId,
  selectedModifiers: initialModifiers,
  onEndRun,
  onStartBattle,
  onLeave,
  voyageLevel: initialLevel = 0,
  bans: initialBans = [],
  startTeam = []
}: InterstellarRunProps) {
  const [savedRun] = useState(() => loadRun(localStorage));
  const runId = useRef(savedRun?.runId || newRunId());
  const revision = useRef(savedRun?.revision || 0);
  const getSavedRunValue = <T,>(key: string, defaultValue: T): T => savedRun?.[key] ?? defaultValue;
  const [selectedModifiers] = useState<string[]>(() => getSavedRunValue('selectedModifiers', initialModifiers));
  const [voyageLevel] = useState<number>(() => clampLevel(getSavedRunValue('voyageLevel', initialLevel)));
  const [bans] = useState<string[]>(() => sanitizeBans(getSavedRunValue('bans', initialBans), voyageLevel));
  const allElves = useMemo(() => voyagePool(allElvesRaw, bans), [allElvesRaw, bans]);
  const start = voyageStart(voyageLevel, startingDiamonds);
  const [piratePrincipal, setPiratePrincipal] = useState(() => getSavedRunValue('piratePrincipal', 0));
  const movementLock = useRef(false);
  // Run States with Sync Initialization
  const [diamonds, setDiamonds] = useState(() => getSavedRunValue("diamonds", startingDiamonds));
  const [fuel, setFuel] = useState(() => getSavedRunValue("fuel", start.fuel));
  const [maxFuel] = useState(10);
  const [saerBeans, setSaerBeans] = useState(() => getSavedRunValue("saerBeans", start.beans));
  const [bankBalance, setBankBalance] = useState(() => getSavedRunValue("bankBalance", 0));
  const [currentLayer, setCurrentLayer] = useState(() => getSavedRunValue("currentLayer", 1));
  const [equipType, setEquipType] = useState<"suit" | "title">(() => getSavedRunValue("equipType", initialEquipType));
  const [equipId, setEquipId] = useState(() => getSavedRunValue("equipId", initialEquipId));
  const [potionUsage, setPotionUsage] = useState(() => getSavedRunValue("potionUsage", 0));
  const [maxPotionUsage, setMaxPotionUsage] = useState(() => getSavedRunValue("maxPotionUsage", 5));
  const effectiveMaxPotionUsage = selectedModifiers.includes("no_potions") ? Math.max(0,maxPotionUsage-3) : maxPotionUsage;
  const [hasSpecialEquip, setHasSpecialEquip] = useState(() => getSavedRunValue("hasSpecialEquip", false));
  const [earnedExp, setEarnedExp] = useState(() => getSavedRunValue("earnedExp", 0));
  const [runElves, setRunElves] = useState<Elf[]>(() => getSavedRunValue("runElves", []));
  const [warehouse,setWarehouse]=useState<Elf[]>(()=>getSavedRunValue("warehouse",[]));
  const [recruitOffer,setRecruitOffer]=useState<any>(()=>getSavedRunValue("recruitOffer",null));
  const [chronicle,setChronicle]=useState<string[]>(()=>getSavedRunValue("chronicle",[]));
  const [collectibles, setCollectibles] = useState<Collectible[]>(() => getSavedRunValue<any[]>("collectibles", []).map(c => INTERSTELLAR_COLLECTIBLES.find(x => x.id === c.id)).filter(Boolean) as Collectible[]);
  const [vouchers, setVouchers] = useState<{ C: number; B: number; A: number; S: number }>(() =>
    getSavedRunValue("vouchers", { C: 1, B: 0, A: 0, S: 0 })
  );
  const [shopDiscountRate, setShopDiscountRate] = useState(() => getSavedRunValue("shopDiscountRate", 0));
  const [healBonusRate, setHealBonusRate] = useState(() => getSavedRunValue("healBonusRate", 0));
  const [bankRateBonus, setBankRateBonus] = useState(() => getSavedRunValue("bankRateBonus", 0));

  const [layers, setLayers] = useState<LayerData[]>(() => {
    const savedLayers = getSavedRunValue<LayerData[] | null>("layers", null);
    if (savedLayers) return savedLayers;
    return [
      { id: 1, name: "起源星雲", nodes: generateLayerMap(1) }
    ];
  });

  const currentLayerData = useMemo(() => layers.find(l => l.id === currentLayer), [layers, currentLayer]);
  const currentNode = useMemo(() => {
    if (!currentLayerData) return undefined;
    const found = currentLayerData.nodes.find(n => n.status === "current");
    if (found) return found;
    const startNode = currentLayerData.nodes.find(n => n.id.endsWith("-start"));
    return startNode || currentLayerData.nodes[0];
  }, [currentLayerData]);

  const [showBackpack, setShowBackpack] = useState(false);
  const [lastBattleResult, setLastBattleResult] = useState<any>(() => getSavedRunValue("lastBattleResult", null));
  const [pendingBattle,setPendingBattle]=useState<any>(()=>savedRun?.pendingBattle??null);

  const getStatsTotal = (stats: any) =>
    (stats.hp || 0) + (stats.atk || 0) + (stats.def || 0) + (stats.spatk || 0) + (stats.spdef || 0) + (stats.speed || 0);

  // Action States
  const [activeAction, setActiveAction] = useState<"combat" | "shop" | "recruit" | "event" | "bank" | "growth" | null>(null);
  const [actionOutcome, setActionOutcome] = useState<string | null>(null);

  // Bank System States
  const [bankType, setBankType] = useState<"kiske" | "merchant" | "pirate">("kiske");
  const bankInterestRates = { kiske: 0.15, merchant: 0.40, pirate: 0.80 };

  // Growth System States
  const [selectedGrowthElfIdx, setSelectedGrowthElfIdx] = useState<number | null>(null);

  // Event System States
  const [currentEvent, setCurrentEvent] = useState<any>(null);
  const [currentEventType, setCurrentEventType] = useState<"chance" | "destiny" | null>(null);
  const returnToMap=()=>{
    if(lastBattleResult?.runOver){onEndRun(currentLayer,earnedExp);return;}
    const saved=acknowledgeBattleResult(localStorage,runId.current);
    if(saved){revision.current=saved.revision;setLastBattleResult(null);}
  };
  usePageBack(()=>{
    if(document.querySelector("[data-expedition-dialog][open]"))return false;
    if(lastBattleResult){returnToMap();return;}
    if(actionOutcome){setActionOutcome(null);return;}
    if(showBackpack){setShowBackpack(false);return;}
    if(showEquipSwitcher){setShowEquipSwitcher(false);return;}
    if(activeAction){setActiveAction(null);setActionOutcome(null);setSelectedGrowthElfIdx(null);return;}
    if(onLeave){onLeave();return;}
    return false;
  });

  // Chance (Opportunity) Events Pool
  const CHANCE_EVENTS = [
    {
      id: "dust_supply",
      title: "星塵物資箱 📦",
      desc: "漂流在太空中的軍用物資箱，外部合金結構依然完好。打開後可能獲得賽爾豆與能量補充。",
      options: [
        {
          text: "開啟物資箱 (獲得 200 賽爾豆)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any) => {
            setBeans((b: number) => b + 200);
            return "你獲得了 200 賽爾豆！";
          }
        }
      ]
    },
    {
      id: "recruit_signal",
      title: "流浪精靈信號 📡",
      desc: "雷達接收到微弱的生命特徵。似乎有一隻遊蕩在星雲深處的精靈在向我們發送求救呼籲。",
      options: [
        {
          text: "發送引導信號 (獲得 C級招募令 x1)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any) => {
            setVouchers((v: any) => ({ ...v, C: v.C + 1 }));
            return "引導信號發送完畢，一隻精靈在太空中留下了它的專屬座標！你獲得了 1 張 C級招募令。";
          }
        }
      ]
    },
    {
      id: "energy_pulse",
      title: "微型能量井 ⚡",
      desc: "前方發現一個充滿高能等離子的微型太空泉眼，重置波能有助於飛船引擎快速充能。",
      options: [
        {
          text: "補充航道燃料 (獲得 3 點燃料)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any) => {
            setFuel((f: number) => Math.min(10, f + 3));
            return "飛船主引擎充能成功，獲得了 3 點燃料！";
          }
        }
      ]
    },
    {
      id: "diamond_meteor",
      title: "晶化隕石群 💎",
      desc: "路過一片散發深藍螢光的太空隕石帶，這些富含超高純度能量的晶體極其罕見。",
      options: [
        {
          text: "派遣無人機進行開採 (獲得 1 顆鑽石)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any) => {
            setDiamonds((d: number) => d + 1);
            return "無人機開採完畢，獲得 1 顆璀璨的超能量鑽石！";
          }
        }
      ]
    },
    {
      id: "relic_fragment",
      title: "古代飛船遺跡 🛸",
      desc: "一艘千年前的先驅者探測船殘骸在小行星軌道上靜靜漂浮，部分核心組件依然完好。",
      options: [
        {
          text: "拆卸探測面板 (獲得 1 個隨機收藏品)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any) => {
            const rc = INTERSTELLAR_COLLECTIBLES[Math.floor(Math.random() * INTERSTELLAR_COLLECTIBLES.length)];
            setCollectibles((prev: any) => [...prev, rc]);
            return `遺跡核心安全解鎖！獲得收藏品：【${rc.name}】（${rc.description}）`;
          }
        }
      ]
    }
  ];

  // Destiny (Fate) Events Pool
  const DESTINY_EVENTS = [
    {
      id: "abyss_wager",
      title: "星淵賭局 🎲",
      desc: "一個雙眼閃爍螢光的太空遊商攔住了你的艦船：『來玩個簡單的運氣遊戲吧！下注 100 賽爾豆，若猜對重力極性，我加倍奉還！』",
      options: [
        {
          text: "參與下注 (50% 機率贏得 300 賽爾豆，50% 損失 100 賽爾豆)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any, beans: number) => {
            if (beans < 100) return "賽爾豆不足，無法參與下注！";
            const win = Math.random() < 0.5;
            if (win) {
              setBeans((b: number) => b + 200);
              return "運氣太棒了！你精準預測了重力極性，獲得了 300 賽爾豆！";
            } else {
              setBeans((b: number) => b - 100);
              return "預測失敗，重力逆流吞噬了下注金額，損失 100 賽爾豆。";
            }
          }
        },
        {
          text: "謝絕邀請 (安全離開)",
          action: () => "你謝絕了商人的邀請，安穩地離開了。"
        }
      ]
    },
    {
      id: "space_pirate_deal",
      title: "黑市海盜交易 ☠️",
      desc: "海盜商船發來一條私密加密頻段，他們急需物資。願意提供極其廉價的特種招募令，前提是你必須用相應資源交換。",
      options: [
        {
          text: "用 150 賽爾豆購買 B級招募令 x1",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any, beans: number) => {
            if (beans < 150) return "賽爾豆不足，交易取消！";
            setBeans((b: number) => b - 150);
            setVouchers((v: any) => ({ ...v, B: v.B + 1 }));
            return "黑市交易完成，你獲得了 1 張 B級招募令！";
          }
        },
        {
          text: "用 1 顆鑽石兌換 A級招募令 x1",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any, beans: number, diamonds: number) => {
            if (diamonds < 1) return "鑽石不足，交易取消！";
            setDiamonds((d: number) => d - 1);
            setVouchers((v: any) => ({ ...v, A: v.A + 1 }));
            return "兌換成功，你獲得了 1 張 A級招募令！";
          }
        },
        {
          text: "發動突襲，直接搶劫！ (觸發普通戰鬥)",
          isBattle: true
        }
      ]
    },
    {
      id: "time_warp",
      title: "時空畸變航道 🌀",
      desc: "前方的重力力場發生劇烈折疊。冒險加速穿過可以引導量子力學富集鑽石，但偏航將對飛船引擎造成巨大損傷。",
      options: [
        {
          text: "全速引擎穿越 (70% 獲得 2 顆鑽石，30% 損失 2 點燃料)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setDiamonds: any, setCollectibles: any) => {
            const win = Math.random() < 0.7;
            if (win) {
              setDiamonds((d: number) => d + 2);
              return "穿越成功！量子重力透鏡在護盾表面凝結出 2 顆超能鑽石！";
            } else {
              setFuel((f: number) => Math.max(0, f - 2));
              return "重力畸變引起劇烈偏航，副推進器超載，損失 2 點燃料。";
            }
          }
        },
        {
          text: "繞道慢行 (消耗 1 點燃料安全通過)",
          action: (setBeans: any, setVouchers: any, setFuel: any, setCollectibles: any) => {
            setFuel((f: number) => Math.max(0, f - 1));
            return "安全至上，你規劃了漫長但平穩的繞道航線，安全通過但消耗 1 點燃料。";
          }
        }
      ]
    }
  ];

  const getRunSnapshot = () => ({
    runId: runId.current, revision: revision.current, diamonds, fuel, maxFuel, saerBeans, bankBalance,
    currentLayer, equipType, equipId, potionUsage, maxPotionUsage, hasSpecialEquip, earnedExp,
    runElves,warehouse,recruitOffer,chronicle,layers, collectibles, vouchers, selectedModifiers, voyageLevel, bans, piratePrincipal,
    shopDiscountRate, healBonusRate, bankRateBonus, lastBattleResult,
    pendingBattle,
    lastSettledBattleId: loadRun(localStorage)?.lastSettledBattleId??savedRun?.lastSettledBattleId,
    runOver:lastBattleResult?.runOver||savedRun?.runOver,runResult:lastBattleResult?.runResult??savedRun?.runResult
  });
  useEffect(() => {
    if (loadRun(localStorage)?.pendingBattle) return;
    const saved = saveRun(localStorage, getRunSnapshot()); revision.current = saved.revision;
  }, [diamonds, fuel, saerBeans, bankBalance, currentLayer, equipType, equipId, potionUsage, maxPotionUsage, hasSpecialEquip, earnedExp, runElves,warehouse,recruitOffer,layers, collectibles, vouchers, shopDiscountRate, healBonusRate, bankRateBonus, lastBattleResult, piratePrincipal]);

  // 開局隊伍（2026-12-12）：不再隨機，使用出航前自選的隊伍；沒選就直接打開招募。
  useEffect(() => {
    if (runElves.length || warehouse.length || !allElves.length) return;
    const chosen = startTeam.map(id => allElvesRaw.find(e => String(e.id).split('__')[0] === id && !e.isExtra)).filter(Boolean) as Elf[];
    if (chosen.length) setRunElves(chosen.map((elf, i) => ({ ...buildExplorationSnapshot({ ...elf, level: 100 }, elf.baseStats), battleId: `player-${elf.id}-${Date.now()}-${i}` })));
    else setActiveAction("recruit");
  }, [allElves, runElves.length, warehouse.length]);

  // Determine Bank Type based on current node
  useEffect(() => {
    if (activeAction === "bank" && currentNode) {
      const hash = currentNode.id.split("-").reduce((acc, char) => acc + char.charCodeAt(0), 0);
      const types: ("kiske" | "merchant" | "pirate")[] = ["kiske", "merchant", "pirate"];
      setBankType(types[hash % 3]);
    }
  }, [activeAction, currentNode]);

  // Handle Event Rolling on opening event node
  useEffect(() => {
    if (activeAction === "event" && !currentEvent && currentNode) {
      if (currentNode.type === "event_chance") {
        const ev = CHANCE_EVENTS[Math.floor(Math.random() * CHANCE_EVENTS.length)];
        setCurrentEvent(ev);
        setCurrentEventType("chance");
      } else {
        const ev = DESTINY_EVENTS[Math.floor(Math.random() * DESTINY_EVENTS.length)];
        setCurrentEvent(ev);
        setCurrentEventType("destiny");
      }
    } else if (activeAction !== "event") {
      setCurrentEvent(null);
      setCurrentEventType(null);
    }
  }, [activeAction, currentNode]);

  const [showEquipSwitcher, setShowEquipSwitcher] = useState(false);

  const getLayerName = (l: number) => {
    const names = ["起源星雲", "寂靜深淵", "燃燒恆星帶", "混亂地平線", "虛空核心", "終焉之刻"];
    return names[l - 1] || "未知星域";
  };

  // Occupy the current node, marking it as occupied and setting the exploration narrative outcome
  const occupyCurrentNode = (outcomeText: string) => {
    if (!currentNode) return;
    setLayers(prev => prev.map(l => {
      if (l.id !== currentLayer) return l;
      return {
        ...l,
        nodes: l.nodes.map(n => {
          if (n.id === currentNode.id) {
            return { ...n, occupied: true };
          }
          return n;
        })
      };
    }));
    setActionOutcome(outcomeText);setChronicle(prev=>[outcomeText,...prev].slice(0,100));
  };

  // Handles movement to an adjacent connected node, costing 1 fuel
  const handleMoveToNode = (targetNodeId: string) => {
    if (movementLock.current) return;
    if(currentNode?.id===targetNodeId){handleEngage(currentNode);return;}
    const next = moveRun(getRunSnapshot(), targetNodeId);
    if (!next) { const target=currentLayerData?.nodes.find(n=>n.id===targetNodeId);const cost=currentNode&&target?nodeTravelCost(currentNode,target):null;setActionOutcome(cost!==null&&fuel<cost?`此航程需要 ${cost} 點燃料，目前剩餘 ${fuel} 點。請先補給，或選擇較近的目的地。`:'目前無法移動，請先完成戰鬥或確認結算。'); return; }
    movementLock.current = true;
    setActionOutcome(null);
    setLayers(next.layers); setFuel(next.fuel);setChronicle(next.chronicle??chronicle);
    const target = next.layers.find((l: any) => l.id === currentLayer).nodes.find((n: any) => n.id === targetNodeId);
    if(!(target.occupied||target.status==='occupied')||['shop','bank','heal'].includes(target.type))handleEngage(target);
    queueMicrotask(() => { movementLock.current = false; });
  };

  // Activates the interactive node interface based on current node type
  const handleEngage = (node: MapNode | unknown = currentNode) => {
    const target = (node && typeof node === "object" && "type" in node) ? node as MapNode : currentNode;
    if (!target) return;
    const type = target.type;
    if((target.occupied||target.status==='occupied')&&['combat','elite','boss','growth','event_chance','event_destiny'].includes(type)){
      setActionOutcome('此處已探索完成，可選擇地圖任一目的地，依直線距離消耗燃料移動。');return;
    }

    if (type === "combat" || type === "elite" || type === "boss") {
      setActiveAction("combat");
    } else if (type === "shop") {
      setActiveAction("shop");
    } else if (type === "bank") {
      setActiveAction("bank");
    } else if (type === "growth") {
      setActiveAction("growth");
    } else if (type === "heal") {
      setFuel(maxFuel);
      setRunElves(prev => prev.map(e=>restoreExpeditionMember(e,getRunSnapshot())));
      setWarehouse(prev=>prev.map(e=>restoreExpeditionMember(e,getRunSnapshot())));
      setChronicle(prev=>["補給站：出戰與倉庫的HP／PP及燃料已恢復。",...prev].slice(0,100));
      setLayers(prev => prev.map(l => ({...l,nodes:l.nodes.map(n=>n.id===target.id?{...n,occupied:true}:n)})));
      setActionOutcome("你成功降落於星際聯盟空間站，主推進器高能燃料已被注滿，全隊狀態已安全恢復！");
    } else if (type === "event_chance" || type === "event_destiny") {
      setActiveAction("event");
    }
  };

  const applyManagedRun=(next:any):boolean=>{
    if(!next)return false;const current=loadRun(localStorage);if(current&&(current.runId!==next.runId||current.revision>next.revision||current.pendingBattle||current.lastBattleResult||current.runOver))return false;
    const saved=saveRun(localStorage,next);revision.current=saved.revision;
    setRunElves(saved.runElves);setWarehouse(saved.warehouse??[]);setRecruitOffer(saved.recruitOffer??null);setChronicle(saved.chronicle??[]);setDiamonds(saved.diamonds);setVouchers(saved.vouchers);setSaerBeans(saved.saerBeans);setEquipType(saved.equipType);setEquipId(saved.equipId);return true;
  };
  const confirmRecruit=(elf:Elf,pay:RecruitPayment,_isTemp:boolean,destination:'team'|'warehouse',replaceIndex:number)=>{
    if(movementLock.current)return false;const run=getRunSnapshot();
    if(!allElves.some(e=>String(e.id)===String(elf.id))||!canRecruitWith(elf,pay))return false;
    const fresh=buildExplorationSnapshot({...elf,explorationVitals:false,battleId:newRunId()},elf.baseStats);
    const next=recruitRun(run,pay,fresh,legacyRecruitPrice(elf,selectedModifiers,pay),replaceIndex,destination);
    if(!applyManagedRun(next))return false;movementLock.current=true;queueMicrotask(()=>{movementLock.current=false;});
    setActiveAction(null);setActionOutcome('招募成功，'+elf.name+'已加入'+(destination==='warehouse'?'倉庫':'出戰隊伍')+'。');return true;
  };

  // 燃料耗盡：沒有事可做、不在補給站、買不起燃料箱、也飛不到任何節點 → 探索失敗（見 runState.isFuelStranded）。
  useEffect(()=>{
    if(activeAction||movementLock.current)return;
    const run=getRunSnapshot();if(!isFuelStranded(run))return;
    const current=loadRun(localStorage);if(current&&(current.runId!==run.runId||current.revision>run.revision))return;
    const next=rescueRun(run),saved=saveRun(localStorage,next);revision.current=saved.revision;
    setChronicle(saved.chronicle??[]);setSaerBeans(saved.saerBeans);setFuel(saved.fuel);setLayers(saved.layers);
    if(saved.lastBattleResult)setLastBattleResult(saved.lastBattleResult);else setActionOutcome(saved.chronicle?.[0]??'燃料耗盡，已緊急拖航。');
  },[fuel,layers,saerBeans,pendingBattle,lastBattleResult,activeAction]);

  const launchStoredBattle=(saved:any)=>{
    const finalMaxPotions=effectiveMaxPotionUsage;
    const id = saved.pendingBattle.id; const owner = saved.runId;
    const teams = saved.pendingBattle.teams;
    if(!teams?.p1?.length||!teams?.p2?.length){setActionOutcome("戰鬥資料不完整，請先撤退解除待處理狀態。");return;}
    const options = {
      suit1:equipType === 'suit' ? equipId : undefined, title1:equipType === 'title' ? equipId : undefined,
      format:teams.p2.length === 1 ? 'solo_1v1' : 'normal_6v6', preparedTeams:true, specialMode:'interstellar',
      interstellarOptions:{runId:owner,battleId:id,potionUsage:saved.potionUsage,maxPotionUsage:finalMaxPotions,
          variant:'legacy',onPotionUse:()=>consumePotion(localStorage,owner,id,finalMaxPotions),
        onBattleEnd:(winner: string, team?: Elf[])=>settleStoredBattle(localStorage,owner,id,winner,team)
      }
    };
    setActiveAction(null);
    setPendingBattle(saved.pendingBattle);
    // 對戰返回標記：結束後由 v1 Hub 初始化讀取，直接進 in_run 顯示結算（仿 v2 ECLIPSE_RETURN）。
    markLegacyBattleReturn(localStorage);
    onStartBattle(teams.p1,teams.p2,'PVE',options);
  };
  const retreatPendingBattle=()=>{
    const saved=settleStoredBattle(localStorage,runId.current,pendingBattle.id,"exit",runElves);
    if(!saved)return;revision.current=saved.revision;setPendingBattle(null);setLastBattleResult(saved.lastBattleResult);setActiveAction(null);
  };

  // Initiate real battle by bundling team buffs, scaling enemies, and dispatching battle screen
  const startRealBattle = () => {
    const checkpoint=loadRun(localStorage);if(checkpoint?.pendingBattle){launchStoredBattle(checkpoint);return;}
    if (!currentNode || (currentNode.occupied && !piratePrincipal)) return;

    // Apply collectibles and custom avatar equipment buffs to player's runElves
    const boostedTeam = runElves.map(elf=>snapshotRunMember(getRunSnapshot(),elf));

    // Generate opponent team based on node complexity and current layer number
    let enemyTeam: Elf[] = [];
    const count = currentNode.type === "boss" ? 1 : currentNode.type === "elite" ? 3 : 1;

    // 2026-12-12：依命運之輪等級分池（跟著圖鑑同步），敵方等級一般 100／精英最高 115／首領 120。
    const pool = voyageEnemyPool(allElves, currentNode.type as 'combat' | 'elite' | 'boss', currentLayer);
    const enemyLevel = voyageEnemyLevel(currentNode.type as 'combat' | 'elite' | 'boss', currentLayer);

    // 2026-12-06 敵方數值：層數＋航道等級；首領另有倍率、體力下限與 BOSS 特性（voyageSetup）
    const kind = currentNode.type as 'combat' | 'elite' | 'boss';
    const playerTopHp = Math.max(0, ...runElves.map(e => e.baseStats?.hp || 0));
    const traitSeed = Math.floor(Math.random() * 2 ** 31);
    for (let i = 0; i < count; i++) {
      const e = pool[Math.floor(Math.random() * pool.length)];
      const scaledStats = voyageEnemyStats(e.baseStats, { kind, layer: currentLayer, level: voyageLevel, strongBoss: selectedModifiers.includes("strong_boss"), playerTopHp });
      const built = { ...buildExplorationSnapshot({ ...e, level: enemyLevel }, scaledStats), battleId: `enemy-${e.id}-${i}-${Date.now()}` };
      enemyTeam.push(withVoyageTraits(built, voyageTraits(kind, currentLayer, voyageLevel, traitSeed, currentNode.id, i)));
    }

    const finalMaxPotions = effectiveMaxPotionUsage;

    if (!boostedTeam.some(e => isAliveBySurvivalRule(e.currentHp,e.survivalRule))) { setActionOutcome('出戰隊伍沒有存活精靈，請先從倉庫換入存活成員，或前往補給站恢復。'); return; }
    const stored = loadRun(localStorage);
    const pending = stored?.pendingBattle ? stored : prepareBattle(getRunSnapshot(), newRunId(), Array.from({length:4},()=>Math.random()), {p1:boostedTeam,p2:enemyTeam});
    const saved = stored?.pendingBattle ? stored : saveRun(localStorage,pending);
    revision.current = saved.revision;
    launchStoredBattle(saved);
  };

  const handleChangeEquip=(type:'suit'|'title',id:string)=>{
    if(applyManagedRun(changeRunEquipment(getRunSnapshot(),type,id))){setShowEquipSwitcher(false);setActionOutcome('裝備已更換，支付100賽爾豆。HP與PP維持原狀。');}
  };

  const getEquipName = () => {
    if (equipType === "suit") return SUIT_CATALOG[equipId]?.name || "未知套裝";
    return TITLE_CATALOG[equipId]?.name || "未知稱號";
  };

  const getEquipBuff = () => {
    if (equipType === "suit") return "戰鬥中全屬性加成與套裝特效已激活";
    return "角色能力增強與稱號加成已激活";
  };

  if (!currentLayerData) return null;

  return (
    <div className="voyage-ui voyage-run" data-battle-theme="default" data-testid="voyage-run">
      <VoyageRunHeader team={runElves.map(e=>snapshotRunMember(getRunSnapshot(),e))} layer={currentLayer} name={currentLayerData.name} fuel={fuel} maxFuel={maxFuel} diamonds={diamonds} beans={saerBeans} count={runElves.length} equipment={getEquipName()} onBag={()=>setShowBackpack(true)} onEquipment={()=>setShowEquipSwitcher(true)} onLeave={onLeave} onEnd={()=>onEndRun(currentLayer,earnedExp)}/>

      {pendingBattle&&<section className="voyage-pending" role="status"><div><b>有一場待處理的戰鬥</b><p>繼續原戰鬥，或撤退解除待處理狀態後返回航道。</p></div><button className="bt-btn" data-testid="voyage-resume-battle" onClick={startRealBattle}>繼續戰鬥</button><button className="bt-btn" data-testid="voyage-retreat-pending" onClick={retreatPendingBattle}>撤退並返回地圖</button></section>}
      {/* Main Container: Map & Actions */}
      <div className="voyage-run-workspace">
        <AnimatePresence>
          {activeAction === "combat" && (
            <div data-voyage-overlay className="absolute inset-0 z-[60] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-red-950/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative bg-slate-900 border border-red-500/30 rounded-xl p-8 max-w-md w-full text-center shadow-2xl"
              >
                <div className="w-20 h-20 bg-red-500/20 rounded-full flex items-center justify-center mx-auto mb-6">
                  <ShieldAlert className="w-10 h-10 text-red-500" />
                </div>
                <h3 className="text-2xl font-black text-white mb-2">準備進入戰鬥</h3>
                <p className="text-slate-400 mb-8">偵測到敵對信號。這將是一場艱難的對決，確保你的精靈已準備就緒。</p>
                <div className="space-y-3">
                  <button
                    onClick={startRealBattle}
                    className="w-full py-4 bg-red-600 hover:bg-red-500 text-white font-black rounded-2xl shadow-lg shadow-red-600/20 transition-all"
                  >
                    發動攻擊
                  </button>
                  <button
                    onClick={() => setActiveAction(null)}
                    className="w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-2xl transition-all"
                  >
                    撤退
                  </button>
                </div>
              </motion.div>
            </div>
          )}


          {activeAction === "shop" && (
            <div data-voyage-overlay className="absolute inset-0 z-[60] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setActiveAction(null)}
                className="absolute inset-0 bg-slate-950/60 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative bg-slate-900 border border-amber-500/30 rounded-xl p-8 max-w-lg w-full flex flex-col max-h-[80vh] shadow-2xl"
              >
                <div className="flex items-center justify-between mb-8">
                  <h3 className="text-2xl font-black text-white flex items-center gap-2">
                    <Building2 className="w-6 h-6 text-amber-400" />
                    星際交易所
                  </h3>
                  <div className="flex items-center gap-2 text-yellow-400 bg-yellow-400/10 px-3 py-1.5 rounded-xl border border-yellow-400/20">
                    <BeanIcon size={16} />
                    <span className="font-bold">{saerBeans}</span>
                    <span className="text-xs text-slate-500">賽爾豆</span>
                  </div>
                </div>

                <div className="flex-grow overflow-y-auto space-y-3 pr-2 custom-scrollbar">
                  <ShopItem
                    name="高能燃料箱"
                    desc="補滿當前燃料，前行必備"
                    cost={100}
                    icon={<Zap className="w-5 h-5" />}
                    onBuy={() => {
                      if (saerBeans >= 100) {
                        setSaerBeans(s => s - 100);
                        setFuel(maxFuel);
                        occupyCurrentNode("高能燃料箱加注完成！飛船續航狀態全滿。");
                        setActiveAction(null);
                      }
                    }}
                  />
                  <ShopItem
                    name="A級招募令"
                    desc="獲得 1 張 A級招募令，召喚強力精靈"
                    cost={300}
                    icon={<Sparkles className="w-5 h-5" />}
                    onBuy={() => {
                      if (saerBeans >= 300) {
                        setSaerBeans(s => s - 300);
                        setVouchers(v => ({ ...v, A: v.A + 1 }));
                        occupyCurrentNode("購買 A 級招募令成功！已存儲至招募核心。");
                        setActiveAction(null);
                      }
                    }}
                  />
                  <ShopItem
                    name="核心能量鑽石 x1"
                    desc="獲得 1 顆能量鑽石，用於招募高級精靈"
                    cost={200}
                    icon={<Diamond className="w-5 h-5" />}
                    onBuy={() => {
                      if (saerBeans >= 200) {
                        setSaerBeans(s => s - 200);
                        setDiamonds(d => d + 1);
                        occupyCurrentNode("超純度能量鑽石充能完畢！已添加至金庫。");
                        setActiveAction(null);
                      }
                    }}
                  />
                  <ShopItem
                    name="戰略解毒藥劑包"
                    desc="解鎖最大藥劑使用次數上限 +2"
                    cost={150}
                    icon={<FlaskConical className="w-5 h-5" />}
                    onBuy={() => {
                      if (saerBeans >= 150) {
                        setSaerBeans(s => s - 150);
                        setMaxPotionUsage(m => m + 2);
                        occupyCurrentNode("戰術套裝藥劑配額解鎖成功！");
                        setActiveAction(null);
                      }
                    }}
                  />
                </div>

                <button
                  onClick={() => setActiveAction(null)}
                  className="mt-8 w-full py-4 bg-slate-800 hover:bg-slate-700 text-white font-black rounded-2xl transition-all"
                >
                  離開交易所
                </button>
              </motion.div>
            </div>
          )}

          {activeAction === "bank" && (
            <div data-voyage-overlay className="absolute inset-0 z-[60] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setActiveAction(null)}
                className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative bg-slate-900 border border-yellow-500/30 rounded-xl p-8 max-w-lg w-full flex flex-col shadow-2xl"
              >
                <div className="flex items-center justify-between mb-6">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-yellow-500/10 rounded-2xl flex items-center justify-center text-yellow-400">
                      <BeanIcon size={24} />
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-white">
                        {bankType === "kiske" ? "琪斯克宇宙分行" : bankType === "merchant" ? "黑市理財代理商" : "歐比海盜地下金庫"}
                      </h3>
                      <p className="text-slate-500 text-[9px] font-bold uppercase tracking-wider">Interstellar Asset Yield Pool</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] text-slate-500 block uppercase font-bold">當前利息收益率</span>
                    <span className="text-lg font-black text-green-400">+{(bankInterestRates[bankType] * 100 + bankRateBonus * 100).toFixed(0)}%</span>
                  </div>
                </div>

                {/* Bank Intro text */}
                <div className="p-4 bg-slate-950/60 rounded-2xl border border-white/5 text-xs text-slate-400 leading-relaxed mb-6">
                  {bankType === "kiske" && "琪斯克銀行是星際聯盟認證的老字號，本息 100% 安全保障。提款隨時提取，絕無手續費與爆雷風險。"}
                  {bankType === "merchant" && "黑市商人提供的超高收益。提款時有 10% 的可能爆雷（理財經理失聯跑路），屆時只能收回一半本金。"}
                  {bankType === "pirate" && "海盜開設的地下黑金庫，回報率高達 80%！但海盜無信，提款時有 25% 機率直接翻臉，將本金沒收或觸發戰鬥守衛你的存款。"}
                </div>

                <div className="grid grid-cols-2 gap-4 mb-6">
                  <div className="bg-slate-950 p-4 rounded-2xl border border-white/5 text-center">
                    <span className="text-[10px] text-slate-500 block font-bold">我的隨身現金</span>
                    <span className="text-lg font-black text-yellow-400 mt-1 block">{saerBeans} 豆</span>
                  </div>
                  <div className="bg-slate-950 p-4 rounded-2xl border border-yellow-500/10 text-center">
                    <span className="text-[10px] text-slate-500 block font-bold">已存儲本金</span>
                    <span className="text-lg font-black text-white mt-1 block">{bankBalance} 豆</span>
                  </div>
                </div>

                <div className="space-y-2 flex-grow">
                  <div className="flex gap-2">
                    <button
                      disabled={saerBeans < 100}
                      onClick={() => {
                        if (saerBeans >= 100) {
                          setSaerBeans(s => s - 100);
                          setBankBalance(b => b + 100);
                        }
                      }}
                      className="flex-grow py-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors"
                    >
                      存入 100 豆
                    </button>
                    <button
                      disabled={saerBeans < 500}
                      onClick={() => {
                        if (saerBeans >= 500) {
                          setSaerBeans(s => s - 500);
                          setBankBalance(b => b + 500);
                        }
                      }}
                      className="flex-grow py-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white font-bold rounded-xl text-xs transition-colors"
                    >
                      存入 500 豆
                    </button>
                  </div>

                  <button
                    disabled={bankBalance <= 0}
                    onClick={() => {
                      if (bankBalance <= 0) return;
                      const rate = bankInterestRates[bankType] + bankRateBonus;
                      const yieldAmount = Math.floor(bankBalance * (1 + rate));

                      if (bankType === "kiske") {
                        setSaerBeans(s => s + yieldAmount);
                        setBankBalance(0);
                        occupyCurrentNode(`存款提現成功！安全領回本金與利息共：${yieldAmount} 賽爾豆！`);
                        setActiveAction(null);
                      } else if (bankType === "merchant") {
                        const fail = Math.random() < 0.1;
                        if (fail) {
                          const cutAmount = Math.floor(bankBalance / 2);
                          setSaerBeans(s => s + cutAmount);
                          setBankBalance(0);
                          occupyCurrentNode(`不妙！黑市理財經理宣稱爆雷，公司已申請破產保護。只追回了一半本金共：${cutAmount} 賽爾豆。`);
                        } else {
                          setSaerBeans(s => s + yieldAmount);
                          setBankBalance(0);
                          occupyCurrentNode(`高風險高回報！理財成功提取！共獲得本息：${yieldAmount} 賽爾豆！`);
                        }
                        setActiveAction(null);
                      } else {
                        const ambush = Math.random() < 0.25;
                        if (ambush) {
                          setPiratePrincipal(bankBalance);
                          setBankBalance(0);
                          setActiveAction(null);
                          // Force a combat action with the bonus pirate defense
                          occupyCurrentNode("海盜翻臉了！『想拿走金子？先問問老子的艦砲吧！』本金已被扣留，海盜護衛已將你重重包圍！");
                          setActiveAction("combat");
                        } else {
                          setSaerBeans(s => s + yieldAmount);
                          setBankBalance(0);
                          occupyCurrentNode(`海盜破天荒地講了一次誠信！本息全額領回共：${yieldAmount} 賽爾豆！`);
                          setActiveAction(null);
                        }
                      }
                    }}
                    className="w-full py-3.5 bg-yellow-600 hover:bg-yellow-500 disabled:bg-slate-800 disabled:text-slate-600 text-white font-black rounded-xl text-xs transition-all shadow-lg shadow-yellow-600/20"
                  >
                    提領所有存款本息 (利息額外 +{(bankRateBonus*100).toFixed(0)}%)
                  </button>
                </div>

                <div className="flex gap-3 mt-6 pt-6 border-t border-white/5">
                  <button
                    onClick={() => {
                      // Mark node as occupied, granting a persistent bank interest bonus of +5%
                      setBankRateBonus(b => b + 0.05);
                      occupyCurrentNode("你選擇留下佔領該銀行據點。本次探險後續所有銀行的利息率永久增加 +5%！");
                      setActiveAction(null);
                    }}
                    className="flex-grow py-3 bg-indigo-600/20 hover:bg-indigo-600 text-indigo-400 hover:text-white font-bold rounded-xl text-xs transition-colors border border-indigo-500/20 text-center"
                  >
                    佔領據點 (+5% 利息加成)
                  </button>
                  <button
                    onClick={() => setActiveAction(null)}
                    className="px-6 py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl text-xs transition-colors"
                  >
                    關閉
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {activeAction === "growth" && (
            <div data-voyage-overlay className="absolute inset-0 z-[60] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => {
                  setSelectedGrowthElfIdx(null);
                  setActiveAction(null);
                }}
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-sm"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative bg-slate-900 border border-green-500/30 rounded-xl p-8 max-w-4xl w-full flex flex-col max-h-[85vh] shadow-2xl"
              >
                <div className="flex items-center justify-between mb-6 border-b border-white/5 pb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-green-500/10 rounded-2xl flex items-center justify-center text-green-400">
                      <FlaskConical className="w-6 h-6" />
                    </div>
                    <div>
                      <h3 className="text-xl font-black text-white">超新星基因成長艙</h3>
                      <p className="text-slate-500 text-[9px] font-bold uppercase tracking-wider">Supernova Genetic Recombination Bay</p>
                    </div>
                  </div>
                  <span className="text-xs bg-green-500/20 text-green-400 px-3 py-1 rounded-full border border-green-500/20 font-bold">基因改造</span>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 flex-grow overflow-y-auto lg:overflow-hidden custom-scrollbar pr-1">
                  {/* Left Column: Team Selection */}
                  <div className="flex flex-col lg:overflow-hidden max-h-[300px] lg:max-h-none">
                    <h4 className="text-sm font-black text-slate-400 mb-4 uppercase tracking-wider">選擇基因受體精靈</h4>
                    <div className="flex-grow overflow-y-auto space-y-3 pr-2 custom-scrollbar">
                      {runElves.map((elf, idx) => (
                        <div
                          key={idx}
                          onClick={() => setSelectedGrowthElfIdx(idx)}
                          className={`p-4 rounded-2xl flex items-center gap-4 transition-all cursor-pointer border ${
                            selectedGrowthElfIdx === idx
                              ? "bg-green-950/20 border-green-500 text-white"
                              : "bg-slate-950/40 border-white/5 hover:border-white/10 text-slate-300"
                          }`}
                        >
                          <div className="w-12 h-12 bg-slate-900 rounded-xl overflow-hidden flex items-center justify-center border border-white/10">
                            <ElfAvatar elf={elf} kind="head" className="w-full h-full object-cover" />
                          </div>
                          <div className="flex-grow">
                            <span className="font-bold block">{elf.name}</span>
                            <span className="text-[10px] text-slate-500 block">屬性：{elf.element} | 生命力：{elf.baseStats.hp}</span>
                          </div>
                          {selectedGrowthElfIdx === idx && (
                            <span className="text-xs text-green-400 font-bold">已選定</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Right Column: Gene Mutation Cards */}
                  <div className="flex flex-col lg:overflow-hidden">
                    {selectedGrowthElfIdx === null ? (
                      <div className="h-64 border-2 border-dashed border-white/5 rounded-3xl flex flex-col items-center justify-center text-slate-600 p-6 text-center">
                        <FlaskConical className="w-12 h-12 mb-3 opacity-10" />
                        <span className="text-sm font-bold opacity-50">請先在左側選定精靈</span>
                        <span className="text-[10px] uppercase tracking-wider mt-1 opacity-35">Select an recipient elf to mutates</span>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <h4 className="text-sm font-black text-slate-400 uppercase tracking-wider">選擇注入重組基因</h4>
                        {canAdvance(runElves[selectedGrowthElfIdx]) && <div
                          data-growth-advance
                          onClick={() => {
                            const name = runElves[selectedGrowthElfIdx!].name, lv = memberLevel(runElves[selectedGrowthElfIdx!]);
                            if (!applyManagedRun(advanceRunMember(getRunSnapshot(), { zone: 'team', index: selectedGrowthElfIdx! }, true))) { setActionOutcome('目前無法進階，請稍後再試。'); return; }
                            setSelectedGrowthElfIdx(null);
                            occupyCurrentNode(`進階突破！【${name}】Lv.${lv} → Lv.${lv + ADVANCE_STEP}，本局有效。`);
                            setActiveAction(null);
                          }}
                          className="p-4 bg-amber-950/30 hover:bg-amber-900/30 border border-amber-400/40 hover:border-amber-300 rounded-2xl cursor-pointer transition-all"
                        >
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="font-bold text-amber-200">進階突破</span>
                            <span className="text-[10px] bg-amber-500/20 text-amber-200 font-bold px-2 py-0.5 rounded">Lv.{memberLevel(runElves[selectedGrowthElfIdx])} → Lv.{memberLevel(runElves[selectedGrowthElfIdx]) + ADVANCE_STEP}・免費</span>
                          </div>
                          <p className="text-[10px] text-slate-400 leading-relaxed">本局內等級上限 120；全部能力依等級提升，傷害公式的等級係數也一起提高。</p>
                        </div>}

                        {[
                          { name: "力量突變基因 💪", bonus: "攻擊屬性額外永久 +40", statKey: "atk", amount: 40, desc: "大幅增強物理與特攻破壞力，使其每次打擊更具威脅。" },
                          { name: "生命重組基因 ❤️", bonus: "最大體力永久 +100", statKey: "hp", amount: 100, desc: "重組高能分子，大幅提升戰場耐打度與承傷能力。" },
                          { name: "敏捷反射基因 ⚡", bonus: "先手速度屬性永久 +30", statKey: "speed", amount: 30, desc: "注入神經反射刺激劑，使其更容易在戰鬥中搶佔先手權。" }
                        ].map((gene, idx) => (
                          <div
                            key={idx}
                            onClick={() => {
                              const nextElves = [...runElves];
                              const target = { ...nextElves[selectedGrowthElfIdx!] };
                              target.baseStats = {
                                ...target.baseStats,
                                [gene.statKey]: (target.baseStats[gene.statKey as keyof typeof target.baseStats] || 0) + gene.amount
                              };
                              nextElves[selectedGrowthElfIdx!] = target;
                              setRunElves(nextElves);
                              setSelectedGrowthElfIdx(null);
                              occupyCurrentNode(`重組完畢！成功為精靈夥伴【${target.name}】注入了【${gene.name}】，${gene.bonus}！`);
                              setActiveAction(null);
                            }}
                            className="p-4 bg-slate-950/60 hover:bg-green-950/10 border border-white/5 hover:border-green-500/30 rounded-2xl cursor-pointer transition-all group"
                          >
                            <div className="flex items-center justify-between mb-1.5">
                              <span className="font-bold text-slate-200 group-hover:text-green-400 transition-colors">{gene.name}</span>
                              <span className="text-[10px] bg-green-500/10 text-green-400 font-bold px-2 py-0.5 rounded">{gene.bonus}</span>
                            </div>
                            <p className="text-[10px] text-slate-500 leading-relaxed">{gene.desc}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex justify-between border-t border-white/5 pt-6 mt-6">
                  <button
                    onClick={() => {
                      // Occupy current node, and gain some bonus saer beans instead
                      setSaerBeans(s => s + 150);
                      occupyCurrentNode("你放棄了本次基因成長改造，超新星能量轉換為 150 賽爾豆安全回收！");
                      setSelectedGrowthElfIdx(null);
                      setActiveAction(null);
                    }}
                    className="py-3 px-6 bg-slate-800 hover:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs transition-colors text-center"
                  >
                    回收轉換成 150 賽爾豆
                  </button>
                  <button
                    onClick={() => {
                      setSelectedGrowthElfIdx(null);
                      setActiveAction(null);
                    }}
                    className="py-3 px-8 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl text-xs transition-colors text-center"
                  >
                    關閉
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {activeAction === "event" && currentEvent && (
            <div data-voyage-overlay className="absolute inset-0 z-[60] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="absolute inset-0 bg-slate-950/80 backdrop-blur-md"
              />
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="relative bg-slate-900 border border-emerald-500/30 rounded-xl p-10 max-w-xl w-full flex flex-col shadow-[0_0_50px_rgba(16,185,129,0.15)] overflow-hidden"
              >
                {/* Visual glow backdrop inside */}
                <div className="absolute -top-12 -left-12 w-44 h-44 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="mb-8 relative z-10">
                  <span className={`text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full border ${
                    currentEventType === "chance" ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" : "bg-purple-500/10 text-purple-400 border-purple-500/20"
                  }`}>
                    {currentEventType === "chance" ? "太空機會遭遇" : "星系命運抉擇"}
                  </span>
                  <h3 className="text-2xl font-black text-white mt-4">{currentEvent.title}</h3>
                  <p className="text-slate-400 text-sm mt-4 leading-relaxed font-medium bg-slate-950/40 p-5 rounded-2xl border border-white/5">
                    {currentEvent.desc}
                  </p>
                </div>

                <div className="space-y-3 relative z-10">
                  {currentEvent.options.map((option: any, index: number) => (
                    <button
                      key={index}
                      onClick={() => {
                        if (option.isBattle) {
                          setActiveAction(null);
                          startRealBattle();
                        } else {
                          const result = option.action(setSaerBeans, setVouchers, setFuel, setDiamonds, setCollectibles, saerBeans, diamonds);
                          occupyCurrentNode(result);
                          setActiveAction(null);
                        }
                      }}
                      className="w-full text-left p-4 bg-slate-950/60 hover:bg-indigo-900/10 border border-white/5 hover:border-indigo-500/40 text-slate-200 hover:text-white font-bold rounded-2xl text-xs transition-all flex items-center justify-between group"
                    >
                      <span>{option.text}</span>
                      <ArrowRight className="w-4 h-4 text-slate-600 group-hover:text-indigo-400 transition-colors" />
                    </button>
                  ))}
                </div>

                <div className="mt-8 flex justify-end relative z-10">
                  <button
                    onClick={() => setActiveAction(null)}
                    className="px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-400 font-bold rounded-xl text-xs transition-colors"
                  >
                    暫時關閉
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {actionOutcome && (
            <div data-voyage-overlay className="absolute inset-0 z-[70] flex items-center justify-center p-6">
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setActionOutcome(null)}
                className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]"
              />
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 20 }}
                className="relative bg-indigo-950 border border-indigo-400/30 rounded-3xl p-8 max-w-md w-full text-center shadow-2xl"
              >
                <div className="w-16 h-16 bg-indigo-400/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Sparkles className="w-8 h-8 text-indigo-400 animate-pulse" />
                </div>
                <h3 className="text-xl font-bold text-white mb-4">任務報告</h3>
                <p className="text-slate-200 mb-8 leading-relaxed font-medium">{actionOutcome}</p>
                <button
                  onClick={() => setActionOutcome(null)}
                  className="w-full py-3 bg-white text-indigo-900 font-black rounded-xl transition-all hover:bg-indigo-50"
                >
                  確認
                </button>
              </motion.div>
            </div>
          )}

          {showBackpack&&<VoyageBag run={getRunSnapshot()} snapshot={elf=>snapshotRunMember(getRunSnapshot(),elf)} onMove={(from,to)=>applyManagedRun(moveRunMember(getRunSnapshot(),from,to))} onStarter={index=>applyManagedRun(setRunStarter(getRunSnapshot(),index))} onRecruit={()=>{setShowBackpack(false);setActiveAction('recruit');}} onAdvance={loc=>applyManagedRun(advanceRunMember(getRunSnapshot(),loc))} onClose={()=>setShowBackpack(false)}/>}

          {lastBattleResult && (
            <div className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-slate-950/90 backdrop-blur-xl">
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="bg-slate-900 border border-white/10 rounded-[48px] w-full max-w-lg overflow-hidden shadow-[0_0_80px_rgba(0,0,0,0.6)] flex flex-col"
              >
                <div className={`p-14 text-center relative overflow-hidden ${lastBattleResult.isWin ? "bg-emerald-600/10" : "bg-red-600/10"}`}>
                  <div className={`w-28 h-28 mx-auto rounded-[36px] flex items-center justify-center mb-8 shadow-2xl relative z-10 ${
                    lastBattleResult.isWin ? "bg-emerald-500 text-white shadow-emerald-500/40" : "bg-red-500 text-white shadow-red-500/40"
                  }`}>
                    {lastBattleResult.isWin ? <Trophy className="w-14 h-14" /> : <Skull className="w-14 h-14" />}
                  </div>
                  <h3 className="text-4xl font-black text-white mb-2 relative z-10">
                    {lastBattleResult.isWin ? "戰鬥勝利！" : lastBattleResult.outcome === "fuel_out" ? "燃料耗盡" : lastBattleResult.outcome === "exit" ? "已退出戰鬥" : lastBattleResult.outcome === "draw" ? "戰鬥平手" : "戰鬥失敗"}
                  </h3>
                  <p className="text-slate-500 text-xs font-bold uppercase tracking-[0.2em] relative z-10">Sector Mission Complete</p>

                  {/* Decorative Background Icon */}
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 opacity-[0.03]">
                    {lastBattleResult.isWin ? <Trophy className="w-64 h-64" /> : <Skull className="w-64 h-64" />}
                  </div>
                </div>

                <div className="p-12 space-y-8">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="p-5 bg-slate-950/80 rounded-3xl border border-white/5 flex flex-col items-center">
                      <div className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-2">獲得賽爾豆</div>
                      <div className="text-2xl font-black text-amber-400 flex items-center gap-2">
                        <BeanIcon size={24} /> +{lastBattleResult.beans + (lastBattleResult.recoveredPrincipal || 0)}
                      </div>
                    </div>
                    <div className="p-5 bg-slate-950/80 rounded-3xl border border-white/5 flex flex-col items-center">
                      <div className="text-[10px] text-slate-500 font-bold uppercase tracking-widest mb-2">獲得經驗</div>
                      <div className="text-2xl font-black text-blue-400 flex items-center gap-2">
                        <Star className="w-6 h-6" /> +{lastBattleResult.exp}
                      </div>
                    </div>
                  </div>

                  {lastBattleResult.collectible && (
                    <motion.div
                      initial={{ y: 20, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.3 }}
                      className="p-6 bg-gradient-to-br from-indigo-600/30 to-blue-600/10 rounded-xl border border-indigo-500/30 shadow-lg"
                    >
                      <div className="text-[10px] text-indigo-300 font-black uppercase tracking-widest mb-4 flex items-center gap-2">
                        <Sparkles className="w-4 h-4" /> 獲得特種裝備！
                      </div>
                      <div className="flex items-center gap-5">
                        <div className="w-16 h-16 bg-gradient-to-br from-indigo-500 to-blue-600 rounded-2xl flex items-center justify-center text-white shadow-xl">
                          <Package className="w-10 h-10" />
                        </div>
                        <div>
                          <div className="text-xl font-black text-white mb-1">{lastBattleResult.collectible.name}</div>
                          <div className="text-xs text-indigo-300 leading-relaxed">{lastBattleResult.collectible.description}</div>
                        </div>
                      </div>
                    </motion.div>
                  )}

                  <button
                    data-testid="legacy-result-to-map"
                    onClick={returnToMap}
                    className="w-full py-5 bg-white text-slate-900 font-black rounded-3xl shadow-2xl hover:bg-slate-100 transition-all active:scale-95 text-lg"
                  >
                    {lastBattleResult.runOver?'結束探索':'返回地圖'}
                  </button>
                </div>
              </motion.div>
            </div>
          )}

          {showEquipSwitcher&&<VoyageEquipmentDialog run={getRunSnapshot()} onChange={handleChangeEquip} onClose={()=>setShowEquipSwitcher(false)}/>}
        </AnimatePresence>
        {/* 招募視窗放在 AnimatePresence 外（2026-12-05 修正）：AnimatePresence 以 key 追蹤子元素，沒有 key 的招募視窗一掛上就被移除，所以以前按「招募精靈」看不到視窗。 */}
        {activeAction==='recruit'&&<VoyageRecruit run={getRunSnapshot()} pool={allElves} onRecruit={confirmRecruit} onClose={()=>setActiveAction(null)}/>}
        {/* Map View: Metro Map Implementation */}
        <div className="voyage-map-view" data-testid="voyage-map-view"><div className="voyage-map-heading"><h2>航線圖</h2><span>任選目的地 · 按直線距離消耗燃料</span></div>
          <div className="voyage-map-canvas">
            {/* Connection Lines (SVG) */}
            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible">
              <defs>
                <linearGradient id="lineGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#1e293b" />
                  <stop offset="50%" stopColor="#3b82f6" />
                  <stop offset="100%" stopColor="#1e293b" />
                </linearGradient>
              </defs>
              {currentLayerData.nodes.map(node => (
                node.connections.map(targetId => {
                  const target = currentLayerData.nodes.find(n => n.id === targetId);
                  if (!target) return null;
                  return (
                    <motion.line
                      key={`${node.id}-${targetId}`}
                      x1={`${node.x}%`}
                      y1={`${node.y}%`}
                      x2={`${target.x}%`}
                      y2={`${target.y}%`}
                      stroke="url(#lineGrad)"
                      strokeWidth="2"
                      strokeDasharray="4 4"
                      initial={{ pathLength: 0, opacity: 0 }}
                      animate={{ pathLength: 1, opacity: 0.3 }}
                      transition={{ duration: 1 }}
                    />
                  );
                })
              ))}
            </svg>

            {/* Nodes */}
            {currentLayerData.nodes.map((node) => {
              const isCurrent = node.status === "current";
              const isOccupied = node.occupied || node.status === "occupied";
              const travelCost=currentNode?nodeTravelCost(currentNode,node):null;
              const isAvailable = !isCurrent&&travelCost!==null;

              return (
                <div
                  key={node.id}
                  className="absolute"
                  style={{ left: `${node.x}%`, top: `${node.y}%`, transform: "translate(-50%, -50%)" }}
                >
                  <motion.div
                    className="relative group"
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    whileHover={isAvailable ? { scale: 1.15 } : {}}
                  >
                    {/* Tooltip：明確標示目前位置／可前往（含燃料）／不可前往 */}
                    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 px-3 py-1.5 bg-slate-900/90 backdrop-blur-md rounded-lg border border-white/10 text-[10px] font-bold text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none z-50 shadow-xl">
                      {node.name}
                      {isCurrent ? ' · 目前位置' : travelCost !== null ? ` · 可前往（${travelCost} 燃料）` : ' · 無法前往'}
                    </div>

                    {/* Node Circle：目前位置＝主題青實心＋脈動；可前往＝青色虛線框＋外圈提示；其餘＝暗色 */}
                    <button
                      data-testid={`legacy-node-${node.id}`}
                      data-node-state={isCurrent ? 'current' : isAvailable ? 'available' : isOccupied ? 'occupied' : 'locked'}
                      aria-label={`${node.name}${isCurrent?'（目前位置）':isAvailable?`（可前往，移動消耗${travelCost}燃料）`:'（目前無法前往）'}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      data-fuel-cost={travelCost??undefined}
                      disabled={!isAvailable && !isCurrent}
                      onClick={() => handleMoveToNode(node.id)}
                      className={`voyage-node w-12 h-12 rounded-2xl flex items-center justify-center border-2 transition-all duration-300 ${
                        isCurrent
                          ? 'voyage-node-current'
                          : isOccupied
                            ? 'voyage-node-visited'
                            : isAvailable
                              ? 'voyage-node-available cursor-pointer'
                              : 'voyage-node-locked cursor-default'
                      }`}
                    >
                      <div className={isCurrent ? '-rotate-45' : ''}>
                        {getNodeIcon(node.type, isCurrent || isAvailable)}
                      </div>
                    </button>

                    {/* 目前位置：外圈脈動光環 */}
                    {isCurrent && (
                      <div className="voyage-node-current-ring absolute inset-0 -z-10 rounded-2xl" aria-hidden />
                    )}
                    {/* 可前往：外圈虛線提示環 */}
                    {isAvailable && (
                      <div className="voyage-node-available-ring absolute -inset-1.5 -z-10 rounded-2xl" aria-hidden />
                    )}
                  </motion.div>
                </div>
              );
            })}
          </div>
          {/* 節點狀態圖例：說明「我在哪、能去哪、不能去哪」 */}
          <div className="voyage-legend" data-testid="voyage-map-legend" aria-label="航線圖圖例">
            <span><i className="lg-current" aria-hidden />目前位置</span>
            <span><i className="lg-available" aria-hidden />可前往（虛線環，hover 顯示燃料）</span>
            <span><i className="lg-visited" aria-hidden />已走過</span>
            <span><i className="lg-locked" aria-hidden />目前無法前往</span>
          </div>
        </div>

        {/* Right Action Panel */}
        <div className="voyage-node-panel" data-testid="voyage-node-panel">
          <div className="p-8 border-b border-white/5">
            <div className="flex items-center gap-3 mb-1">
              <div className="w-8 h-8 rounded-lg bg-blue-500/10 flex items-center justify-center text-blue-400">
                <Rocket className="w-4 h-4" />
              </div>
              <h2 className="text-xl font-black tracking-tight text-white">節點情報</h2>
            </div>
            <p className="text-xs text-slate-500 font-bold uppercase tracking-widest">CURRENT LOCATION</p>
          </div>

          <div className="flex-grow p-8 flex flex-col">
            <div className="flex-grow flex flex-col items-center justify-center text-center">
              {!currentNode ? (
                <p className="text-sm text-slate-500">無當前探險節點數據</p>
              ) : (
                <motion.div
                  key={currentNode.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="flex flex-col items-center"
                >
                  <div className={`w-24 h-24 rounded-3xl flex items-center justify-center mb-6 shadow-2xl ${
                    currentNode.type === "boss" ? "bg-red-500/10 text-red-500 border border-red-500/20" : "bg-blue-500/10 text-blue-400 border border-blue-500/20"
                  }`}>
                    {getNodeIcon(currentNode.type, true, true)}
                  </div>

                  <h3 className="text-2xl font-black text-white mb-2">{currentNode.name}</h3>
                  <div className="px-3 py-1 bg-white/5 rounded-full text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-6 border border-white/5">
                    Type: {currentNode.type.replace("_", " ")}
                  </div>

                  <p className="text-sm text-slate-400 leading-relaxed max-w-[240px] mb-8">
                    {getNodeDescription(currentNode.type)}
                  </p>

                  <div className="space-y-4 w-full">
                    <div className="grid grid-cols-2 gap-3 w-full">
                      <div className="p-3 bg-slate-950/50 rounded-xl border border-white/5">
                        <div className="text-[10px] text-slate-500 font-bold uppercase mb-1">Potion Limit</div>
                        <div className="flex items-center gap-1.5 text-slate-200">
                          <FlaskConical className="w-3.5 h-3.5 text-indigo-400" />
                          <span className="font-bold text-sm">{potionUsage}/{effectiveMaxPotionUsage}</span>
                        </div>
                      </div>
                      <div className="p-3 bg-slate-950/50 rounded-xl border border-white/5">
                        <div className="text-[10px] text-slate-500 font-bold uppercase mb-1">Hazard Level</div>
                        <div className="flex items-center gap-1.5 text-slate-200">
                          <ShieldAlert className="w-3.5 h-3.5 text-orange-400" />
                          <span className="font-bold text-sm">{currentLayer * 10}%</span>
                        </div>
                      </div>
                    </div>

                    <button
                      onClick={() => setActiveAction("recruit")}
                      className="bt-btn w-full flex items-center justify-center gap-2 mb-3 py-3"
                    >
                      <Diamond className="w-4 h-4" />
                      <span>招募精靈</span>
                    </button>

                    <button
                      data-testid="voyage-engage" onClick={() => handleEngage()}
                      className="voyage-primary w-full group overflow-hidden relative"
                    >
                      <span className="relative z-10">探索此處</span>
                      <ArrowRight className="w-5 h-5 relative z-10 group-hover:translate-x-1 transition-transform" />
                      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/10 to-transparent -translate-x-full group-hover:translate-x-full transition-transform duration-1000" />
                    </button>

                    {/* 可前往的目的地清單：列出每個可達節點與燃料消耗 */}
                    {(() => {
                      const options = currentNode
                        ? currentLayerData.nodes
                            .filter(n => n.id !== currentNode.id && !n.occupied && n.status !== 'occupied')
                            .map(n => ({ node: n, cost: nodeTravelCost(currentNode, n) }))
                            .filter(o => o.cost !== null)
                            .sort((a, b) => (a.cost as number) - (b.cost as number))
                        : [];
                      if (!options.length) return null;
                      return (
                        <div className="w-full mt-4" data-testid="voyage-destinations">
                          <div className="text-[10px] font-bold uppercase tracking-widest text-slate-500 mb-2">可前往（{options.length}）</div>
                          <div className="space-y-1.5">
                            {options.map(({ node, cost }) => {
                              const affordable = fuel >= (cost as number);
                              return (
                                <button key={node.id}
                                  data-testid={`voyage-destination-${node.id}`}
                                  disabled={!affordable}
                                  title={affordable ? `前往 ${node.name}，消耗 ${cost} 燃料` : `燃料不足（需要 ${cost}，目前 ${fuel}）`}
                                  onClick={() => handleMoveToNode(node.id)}
                                  className={`w-full flex items-center justify-between gap-2 px-3 py-2 bt-sub text-left ${affordable ? '' : 'opacity-45'}`}>
                                  <span className="truncate text-xs font-bold">{node.name}</span>
                                  <span className={`shrink-0 text-[11px] tabular-nums ${affordable ? 'bt-accent' : 'bt-muted'}`}>{cost} 燃料</span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </motion.div>
              )}
            </div>

            {/* Footer Notice */}
            <div className="mt-auto pt-6 border-t border-white/5">
              <div className="flex items-center gap-2 text-[10px] font-bold text-slate-600 uppercase tracking-widest">
                <Shield className="w-3 h-3" /> 已裝備 · {getEquipName()}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ShopItem({ name, desc, cost, icon, onBuy }: { name: string, desc: string, cost: number, icon: React.ReactNode, onBuy: () => void }) {
  return (
    <div className="p-4 bg-slate-950/50 border border-white/5 rounded-2xl flex items-center gap-4 hover:border-amber-500/30 transition-colors group">
      <div className="p-3 bg-amber-500/10 text-amber-400 rounded-xl group-hover:bg-amber-500/20 transition-colors">
        {icon}
      </div>
      <div className="flex-grow">
        <div className="font-bold text-slate-200">{name}</div>
        <div className="text-[10px] text-slate-500">{desc}</div>
      </div>
      <button
        onClick={onBuy}
        className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-white text-xs font-black rounded-xl transition-all active:scale-95"
      >
        {cost} 豆
      </button>
    </div>
  );
}

function StatItem({ icon, label, value, color }: { icon: React.ReactNode, label: string, value: number, color: string }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-1.5 opacity-70">
        {icon}
        <span className="text-[10px] font-bold uppercase tracking-tighter text-slate-400">{label}</span>
      </div>
      <span className={`font-black text-lg ${color}`}>{value}</span>
    </div>
  );
}

function getNodeIcon(type: NodeType, active: boolean, large: boolean = false) {
  const size = large ? "w-10 h-10" : "w-5 h-5";
  switch (type) {
    case "combat": return <Rocket className={`${size} ${active ? "text-blue-400" : "text-slate-600"}`} />;
    case "elite": return <ShieldAlert className={`${size} ${active ? "text-rose-500" : "text-slate-600"}`} />;
    case "boss": return <Skull className={`${size} ${active ? "text-red-500" : "text-slate-600"}`} />;
    case "event_chance": return <Sparkles className={`${size} ${active ? "text-emerald-400" : "text-slate-600"}`} />;
    case "shop": return <Building2 className={`${size} ${active ? "text-amber-400" : "text-slate-600"}`} />;
    case "bank": return <Coins className={`${size} ${active ? "text-yellow-400" : "text-slate-600"}`} />;
    case "heal": return <Tent className={`${size} ${active ? "text-green-400" : "text-slate-600"}`} />;
    default: return <MapIcon className={`${size}`} />;
  }
}

function getNodeDescription(type: NodeType) {
  switch (type) {
    case "combat": return "星際海盜的巡邏小隊，是檢驗隊伍實力的好機會。";
    case "elite": return "遭遇強大的虛空精英，獲勝可獲得更高級的招募令與裝備。";
    case "boss": return "該星系的守護者，擊敗它以進入更高維度的空間。";
    case "event_chance": return "偵測到未知文明的遺傳訊號，可能隱藏著意想不到的驚喜。";
    case "shop": return "宇宙商人的流浪商站，可以用賽爾豆購買各類物資。";
    case "heal": return "提供短暫歇息的空間站，可修復精靈傷勢或補給燃料。";
    default: return "未知的星際節點。";
  }
}
