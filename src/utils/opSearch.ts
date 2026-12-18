/** 搜尋只合併同義詞，不更動積木代號或執行語意。 */
const ALIASES: Record<string, readonly string[]> = {
  consecutive_power:['連續使用','累積威力','威力上限','換招重置','下場重置'],
  formula_damage_floor: ['公式最低傷害','傷害不少於','傷害不低於','正常減傷護盾免疫'],
  clear_turn: ['消除回合類效果', '正面', '負面', '中性', '正負兼具'],
  dmg_mod: ['增傷', '減傷', '傷害提升', '傷害降低'],
  dmg_mod_turns: ['增傷', '減傷', '傷害提升', '傷害降低', '所受傷害', '令對手造成的傷害'],
  flat_reduction_turns: ['固定減傷', '傷害固定減少', '所受傷害'],
  damage_cap_turns: ['傷害上限', '傷害不超過'],
  dmg_cap_turns: ['傷害上限', '傷害不超過'],
  immune_status_turns: ['免疫異常', '免控', '抵擋異常'],
  immune_status_count: ['免疫異常', '次數免疫', '抵擋異常'],
  cure_status: ['解除異常', '淨化'],
  heal: ['恢復體力', '回血'],
  survive_uses: ['免死', '保命', '致死保留', '次數'],
  survive_turns: ['免死', '保命', '致死保留', '回合'],
  seal_fatal_resist: ['幻滅', '保命封印'],
};
const DAMAGE_SCOPED = new Set(['dmg_mod', 'dmg_mod_turns', 'flat_reduction_turns', 'damage_cap_turns', 'dmg_cap_turns']);
export function operationSearchTerms(op: string): string {
  return [...(ALIASES[op] || []), ...(DAMAGE_SCOPED.has(op) ? ['全部', '攻擊', '物理', '特殊', '技能', '非真實', '固定', '百分比', '真實'] : [])].join(' ');
}
export function normalizeOpSearch(text: string): string {
  return text.normalize('NFKC').toLowerCase().replace(/對方/g, '對手').replace(/生命值/g, '體力')
    .replace(/清除/g, '消除').replace(/回復/g, '恢復');
}
export function matchesOpQuery(document: string, query: string): boolean {
  const text = normalizeOpSearch(document);
  return normalizeOpSearch(query).trim().split(/\s+/).filter(Boolean).every(word => text.includes(word));
}
