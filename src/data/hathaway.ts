import type {Elf,Skill} from '../types';
import source from './hathawaySource.json';
import {HATHAWAY_SOUL_KIT,HATHAWAY_SKILL_KITS} from './hathawayKits';
/** 徹底 kit 化（2026-12-10）：effectMode='kit'，handler（hathawayRegistry）不再執行。
 *  隔離測試 tests/kitIsolation.semantic.test.ts 驗證 route=kit、合約全過、實戰核心效果觸發；
 *  tests/kitOnlyGuard.semantic.test.ts Lock 住不得回歸 registry。handler 檔案保留但已停用。
 *  尚無通用 op 的條款（幻世套裝 battleAttachment、噩夢重定向進階、減傷收據鏈）如實登記於 HATHAWAY_NEEDS_NEW_BLOCKS。 */
export const HATHAWAY_SUIT_HINT='幻世套裝僅附加於四個一般技能，不包括第五技能；每次只執行目前激活階段的效果。';
const names=['歸魂天裁','王.夢蝕神律','仙元返照','幻世夢獄','王·天幻神光'] as const;
const skills:Skill[]=names.map((name,i)=>({name,type:i===2||i===3?'無屬性':'超能',category:i===2||i===3?'屬性':'特殊',power:i<2?90:i===4?160:0,accuracy:i===4?95:100,pp:i<2?20:5,currentPp:i<2?20:5,maxPp:i<2?20:5,priority:i<2?3:0,isSureHit:i>=2,isFifthSkill:i===4,effectMode:'kit',effectType:'none',effectDetail:'',descriptionPolicy:'verbatim',description:source.skills[name],kit:HATHAWAY_SKILL_KITS[name],displayHints:[HATHAWAY_SUIT_HINT]}));
export const HATHAWAY_SEED={id:'5058',seerId:3529,name:'幻世·海瑟薇',type:'超能',level:100,height:180,weight:60,gender:'雌性',path:'/seer/body/3529.png',
 baseStats:{hp:165,atk:80,def:120,spatk:165,spdef:120,speed:140},skills,skillPool:skills.map(s=>structuredClone(s)),
 soulMark:{name:'薇',badgeChar:'薇',effectMode:'kit',effectType:'none',effectValue:0,descriptionPolicy:'verbatim',description:source.soul,kit:HATHAWAY_SOUL_KIT,displayHints:[HATHAWAY_SUIT_HINT]},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
