import { BattleEventContext, BattleSkillHandler, EffectTiming, ElfDeconstructedProfile } from '../../types';
import { Elf } from '../../../types';
import type {InstantKillRequest} from '../../../battle/instantKill';
import {checkElfDead} from '../../../battle/elfAlive';

export const handleAnnihilationLordSoulMark = (ctx: BattleEventContext, event: EffectTiming | string, extraData?: any) => {
  const { self, actor, setPlayerState, getPlayerState, setOpponentState, addLog, applyHeal, applyTrueDamage, applyStatChange } = ctx;
  const oppSide = actor === "p1" ? "p2" : "p1";

  // Helper for checking the presence of a mark
  const oppMarks = ctx.getMarks(oppSide) || [];
  const selfMarks = ctx.getMarks(actor) || [];

  switch (event) {
    case EffectTiming.BEFORE_INSTANT_KILL: {
      const request=extraData as InstantKillRequest;
      if(!request?.targets||checkElfDead(self)||self.isVanished||self.isExtra)return;
      if(request.targetSide===actor&&request.sourceSide!==actor){
        request.blocked=true;
        const grudge=selfMarks.find(m=>m.id==='demon_grudge'),count=grudge?.count||0;
        ctx.setMark({...grudge,id:'demon_grudge',name:'魔王咒怨',count:count+1,displayChar:'魔',description:grudge?.description||'令對方秒殺失效，凝聚魔王咒怨'},actor);
        addLog(`👿 【魔】：令對方秒殺失效，獲得1層魔王咒怨！`,'effect');
      }else if(request.sourceSide===actor&&request.sourceBattleId===(self.battleId||self.id)&&selfMarks.some(m=>m.id==='demon_grudge'&&m.count>0)){
        const original=request.targets.find(t=>t.id===request.targetBattleId&&t.side===request.targetSide);
        if(original)for(const e of ctx.getFullTeam(request.targetSide)||[])if(!e.isExtra&&!e.isVanished&&!checkElfDead(e)&&e.currentHp===original.hpSnapshot)
          request.targets.push({side:request.targetSide,id:e.battleId||e.id,hpSnapshot:e.currentHp});
      }
      return;
    }
    case EffectTiming.ROUND_START: {
      // 1. 戰鬥開始時：獲得魔王咒怨（魔王咒怨初始 1 層，敵我背包每有 1 隻瞬殺額外獲得 1 層）
      const curseCalculated = getPlayerState("curseCalculated");
      if (!curseCalculated) {
        setPlayerState("curseCalculated", true);
        let extra = 0;
        const p1Team = ctx.getFullTeam("p1") || [];
        const p2Team = ctx.getFullTeam("p2") || [];
        const allElves = [...p1Team, ...p2Team];
        allElves.forEach(elf => {
          if (elf && elf.alienTraits?.generalTrait?.name === "瞬殺") {
            extra += 1;
          }
        });
        const initialLayers = 1 + extra;
        ctx.setMark({ id: "demon_grudge", name: "魔王咒怨", count: initialLayers, displayChar: "魔", description: "魔王咒怨：每層受到的攻擊傷害減少5%、造成的攻擊傷害提升5%、自身攻擊有3%機率造成不低於對手最大體力的傷害，最高5層附加免疫控制" }, actor);
        addLog(`👿 【魔】：戰鬥開始！獲得 ${initialLayers} 層【魔王咒怨】（初始 1 層 + 敵我背包內 ${extra} 隻擁有【瞬殺】的精靈）！`, "effect");
      }

      // 2. 恐懼之花每回合開始使在場精靈進入害怕狀態
      const curTurn = getPlayerState("currentTurnNumber") || 0;
      const flowerTriggeredTurn = getPlayerState("flowerTriggeredTurn") || -1;
      if (flowerTriggeredTurn !== curTurn) {
        setPlayerState("flowerTriggeredTurn", curTurn);
        const hasFlower = oppMarks.some(m => m.id === "fear_flower");
        if (hasFlower) {
          addLog(`🌸 【恐懼之花】：令對手進入害怕狀態！`, "effect");
          ctx.applyStatusWithImmunityCheck(oppSide, "害怕", 1);
        }
      }
      break;
    }

    case EffectTiming.BEFORE_SKILL: {
      // 3. 對手使用技能時
      if (self.id === ctx.activeP1.id || self.id === ctx.activeP2.id) {
        if (self.currentHp >= self.maxHp) {
          // 滿體力：消除對手回合類效果與能力提升狀態
          addLog(`👿 【魔】：自身滿體力！消除對手回合類效果與能力提升狀態！`, "effect");
          ctx.clearTurnEffectsOf(oppSide);
          const oppElf = ctx.target;
          const nextStages = { ...oppElf.statStages };
          let changed = false;
          for (const [k, v] of Object.entries(nextStages)) {
            if ((v as number) > 0) {
              nextStages[k as any] = 0;
              changed = true;
            }
          }
          if (changed) {
            ctx.updateElf(oppSide, { id: oppElf.id, statStages: nextStages });
          }
        } else {
          // 不為滿體力：獲得等同於已損失體力值 50% 的護盾與護罩
          const lostHp = self.maxHp - self.currentHp;
          if (lostHp > 0) {
            const shieldVal = Math.floor(lostHp * 0.5);
            const initialShieldSum = (self.shield || 0) + (self.barrier || 0);
            setPlayerState("lordInitialShieldSum", initialShieldSum);

            self.shield = (self.shield || 0) + shieldVal;
            self.barrier = (self.barrier || 0) + shieldVal;
            ctx.updateElf(actor, { id: self.id, shield: self.shield, barrier: self.barrier });
            addLog(`👿 【魔】：未滿體力！獲得 ${shieldVal} 點護盾與護罩！`, "effect");
          }
        }
      }
      break;
    }

    case EffectTiming.BEFORE_DAMAGE: {
      // 魔王咒怨：每層造成的攻擊傷害提升5%（受到的減傷見 damageReduction.ts）
      if (extraData && !extraData.isIncoming && extraData.damageCategory === "skill_attack") {
        const layers = (selfMarks.find((m: any) => m.id === "demon_grudge")?.count) || 0;
        if (layers > 0) extraData.increasePercent += 0.05 * layers;
      }
      break;
    }

    case EffectTiming.ROUND_END: {
      // 4. 當回合戰鬥階段結束時：恢復回合開始時自身所擁有護盾、護罩之和的體力
      const initialShieldSum = getPlayerState("lordInitialShieldSum") || 0;
      if (initialShieldSum > 0) {
        applyHeal(actor, initialShieldSum);
        addLog(`👿 【魔】：戰鬥階段結束，魔王之魂甦醒！恢復回合開始時護盾與護罩之和的 ${initialShieldSum} 點體力！`, "heal");
        setPlayerState("lordInitialShieldSum", 0);
      }

      // 5. 萬念劫灰每回合結束吸血效果
      const drainHpTurns = getPlayerState("drainHpTurns") || 0;
      if (drainHpTurns > 0) {
        setPlayerState("drainHpTurns", drainHpTurns - 1);
        const isLowHp = self.currentHp < self.maxHp * 0.5;
        const ratio = isLowHp ? (2 / 3) : (1 / 3);
        const oppElf = ctx.target;
        
        const dmg = Math.floor(oppElf.maxHp * ratio);
        applyTrueDamage(oppSide, dmg, "萬念劫灰百分比傷害");
        applyHeal(actor, dmg);
        addLog(`🥀 【萬念劫灰】：吸取對手最大體力的 ${isLowHp ? "2/3" : "1/3"}（${dmg} 點體力）！`, "effect");
      }
      break;
    }

    case EffectTiming.ON_KILL: {
      // 6. 自身擊敗對手時：自身所有能力值提升 35 點並獲得 2 層魔王咒怨
      if (self.calculatedStats) {
        self.calculatedStats.atk = (self.calculatedStats.atk || 0) + 35;
        self.calculatedStats.def = (self.calculatedStats.def || 0) + 35;
        self.calculatedStats.spatk = (self.calculatedStats.spatk || 0) + 35;
        self.calculatedStats.spdef = (self.calculatedStats.spdef || 0) + 35;
        self.calculatedStats.speed = (self.calculatedStats.speed || 0) + 35;
        ctx.updateElf(actor, { id: self.id, calculatedStats: self.calculatedStats });
      }
      const grudge = selfMarks.find(m => m.id === "demon_grudge");
      const currentCount = grudge ? (grudge.count || 1) : 0;
      ctx.setMark({ id: "demon_grudge", name: "魔王咒怨", count: currentCount + 2, displayChar: "魔", description: "魔王咒怨：每層受到的攻擊傷害減少5%、造成的攻擊傷害提升5%、自身攻擊有3%機率造成不低於對手最大體力的傷害，最高5層附加免疫控制" }, actor);
      addLog(`👿 【魔】：擊敗對手！自身所有能力值提升 35 點，【魔王咒怨】增加 2 層（目前：${currentCount + 2} 層）！`, "effect");
      break;
    }

    case EffectTiming.DEATH_NODE_1:
    case EffectTiming.DEATH_NODE_2: {
      // 7. 自身被擊敗時：令對手的體力上限減少 35%
      const oppElf = oppSide === "p1" ? ctx.activeP1 : ctx.activeP2;
      if (oppElf) {
        const before = oppElf.maxHp;
        const maxHp = Math.max(1, before - Math.floor(before * 0.35));
        const opponentId = oppElf.battleId || oppElf.id;
        // 先走正式體力上限寫入，不可原地改戰鬥物件繞過陣營保護。
        ctx.updateElf(oppSide, { battleId: opponentId, maxHp, currentHp: Math.min(oppElf.currentHp,maxHp) });
        const after = ctx.getFullTeam(oppSide).find(e => (e.battleId || e.id) === opponentId)?.maxHp ?? before;
        if (after < before) addLog(`💀 【湮滅之咒】：被擊敗之時，將萬念寂滅之咒種在對手【${oppElf.name}】身上！使其體力上限減少 35%（-${before-after} 點）！`, "effect");
      }
      break;
    }
  }

  return false;
};

