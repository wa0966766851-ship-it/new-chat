import type {Elf,Skill} from '../types';
import source from './rebirthWingSource.json';
import {REBIRTH_WING_SOUL_KIT,REBIRTH_WING_SKILL_KITS} from './rebirthWingKits';

const moves=(group:typeof source.normal | typeof source.awakened):Skill[]=>group.map(s=>({
  name:s.name,type:s.type,category:s.category as Skill['category'],power:s.power,accuracy:s.accuracy,
  pp:s.pp,maxPp:s.pp,priority:s.priority,isSureHit:s.description.split('\n').includes('必中'),
  isFifthSkill:s.name==='正義天啟歌'||s.name==='天啟封魔曲',
  effectMode:'kit',effectType:'none',effectDetail:'',descriptionPolicy:'verbatim',
  description:s.description,kit:REBIRTH_WING_SKILL_KITS[s.name],
}));
const awakened=moves(source.awakened);
export const REBIRTH_WING_SEED={
  id:'2987',seerId:2987,name:'重生之翼',type:'王',level:100,height:184,weight:77,gender:'雄',path:'/seer/body/2987.png',
  baseStats:{hp:195,atk:175,def:130,spatk:60,spdef:130,speed:160},
  skills:awakened,skillPool:[...awakened,...moves(source.normal)],
  soulMark:{name:'耀',badgeChar:'耀',effectMode:'kit',effectType:'none',effectValue:0,descriptionPolicy:'verbatim',description:source.soul,kit:REBIRTH_WING_SOUL_KIT},
} satisfies Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
