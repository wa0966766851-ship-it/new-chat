import type {Elf,Skill} from '../types';
import source from './hermesSource.json';
import {FATAL_SEAL_DESCRIPTION} from './fatalSealDescription';
import {HERMES_SOUL_KIT,HERMES_SKILL_KITS} from './hermesKits';
/**
 * 徹底 kit 化（2026-12-10）：effectMode='kit'，handler（HERMES_SKILLS／handleHermesSoulMark）不再執行。
 * 隔離測試 tests/kitIsolation.semantic.test.ts 驗證 effectRoute=kit、合約全過、實戰核心效果觸發；
 * tests/kitOnlyGuard.semantic.test.ts Lock 住不得回歸 registry。handler 檔案保留但已停用（另一階段清理）。
 * 少數仍無通用 op 的條款（PP 同槽回復、界主餘暉二維計數、六項比例分攤下限、巨額倍增）
 * 如實登記於 HERMES_NEEDS_NEW_BLOCKS；詳 docs/kit_only_剩餘缺口評估_20261210.md。
 */
const definitions=[['滅跡','超能',100,20,3],['夢隱天幕','無屬性',0,5,0],['創世殘卷','遠古',120,5,0],['夢隱見花枯','遠古.超能',160,5,0],['神殞.無終奇談','遠古',180,5,0],['神殞.碎夢無疆','超能',180,5,0]] as const;
const all:Skill[]=definitions.map(([name,type,power,pp,priority],i)=>({name,type,power,pp,maxPp:pp,priority,category:i===1?'屬性':'特殊',accuracy:i===2?0:100,isSureHit:i!==0&&i!==2,isFifthSkill:i>=4,effectMode:'kit',effectType:'none',effectDetail:'',descriptionPolicy:'verbatim',description:source.skills[name],kit:HERMES_SKILL_KITS[name],...(i>=4?{displayHints:['第五技能有兩個備選，可在技能配置中替換；每次只裝備一招。']}:{})}));
// 分類獨立於原文，攜帶段落不能誤標成命中後的附加效果。
all[2].descriptionRoleRanges=[{startLine:1,endLine:3,role:'carried'},{startLine:7,endLine:7,role:'innate'}];
all[4].descriptionRoleRanges=[{startLine:2,endLine:7,role:'carried'},{startLine:8,endLine:9,role:'innate'}];
all[5].descriptionRoleRanges=[{startLine:2,endLine:11,role:'carried'},{startLine:12,endLine:13,role:'innate'}];
export const HERMES_SEED={id:'5059',seerId:2102,name:'夢境之神.赫爾墨斯',type:'遠古.超能',level:100,path:'/seer/body/2102.png',
 baseStats:{hp:186,atk:70,def:112,spatk:152,spdef:112,speed:145},skills:all.slice(0,5),skillPool:all,
 soulMark:{observeStateChanges:true,name:'夢',badgeChar:'夢',effectMode:'kit',effectType:'none',effectValue:0,descriptionPolicy:'verbatim',description:source.soul,kit:HERMES_SOUL_KIT,displayHints:[`幻滅：${FATAL_SEAL_DESCRIPTION}`]},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