export const ZHAKESI_ANNIHILATION_SKILLS: Record<string, BattleSkillHandler> = {
  "沉寂・永夜悼亡": (ctx) => {
    const { self, actor, addLog, applyHeal } = ctx;
    const oppSide = actor === "p1" ? "p2" : "p1";
    addLog(`👿 【沉寂・永夜悼亡】：永夜降臨，萬物皆哀！`, "effect");

    // 1. 免疫下 2 次自身受到的異常狀態
    ctx.setPlayerState(`${actor}_immuneStatusCount`, 2);

    // 2. 100% 令對手詛咒，未觸發則恢復自身最大體力的 1/1 體力且 3 回合內自身受到的傷害不超過 200
    const res = ctx.applyStatusWithImmunityCheck(oppSide, "詛咒", 3);
    if (!res.success) {
      applyHeal(actor, self.maxHp);
      // 引擎讀取：受到的攻擊傷害上限（incomingSkillDmgCap）
      ctx.setPlayerState("incomingSkillDmgCapTurns", 3);
      ctx.setPlayerState("incomingSkillDmgCap", 200);
      addLog(`🛡️ 【沉寂・永夜悼亡】：對手免疫詛咒！自身體力全滿，且 3 回合內受到的攻擊傷害不超過 200！`, "effect");
    }

    // 3. 下 2 回合造成的攻擊傷害額外提升 150%
    ctx.setPlayerState("attackDamageBoostRate", 1.5);
    ctx.setNextTurns?.("self", "attackDamageBoostTurns", 2);

    // 4. 3 回合內自身使用所有攻擊技能都附有 15% 的秒殺機率
    ctx.setPlayerState("instantKillChanceTurns", 3);
    ctx.setPlayerState("instantKillChance", 0.15);
  },

  "崩解・萬念劫灰": (ctx) => {
    const { self, actor, addLog } = ctx;
    const oppSide = actor === "p1" ? "p2" : "p1";
    addLog(`👿 【崩解・萬念劫灰】：崩解之劫，萬念皆灰！`, "effect");

    // 1. 全屬性 +1，自身處於能力提升狀態時強化效果翻倍
    const hasBuff = Object.values(self.statStages || {}).some(v => (v as number) > 0);
    const boost = hasBuff ? 2 : 1;
    ctx.applyStatChange(actor, { atk: boost, def: boost, spatk: boost, spdef: boost, speed: boost, accuracy: boost });
    addLog(`👿 【崩解・萬念劫灰】：強化！全屬性 +${boost}！`, "effect");

    // 2. 4 回合內每回合使用技能吸取對手最大體力的 1/3 (ROUND_END 中處理)
    ctx.setPlayerState("drainHpTurns", 4);

    // 3. 2 回合內令自身無效對手的攻擊技能
    ctx.setPlayerState("immuneAttackTurns", Math.max(2, Number(ctx.getPlayerState("immuneAttackTurns")) || 0));

    // 4. 下 2 回合攻擊忽略對手 34% 的雙防值
    ctx.setNextTurns?.("self", "ignoreDefPercentTurns", 2);
    ctx.setPlayerState("ignoreDefPercentValue", 0.34); // 原文：忽略對手34%的雙防值（引擎讀取）

    // 5. 下 2 回合令自身所有技能先制 +3
    ctx.setPlayerState("priorityBoostValue", 3);
    ctx.setPlayerState("priorityBoostAttackOnly", false);
    ctx.setNextTurns?.("self", "priorityBoostTurns", 2);
  },

  "劫數・限界歸無": (ctx) => {
    const { self, actor, addLog } = ctx;
    const oppSide = actor === "p1" ? "p2" : "p1";
    addLog(`👿 【劫數・限界歸無】：限界破滅，萬物歸無！`, "effect");

    // 1. 反轉自身能力下降狀態，反轉成功則附加給對手等同的能力下降狀態
    const newSelfStages = { ...self.statStages };
    const oppStages = { ...ctx.target.statStages };
    let success = false;
    for (const [k, v] of Object.entries(newSelfStages)) {
      if ((v as number) < 0) {
        newSelfStages[k as any] = -(v as number);
        oppStages[k as any] = (oppStages[k as any] || 0) + (v as number);
        success = true;
      }
    }
    if (success) {
      ctx.updateElf(actor, { id: self.id, statStages: newSelfStages });
      ctx.updateElf(oppSide, { id: ctx.target.id, statStages: oppStages });
      addLog(`👿 【劫數・限界歸無】：成功反轉能力下降，並將等量下降狀態送給對手！`, "effect");
    }

    // 2. 令對方背包內(場上場下)體力上限最低的精靈體力上限提升至與自身相等並恢復等量體力，
    // 然後此精靈所有非體力上限的能力值減少提升的數值，最多減少100點且最多減少至1
    const oppTeam = ctx.getFullTeam(oppSide) || [];
    const livingOppElves = oppTeam.filter(e => !e.isVanished && e.currentHp > 0);
    if (livingOppElves.length > 0) {
      livingOppElves.sort((a, b) => a.maxHp - b.maxHp);
      const targetElf = livingOppElves[0];
      const diff = self.maxHp - targetElf.maxHp;
      if (diff > 0) {
        targetElf.maxHp = self.maxHp;
        targetElf.currentHp = Math.min(targetElf.maxHp, targetElf.currentHp + diff);
        const reduceAmt = Math.min(100, diff);
        if (targetElf.calculatedStats) {
          targetElf.calculatedStats.atk = Math.max(1, (targetElf.calculatedStats.atk || 120) - reduceAmt);
          targetElf.calculatedStats.def = Math.max(1, (targetElf.calculatedStats.def || 120) - reduceAmt);
          targetElf.calculatedStats.spatk = Math.max(1, (targetElf.calculatedStats.spatk || 120) - reduceAmt);
          targetElf.calculatedStats.spdef = Math.max(1, (targetElf.calculatedStats.spdef || 120) - reduceAmt);
          targetElf.calculatedStats.speed = Math.max(1, (targetElf.calculatedStats.speed || 120) - reduceAmt);
        }
        ctx.updateAnyElf(oppSide, targetElf.id, { maxHp: targetElf.maxHp, currentHp: targetElf.currentHp, calculatedStats: targetElf.calculatedStats });
        addLog(`👿 【劫數・限界歸無】：強制平衡！對手【${targetElf.name}】體力上限提升至 ${self.maxHp}，但其各項基礎屬性暴跌 ${reduceAmt} 點！`, "effect");
      }
    }

    // 3. 未擊敗對手則令對方場下陣亡的首位精靈消逝；擊敗對手則對方下隻出戰時精靈首回合先制效果失效
    const oppActive = ctx.target;
    if (oppActive.currentHp > 0) {
      const deadElf = oppTeam.find(e => e.currentHp === 0 && !e.isVanished);
      if (deadElf) {
        ctx.vanishElf(oppSide, deadElf);
        addLog(`👿 【劫數・限界歸無】：未擊敗對手！使對手場下陣亡的【${deadElf.name}】徹底消逝！`, "effect");
      }
    } else {
      ctx.setOpponentState("nextElfNoPriority", true);
      addLog(`👿 【劫數・限界歸無】：擊敗對手！對手下一隻出場精靈的首回合先制效果失效！`, "effect");
    }
  },

  "絕滅・萬物哀鳴": (ctx) => {
    const { self, actor, addLog, applyHeal, applyTrueDamage } = ctx;
    const oppSide = actor === "p1" ? "p2" : "p1";
    addLog(`👿 【絕滅・萬物哀鳴】：萬物歸於死寂，絕滅之聲響起！`, "effect");

    // 1. 恢復對方精靈的全部體力
    applyHeal(oppSide, ctx.target.maxHp);

    // 2. 消耗此技能的全部 PP 值並獲得等量的魔王咒怨
    const fifthSkill = self.skills.find(s => s.name === "絕滅・萬物哀鳴");
    const ppUsed = fifthSkill ? (fifthSkill.pp || 0) : 5;
    if (fifthSkill) {
      fifthSkill.pp = 0;
      ctx.updateElf(actor, { id: self.id, skills: self.skills });
    }

    const curMarks = ctx.getMarks(actor) || [];
    const grudge = curMarks.find(m => m.id === "demon_grudge");
    const currentCount = grudge ? (grudge.count || 1) : 0;
    const nextCount = currentCount + ppUsed;
    ctx.setMark({ id: "demon_grudge", name: "魔王咒怨", count: nextCount, displayChar: "魔", description: "魔王咒怨：每層受到的攻擊傷害減少5%、造成的攻擊傷害提升5%、自身攻擊有3%機率造成不低於對手最大體力的傷害，最高5層附加免疫控制" }, actor);
    addLog(`👿 【絕滅・萬物哀鳴】：恢復對手全體力，消耗全部 ${ppUsed} 點 PP，獲得等量魔王咒怨！現有層數：${nextCount}！`, "effect");

    // 3. 若魔王咒怨層數高於 5 則秒殺對手且本次造成的攻擊傷害不低於對方所有精靈體力上限之和
    if (nextCount > 5) {
      addLog(`👿 【絕滅・萬物哀鳴】：咒怨層數 > 5！觸發絕滅秒殺！`, "effect");
      ctx.applyInstantKill?.(oppSide, "絕滅之哀");
      ctx.setOpponentState("nextElfCurse", true);
    }
  }
};

export { ZhakesiAnnihilationDeconstructedProfile } from "../../../data/elfProfiles/zhakesiAnnihilationRegistry";
