import type {KitEntry} from '../effects/effectSystem.schema';
import {matchCond} from './parse';
import {skillPropertyIssue} from '../effects/sequenceContract';

/** Exact existing skill-property semantics; unknown conditions stay unresolved. */
export function officialSkillProperties(text:string):KitEntry[] {
 const raw=text.trim(), clean=raw.replace(/^[■🎯\s]+/u,'');
 const build=(property:string,value:boolean|number,conditions:any[]=[],attached=false):KitEntry[]=>{
  const entry:KitEntry={codeId:'skill_property',source:'skill',role:attached?'attached':'innate',
   node:property.includes('priority')?'modify_priority':'before_skill',order:0,customText:raw,
   params:{property,value,conditions}};
  return skillPropertyIssue(entry)?[]:[entry];
 };
 if(clean==='必中')return build('sure_hit',true);
 const base=clean.match(/^(?:該)?(?:技能)?先制\s*[+＋]\s*(\d+)$/);
 if(base)return build('base_priority',Number(base[1]));
 const m=clean.match(/^(?:若)?((?:自身|對[手方])處於能力(?:提升|上升|下降)(?:狀態)?)(?:時|則)(?:技能)?先制\s*([+＋-])\s*(\d+)$/);
 if(!m)return [];
 const condition=matchCond(m[1]);
 return condition?build('conditional_priority',(m[2]==='-'?-1:1)*Number(m[3]),[condition],true):[];
}
