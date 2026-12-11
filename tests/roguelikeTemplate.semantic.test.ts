/** 肉鴿主題模板（2026-12-05）：兩個既有模式與範例主題都符合模板，且描述與實際資料一致。 */
import assert from 'node:assert/strict';
import { themeIssues } from '../src/modes/roguelike/template';
import { ROGUELIKE_THEMES, ECLIPSE_THEME, VOYAGE_THEME } from '../src/modes/roguelike/themes';
import { NODE_META } from '../src/modes/interstellar/v2/content';
import { generateLayerMap } from '../src/modes/interstellar/legacy/map';
for (const t of ROGUELIKE_THEMES) assert.deepEqual(themeIssues(t), [], t.name);
assert.ok(ECLIPSE_THEME.nodes.every(n => n in NODE_META), '星蝕節點都在 NODE_META');
const legacyTypes = new Set(generateLayerMap(1).map((n: any) => n.type));
const VOYAGE_MAP: Record<string, string> = { heal: 'rest', event_chance: 'event', event_destiny: 'destiny' };
for (const type of legacyTypes) assert.ok(VOYAGE_THEME.nodes.includes((VOYAGE_MAP[type] ?? type) as any), `遠航節點 ${type} 有對應`);
assert.notEqual(ECLIPSE_THEME.storage.run, VOYAGE_THEME.storage.run, '兩模式局存檔隔離');
assert.notEqual(ECLIPSE_THEME.storage.meta, VOYAGE_THEME.storage.meta, '兩模式永久進度隔離');
assert.deepEqual(themeIssues({ ...VOYAGE_THEME, currencies: [{ id: 'beans', name: '賽爾豆' }] }), ['依距離移動的地圖需要燃料']);
console.log('肉鴿主題模板：星蝕迴廊、遠航航道與環境探勘範例通過');
// 部件歸屬：對戰介面通用、星蝕局內頁面專屬，且列出的路徑都存在
{
  const { TEMPLATE_PARTS } = await import('../src/modes/roguelike/template');
  const { existsSync } = await import('node:fs');
  const scope = (id: string) => TEMPLATE_PARTS.find(p => p.id === id)!.scope;
  if (scope('battle-ui') !== 'common' || scope('eclipse-pages') !== 'eclipse') throw Error('部件歸屬錯誤');
  for (const p of TEMPLATE_PARTS) for (const f of p.files) if (!existsSync(f)) throw Error(`不存在：${f}`);
}
