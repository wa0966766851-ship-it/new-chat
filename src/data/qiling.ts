import type {Elf,Skill} from '../types';
import {QILING_SOUL_TEXT,QILING_SKILL_TEXT as SKILL_TEXT} from './qilingText';
import {QILING_SOUL_KIT,QILING_SKILL_KITS} from './qilingKits';
/**
 * 雙軌實裝（2026-12-09，照 5059 赫爾墨斯）：handler 維生，Kit 供工作室／AI 讀取。
 * effectMode 維持 registry：改 kit 會讓 effectRoute 吞掉 qilingRegistry handler，
 * 神秘結界放逐／神印汲取／神遊公式等無通用 op 的條款會流失。
 */
/**
 * 啟靈元神（5060；2026-12-05 使用者提供 elf_source_files/elf_files/啟靈元神.txt）。
 * 屬性、種族值、魂印與技能文字全依原文；效果由 effects/qilingRegistry.ts 執行（神殤／神印／神諭／神照／神啟）。
 * 外觀只提供兩款皮膚（使用者指定，不含原皮）：夏日风情·启灵元神（1400396，預設）、冬雪感召·启灵元神（1400427）。
 */
export const QILING_ID='5060',QILING_NAME='啟靈元神';
// [名稱, 屬性, 分類, 威力, PP, 先制, 必中, 第五技能]
const DEFS:[string,string,Skill['category'],number,number,number,boolean,boolean][]=[
 ['滌罪','神靈','特殊',40,20,4,false,false],
 ['神之束縛','無屬性','屬性',0,5,0,true,false],
 ['神話歸來','無屬性','屬性',0,5,0,true,false],
 ['真神信仰','神靈','特殊',150,10,1,true,false],
 ['神遊·眾生歸渺','神靈','特殊',160,5,0,true,true],
];
const SKILLS:Skill[]=DEFS.map(([name,type,category,power,pp,priority,sure,fifth])=>({name,type,category,power,pp,currentPp:pp,maxPp:pp,priority,accuracy:100,isSureHit:sure,isFifthSkill:fifth,
 effectMode:'registry',effectType:'none',effectDetail:'',description:SKILL_TEXT[name],kit:QILING_SKILL_KITS[name]} as Skill));
export const QILING_SEED={id:QILING_ID,seerId:1400396,name:QILING_NAME,type:'神靈',level:100,gender:'雌性',height:180,weight:55,
 // 預設外觀：夏日风情·启灵元神（素材 1400396）；冬雪感召·启灵元神（1400427）可切換。原皮（3986）不提供。
 path:'/seer/body/1400396.png',skinId:'qiling-summer',
 baseStats:{hp:180,atk:70,def:130,spatk:160,spdef:130,speed:140},
 skills:SKILLS.map(s=>structuredClone(s)),skillPool:SKILLS.map(s=>structuredClone(s)),
 soulMark:{name:'神',badgeChar:'神',effectMode:'registry',effectType:'none',effectValue:0,descriptionPolicy:'verbatim',description:QILING_SOUL_TEXT,kit:QILING_SOUL_KIT},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
