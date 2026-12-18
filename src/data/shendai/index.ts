import type { Elf, Skill } from '../../types';
import type { KitEntry } from '../../effects/effectSystem.schema';
import type { Clause } from '../../blocks/model';
import type { ReviewedSequenceSkill } from '../reviewedSequenceSkillKits';
import source from './source.json';
import { buildFireKit } from './fireKit';
import { buildGrassKit } from './grassKit';
import { buildWaterKit } from './waterKit';

const builders = { '4976': buildFireKit, '4977': buildWaterKit, '4978': buildGrassKit };
type Id = keyof typeof builders;
const aura = { id: 'shendai_taboo_elements', name: '神代禁忌元素', turns: 3,
  elements: ['水', '火', '草'], convertRatio: 1.5, damageIncrease: 15, ppPerSkill: 3, protectMaxHp: true };
const grant = (raw:string, trig:'entrance'|'self_after_use'|'phase_end', description:string):KitEntry => ({
  codeId:'effect_sequence', source:'soulmark', role:'innate', order:9000, customText:raw,
  node:trig==='entrance'?'on_entered':trig==='phase_end'?'battle_phase_end':'after_action',
  params:{clause:{raw,marker:'>',trig,parsed:true,
    body:[{acts:[{op:'team_elemental_aura',p:{...aura,description},label:'取得／刷新陣營元素效果'}]}]} satisfies Clause},
});
function sourceLine(text:string, includes:string):string {
  const found=text.split('\n').find(line=>line.includes(includes));
  if(!found) throw new Error('找不到神代魂印原文：'+includes);
  return found;
}

const resolved = source.elves.map(elf => {
  const id=elf.id as Id;
  const text=Object.fromEntries(elf.skills.map(skill=>[skill.name,skill.description]));
  const defs=builders[id](elf.soulText,text);
  const auraText=sourceLine(elf.soulText,'神代禁忌元素:');
  const kit=[...defs.soul,
    grant(sourceLine(elf.soulText,'每次登場時己方獲得'),'entrance',auraText),
    grant(sourceLine(elf.soulText,'附加己方神代禁忌元素'),id==='4977'?'self_after_use':'phase_end',auraText),
  ];
  const completePool:Skill[]=elf.skills.map(s=>{
    const built=defs.skills[s.name];
    if(!built) throw new Error('未列入技能積木：'+s.name);
    const crit:KitEntry[] = s.baseCritChance===null ? [] : [{
      codeId:'skill_property', node:'before_skill', source:'skill', role:'innate', order:1,
      params:{property:'base_crit_chance',value:s.baseCritChance,conditions:[]},
    }];
    return {
      name:s.name,type:s.type,category:s.category as Skill['category'],power:s.power,accuracy:s.accuracy,priority:s.priority,
      pp:s.pp,currentPp:s.pp,maxPp:s.pp,isSureHit:s.isSureHit,isFifthSkill:s.isFifthSkill,effectMode:'kit',
      effectType:'none',effectDetail:'',descriptionPolicy:'verbatim',description:s.description,kit:[...crit,...built],
    };
  });
  // 使用者裁定「詞條最多的 4 招普通」。以每個原文效果行作一詞條；平手依原文順序。
  // 選出四招後保持原文相對次序，第五技能始終位於 slot 4。
  const fifth = completePool.find(s=>s.isFifthSkill)!;
  const ordinary = completePool.filter(s=>!s.isFifthSkill);
  const richest = new Set(ordinary.map((s,index)=>({s,index,count:s.description.split('\n').length}))
    .sort((a,b)=>b.count-a.count || a.index-b.index).slice(0,4).map(row=>row.s.name));
  const skills = [...ordinary.filter(s=>richest.has(s.name)),fifth].map(s=>structuredClone(s));
  const seed = {
    id, name:elf.name, seerId:elf.seerId, type:elf.type, level:100, height:elf.height, weight:elf.weight,
    gender:elf.gender, path:'/seer/body/'+elf.seerId+'.png', baseStats:elf.baseStats, skills, skillPool:completePool,
    soulMark:{name:elf.badge,badgeChar:elf.badge,effectMode:'kit',effectType:'none',effectValue:0,
      descriptionPolicy:'verbatim',description:elf.soulText,kit},
  } satisfies Omit<Elf,'calculatedStats'|'currentHp'|'maxHp'>;
  return {seed,needs:defs.needs};
});

export const SHENDAI_SEEDS = resolved.map(x=>x.seed);
export const SHENDAI_KIT_NEEDS = resolved.map(({seed,needs})=>[seed.id+' '+seed.name,needs] as const);
export const SHENDAI_KITS: (ReviewedSequenceSkill & {kind?:'soul'})[] = SHENDAI_SEEDS.flatMap(elf=>[
  {kind:'soul' as const,elfIds:[elf.id],name:elf.soulMark.name,description:elf.soulMark.description,kit:elf.soulMark.kit},
  ...elf.skillPool.map(s=>({elfIds:[elf.id],name:s.name,description:s.description,kit:s.kit!})),
]);
