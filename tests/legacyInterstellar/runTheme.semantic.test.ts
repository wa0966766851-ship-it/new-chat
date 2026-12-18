/**
 * 舊版跑圖頁（LegacyInterstellarRun）對戰風 UI 與地圖導航標示（2026-12-04）。
 * 一、根節點使用 voyage-ui + data-battle-theme="default"（與對戰介面同主題）。
 * 二、overlay 內層面板由 voyageUi.css 映射到 --bt-*（不再有 bg-slate-900/border-amber-500 硬編碼外觀）。
 * 三、地圖節點明確標示「目前位置／可前往／已走過／無法前往」，並有圖例。
 * 四、右側節點面板列出「可前往目的地」與燃料消耗，燃料不足時停用。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const run = fs.readFileSync('src/components/InterstellarExploration/legacy/LegacyInterstellarRun.tsx', 'utf8');
const css = fs.readFileSync('src/components/InterstellarExploration/legacy/voyageUi.css', 'utf8');

// 一、主題
assert.ok(run.includes('voyage-ui voyage-run'), '根節點使用 voyage-ui voyage-run');
assert.ok(run.includes('data-battle-theme="default"'), '使用對戰預設主題');

// 二、overlay 內層映射
for (const rule of ['[data-voyage-overlay] > div:last-child', '--bt-bg', '--bt-line', '--bt-radius']) {
  assert.ok(css.includes(rule), `voyageUi.css 應有 ${rule}`);
}
assert.ok(css.includes('.voyage-ui .bg-slate-900') && css.includes('.voyage-ui .rounded-xl'), '舊 Tailwind 色與大圓角已映射');
assert.ok(!/className="[^"]*bg-slate-900 border-amber-500\/30 rounded-xl/.test(run), '交易所等面板不再使用整串舊樣式');

// 三、地圖節點狀態 + 圖例
for (const state of ['current', 'available', 'occupied', 'locked']) {
  assert.ok(run.includes(`data-node-state={isCurrent ? 'current' : isAvailable ? 'available' : isOccupied ? 'occupied' : 'locked'}`)
    || run.includes(`'${state}'`), `節點有 ${state} 狀態`);
}
assert.ok(run.includes('voyage-node-current'), '目前位置有專屬樣式');
assert.ok(run.includes('voyage-node-available'), '可前往有專屬樣式');
assert.ok(run.includes('voyage-node-current-ring'), '目前位置有脈動光環');
assert.ok(run.includes('voyage-node-available-ring'), '可前往有虛線提示環');
assert.ok(run.includes('aria-current={isCurrent ? \'step\' : undefined}'), '目前位置有 aria-current');
assert.ok(run.includes('data-testid="voyage-map-legend"'), '有節點狀態圖例');
assert.ok(css.includes('.voyage-node-current') && css.includes('.voyage-node-available') && css.includes('.voyage-legend'), 'CSS 有節點狀態與圖例');

// 四、可前往目的地清單
assert.ok(run.includes('data-testid="voyage-destinations"'), '右側面板有可前往目的地清單');
assert.ok(run.includes('data-testid={`voyage-destination-${node.id}`}'), '每個目的地有按鈕');
assert.ok(run.includes('nodeTravelCost(currentNode, n)'), '目的地以 nodeTravelCost 計算燃料');
assert.ok(run.includes('const affordable = fuel >= (cost as number)'), '燃料不足時停用');
assert.ok(run.includes('目前位置'), 'tooltip 標示目前位置');
assert.ok(run.includes('可前往（'), 'tooltip 標示可前往與燃料');

console.log('舊版跑圖頁：對戰風主題、overlay 映射、節點狀態標示與可前往目的地清單通過');
