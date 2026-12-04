import type {Elf,Skill} from '../types';
import source from './hathawaySource.json';
export const HATHAWAY_SUIT_HINT='幻世套裝僅附加於四個一般技能，不包括第五技能；每次只執行目前激活階段的效果。';
const names=['歸魂天裁','王.夢蝕神律','仙元返照','幻世夢獄','王·天幻神光'] as const;
const skills:Skill[]=names.map((name,i)=>({name,type:i===2||i===3?'無屬性':'超能',category:i===2||i===3?'屬性':'特殊',power:i<2?90:i===4?160:0,accuracy:i===4?95:100,pp:i<2?20:5,currentPp:i<2?20:5,maxPp:i<2?20:5,priority:i<2?3:0,isSureHit:i>=2,isFifthSkill:i===4,effectMode:'registry',effectType:'none',effectDetail:'',descriptionPolicy:'verbatim',description:source.skills[name],displayHints:[HATHAWAY_SUIT_HINT]}));
export const HATHAWAY_SEED={id:'5058',seerId:3529,name:'幻世·海瑟薇',type:'超能',level:100,height:180,weight:60,gender:'雌性',path:'/seer/body/3529.png',
 baseStats:{hp:165,atk:80,def:120,spatk:165,spdef:120,speed:140},skills,skillPool:skills.map(s=>structuredClone(s)),
 soulMark:{name:'薇',badgeChar:'薇',effectMode:'registry',effectType:'none',effectValue:0,descriptionPolicy:'verbatim',description:source.soul,displayHints:[HATHAWAY_SUIT_HINT]},
} as Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
