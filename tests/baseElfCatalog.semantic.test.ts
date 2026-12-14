/**
 * 底層邏輯精靈（原始內建基底）唯讀展示（2026-12-04）。
 * 基底是 SEED_ELVES：玩家覆寫／刪除隱藏／封裝校正之前的原始資料，
 * 提供預設值與舊存檔校正，不是可出戰名冊（DEFAULT_ELVES）。
 */
import assert from 'node:assert/strict';
import { baseElfCatalog } from '../src/data/defaultElfSeedsSource';
import { DEFAULT_ELVES } from '../src/data/defaultElves';

const base = baseElfCatalog();
assert.ok(base.length > 0, '有內建基底');
assert.ok(base.length >= DEFAULT_ELVES.length - 5, '基底數量與名冊相近（差異來自延後載入）');

// 唯讀投影：欄位完整、id 帶 base: 前綴避免與名冊衝突、source 標記。
for (const entry of base) {
  assert.ok(entry.key.startsWith('base:'), `${entry.name} key 前綴`);
  assert.equal(entry.source, 'builtin');
  assert.ok(entry.name, `${entry.key} 有名稱`);
  assert.ok(Array.isArray(entry.skillNames), `${entry.name} 技能陣列`);
  assert.ok(Object.values(entry.baseStats).every(n => Number.isFinite(n) && n >= 0), `${entry.name} 數值有效`);
  assert.equal(typeof entry.hasSoulMark, 'boolean');
}

// 投影不回寫：呼叫兩次結果一致、不共用基底物件。
const again = baseElfCatalog();
assert.deepEqual(again, base, '投影穩定');
again[0].name = '竄改';
assert.notEqual(baseElfCatalog()[0].name, '竄改', '回傳物件不影響基底');

// 圖鑑 UI 有唯讀入口、預設收合。
const enc = await (await import('node:fs/promises')).readFile('src/components/Encyclopedia.tsx', 'utf8');
// 2026-12-05 效能：完整種子原碼改在展開時才載入（BaseElfCatalogList 延後載入）。
assert.ok(/lazy\(\(\) => import\('\.\/encyclopedia\/BaseElfCatalogList'\)\)/.test(enc), '圖鑑延後載入基底清單');
// 2026-12-12 效能：清單改讀預先產生的摘要，不再靜態載入整份種子與 Kit；摘要必須與基底一致（過期時 data:kit-pack 重產）。
assert.ok((await (await import('node:fs/promises')).readFile('src/components/encyclopedia/BaseElfCatalogList.tsx', 'utf8')).includes('baseElfCatalog.generated.json'), '圖鑑引用基底摘要');
assert.deepEqual(JSON.parse(await (await import('node:fs/promises')).readFile('src/data/baseElfCatalog.generated.json', 'utf8')), base, '基底摘要與 SEED_ELVES 同步（不同步請執行 npm run data:kit-pack）');
assert.ok(enc.includes('data-testid="base-elf-section"'), '圖鑑有基底區塊');
assert.ok(enc.includes('<details'), '基底區塊預設收合');
assert.ok(enc.includes('非可出戰名冊'), '明確標示唯讀');

console.log('底層邏輯精靈：唯讀投影、base: 前綴隔離、不回寫與圖鑑唯讀入口通過');
