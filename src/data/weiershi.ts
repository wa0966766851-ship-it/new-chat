import type {Elf,Skill} from '../types';
import {WEIERSHI_SOUL_TEXT,WEIERSHI_SKILL_TEXT as SKILL_TEXT} from './weiershiText';
import {WEIERSHI_SOUL_KIT,WEIERSHI_SKILL_KITS} from './weiershiKits';
/**
 * 徹底 kit 化（2026-12-10）：effectMode='kit'，handler（weiershiRegistry）不再執行。
 * 孤立標記走引擎通用 battle/isolation（讀 soulMark.isolation:'A'，不依賴 handler，切 kit 不受影響）。
 * 隔離測試 tests/kitIsolation.semantic.test.ts 驗證 effectRoute=kit、合約全過、實戰核心效果觸發；
 * tests/kitOnlyGuard.semantic.test.ts Lock 住不得回歸 registry。handler 檔案保留但已停用。
 * 尚無通用 op 的條款（背包位置條件、黃金萬象重生、命中鏈）如實登記於 WEIERSHI_NEEDS_NEW_BLOCKS。
 */
/**
 * 薇爾詩（5061；官方 4000；2026-12-05 使用者提供 elf_source_files/elf_files/薇爾詩.txt）。
 * 屬性、種族值、魂印與技能文字依原文；效果由 effects/weiershiRegistry.ts 執行。
 * 外觀：原皮 薇爾詩（4000）、於生命中得見·薇爾詩（1400837）。兩款官方動作都是新時代 Spine 技能時間軸。
 * 孤立標記B型：使用者要求預實裝但不寫進本精靈描述（見 battle/isolation.ts）。
 */
export const WEIERSHI_ID='5061',WEIERSHI_NAME='薇爾詩';
// [名稱, 屬性, 分類, 威力, PP, 先制, 命中, 必中, 第五技能]
const DEFS:[string,string,Skill['category'],number,number,number,number,boolean,boolean][]=[
 ['沙海萌芽','光','特殊',100,15,3,100,false,false],
 ['白皚紛爭','無屬性','屬性',0,5,0,95,true,false],
 ['樂園初誕','自然','特殊',50,5,0,95,true,false],
 ['自由榮光','超能','特殊',150,5,0,100,true,false],
 ['向未來祈願','輪迴','特殊',160,5,0,95,true,true],
 ['天輝聖印','聖靈','特殊',140,5,0,95,false,false],
];
const make=([name,type,category,power,pp,priority,accuracy,sure,fifth]:typeof DEFS[number]):Skill=>({name,type,category,power,pp,currentPp:pp,maxPp:pp,priority,accuracy,isSureHit:sure,isFifthSkill:fifth,
 effectMode:'kit',effectType:'none',effectDetail:'',description:SKILL_TEXT[name],kit:WEIERSHI_SKILL_KITS[name]} as Skill);
const SKILLS:Skill[]=DEFS.slice(0,5).map(make);
/** 備選技能：天輝聖印。 */
const POOL:Skill[]=DEFS.map(make);
export const WEIERSHI_SKILL_NAMES=DEFS.map(d=>d[0]);
export const WEIERSHI_SEED={id:WEIERSHI_ID,seerId:4000,name:WEIERSHI_NAME,type:'輪迴',level:100,gender:'雌性',height:170,weight:47,
 path:'/seer/body/4000.png',skinId:'weiershi-original',
 baseStats:{hp:191,atk:70,def:127,spatk:155,spdef:127,speed:140},
 skills:SKILLS.map(s=>structuredClone(s)),skillPool:POOL.map(s=>structuredClone(s)),
 soulMark:{name:'萬象',badgeChar:'萬',effectMode:'kit',effectType:'none',effectValue:0,descriptionPolicy:'verbatim',description:WEIERSHI_SOUL_TEXT,kit:WEIERSHI_SOUL_KIT,isolation:'A'},
} as unknown as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
