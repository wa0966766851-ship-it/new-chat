import { FINAL_ACT } from '../interstellar/v2/content';
import { RUN_KEY_V2 } from '../interstellar/v2/engine';
import { DIFFICULTY_MODIFIERS } from '../../data/interstellarData';
import { LEGACY_META_KEY, LEGACY_RUN_KEY, V2_META_KEY } from '../interstellar/legacy/meta';
import type { RoguelikeTheme } from './template';

/** 星蝕迴廊：模板的主幹（流程、存檔、生命、藏品、首領特性都以它為準）。 */
export const ECLIPSE_THEME: RoguelikeTheme = {
  id: 'eclipse', name: '星蝕迴廊', battleSkin: 'eclipse',
  storage: { run: RUN_KEY_V2, meta: V2_META_KEY },
  map: { kind: 'random-route', acts: FINAL_ACT, columns: 7 },
  nodes: ['combat', 'elite', 'boss', 'event', 'shop', 'rest', 'treasure', 'altar', 'mystery'],
  currencies: [{ id: 'beans', name: '賽爾豆' }, { id: 'shards', name: '星晶' }, { id: 'lives', name: '生命' }],
  roster: { activeCap: 6, warehouse: true, supplyHealsWarehouse: false, defeat: 'lives' },
  recruit: { kind: 'token', stickyOffer: true },
  collectiblePool: 'eclipse-relics',
  difficulty: { kind: 'n-level' },
  battlefield: { fieldId: 'eclipse' },
};
/** 遠航航道（舊版救回）：保留可複用的玩法零件——燃料星圖、銀行、成長艙、命運歧路、券級招募、難度詞綴。 */
export const VOYAGE_THEME: RoguelikeTheme = {
  id: 'voyage', name: '遠航航道', battleSkin: 'default',
  storage: { run: LEGACY_RUN_KEY, meta: LEGACY_META_KEY },
  map: { kind: 'fixed-layer', layers: 6, travel: 'fuel-distance' },
  nodes: ['combat', 'elite', 'boss', 'event', 'shop', 'rest', 'bank', 'growth', 'destiny'],
  currencies: [{ id: 'beans', name: '賽爾豆' }, { id: 'diamonds', name: '鑽石' }, { id: 'fuel', name: '燃料' }, { id: 'vouchers', name: '招募令' }],
  roster: { activeCap: 6, warehouse: true, supplyHealsWarehouse: true, defeat: 'all-owned-dead' },
  recruit: { kind: 'voucher-tier', stickyOffer: true },
  collectiblePool: 'classic-collectibles',
  difficulty: { kind: 'modifiers', ids: DIFFICULTY_MODIFIERS.map(m => m.id) },
  battlefield: { fieldId: 'duel' },
};
/** 範例：用模板組一個新主題（環境探勘）——每個節點帶自己的場地環境。只是描述，尚未開放遊玩。 */
export const ENVIRONMENT_SURVEY_EXAMPLE: RoguelikeTheme = {
  id: 'survey', name: '環境探勘（範例）', battleSkin: 'default',
  storage: { run: 'ROGUE_SURVEY_RUN', meta: 'ROGUE_SURVEY_META' },
  map: { kind: 'random-route', acts: 4, columns: 6 },
  nodes: ['combat', 'elite', 'boss', 'environment', 'rest', 'shop', 'growth'],
  currencies: [{ id: 'beans', name: '賽爾豆' }, { id: 'lives', name: '生命' }],
  roster: { activeCap: 6, warehouse: true, supplyHealsWarehouse: true, defeat: 'lives' },
  recruit: { kind: 'token', stickyOffer: true },
  collectiblePool: 'eclipse-relics',
  difficulty: { kind: 'modifiers', ids: ['high_gravity', 'weak_body'] },
  battlefield: { fieldId: 'duel', environment: 'per-node' },
};
export const ROGUELIKE_THEMES = [ECLIPSE_THEME, VOYAGE_THEME, ENVIRONMENT_SURVEY_EXAMPLE];
