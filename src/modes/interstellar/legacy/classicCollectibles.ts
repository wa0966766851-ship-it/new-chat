/**
 * 遠航航道（經典星際探索）的藏品陳列（2026-12-04）。
 *
 * 這些藏品來自兩個來源，故事觀都與「星蝕迴廊（太陽被啃／六段回廊／王座）」無關：
 *  1. v1 星際探索的 INTERSTELLAR_COLLECTIBLES（能量珠、賈斯汀之臂、譜尼之袍…）
 *  2. v2 RELICS 中同屬「本傳角色遺物／通用裝備」的條目（故事觀無關，僅複製展示，不從 v2 移除）。
 *
 * 只做展示與規則說明：實際生效仍由舊版肉鴿 startRealBattle 的 collectibles effect 處理；
 * 不把 v2 藏品帶進星蝕迴廊，也不把 v1 藏品帶進 v2。
 */
import { INTERSTELLAR_COLLECTIBLES } from '../../../data/interstellarData';
import { RELICS } from '../v2/relics';

export interface ClassicCollectible {
  status:'implemented'|'partial'|'unimplemented'|'reference';
  key: string;
  name: string;
  rarity: string;
  description: string;
  /** 是否在舊版玩法內有實際面板效果（false = 描述標「尚未實裝」的空格子）。 */
  effective: boolean;
  source: 'v1' | 'v2-shared';
}
export const CLASSIC_STATUS_LABEL={implemented:'已生效',partial:'部分生效',unimplemented:'未實裝',reference:'未接入遠航'} as const;

/** v2 中與星蝕迴廊故事觀無關、可一併展示的藏品 id。 */
export const STORY_NEUTRAL_V2_IDS = [
  'strong_atk_bead', 'strong_spatk_bead', 'strong_def_bead', 'strong_spdef_bead', 'strong_speed_bead',
  'dmg_reduction_bead', 'justin_arm', 'dean_blade', 'ray_wing', 'gravity_boots',
  'ancient_armor_plate', 'quantum_chip', 'silver_stitch', 'six_wing', 'void_shield_gen',
  'silver_wing', 'puni_robe', 'holy_spirit_soul', 'thousand_eyes', 'gaia_fist',
] as const;

export function classicCollectibles(): ClassicCollectible[] {
  const v1: ClassicCollectible[] = INTERSTELLAR_COLLECTIBLES.map(c => {
    const sample={hp:1000,atk:300,def:300,spatk:300,spdef:300,speed:300};
    const changesPanel=JSON.stringify(c.effect({...sample}))!==JSON.stringify(sample);
    const partial=changesPanel&&(/尚未實裝/.test(c.description)||c.id==='dean_blade');
    return ({
    key: `v1:${c.id}`,
    name: c.name,
    rarity: c.rarity,
    description: c.id==='dean_blade'?'全隊攻擊 +150（無視對手防禦 +5% 尚未實裝）':c.description,
    effective: changesPanel&&!partial,
    status:partial?'partial':changesPanel?'implemented':'unimplemented',
    source: 'v1',
  });});
  const shared: ClassicCollectible[] = RELICS.filter(r => (STORY_NEUTRAL_V2_IDS as readonly string[]).includes(r.id)).map(r => ({
    key: `v2:${r.id}`,
    name: r.name,
    rarity: r.rarity,
    description: r.desc,
    effective: false,
    status:'reference',
    source: 'v2-shared',
  }));
  // Same-name entries must describe the actual v1 implementation, not the stronger v2 counterpart.
  const byName = new Map<string, ClassicCollectible>();
  for (const item of [...v1, ...shared]) {
    const prev = byName.get(item.name);
    if (!prev) byName.set(item.name, item);
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'zh-Hant'));
}
