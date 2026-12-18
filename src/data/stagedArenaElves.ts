import type { Elf, Skill } from '../types';
import source from '../../docs/spirit-arena/heavyweights.json';
import { normalizeSkillText } from './skillTextNormalize';

type Seed = Omit<Elf, 'calculatedStats' | 'currentHp' | 'maxHp'>;
const art: Record<number, number | undefined> = { 12: 4661, 13: 4903, 14: 4800, 15: 4275 };

// 原始來源保留舊稱。必須在審核 Kit 逐字匹配前與現行詞條對齊。
const currentWording = (text: string) => text.replaceAll('非真實傷害', '非真實、第三方傷害');
export const STAGED_ARENA_ELVES: Seed[] = source.filter(e => e.sourceId !== 17).map(e => {
  const skills: Skill[] = e.skills.map((s, index) => normalizeSkillText<Skill>({
    name: s.name,
    // 屬性技能與既有精靈一致顯示「無屬性」圖示；攻擊技能保留技能本身屬性
    type: s.kind === '屬性' ? '無屬性' : s.type.join('.'),
    category: s.kind as Skill['category'],
    power: s.power,
    pp: s.pp,
    currentPp: s.pp,
    maxPp: s.pp,
    priority: s.priority,
    accuracy: s.accuracy,
    isSureHit: s.alwaysHit,
    isFifthSkill: index === 4,
    effectType: 'custom',
    effectDetail: `staged_arena_${e.sourceId}`,
    description: currentWording(s.description),
  }));
  return {
    id: `arena_${e.sourceId}`,
    name: e.name,
    type: e.type.join('.'),
    level: 100,
    seerId: art[e.sourceId],
    baseStats: { hp: e.baseStats.hp, atk: e.baseStats.atk, spatk: e.baseStats.spa, def: e.baseStats.def, spdef: e.baseStats.spd, speed: e.baseStats.speed },
    soulMark: { name: e.trait, description: currentWording(e.traitDetail.replaceAll('<br>', '\n')), effectType: 'custom', effectValue: 0, ...(e.sourceId === 12 ? { ignorePpLimit: true } : {}) },
    skills,
    skillPool: skills.map(s => ({ ...s })),
  };
});
