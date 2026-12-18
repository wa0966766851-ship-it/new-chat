/**
 * 遠航對稱入口、預設對戰主題與獨立藏品頁（2026-12-04）。
 * v2複製項目僅供對照，不冒充已接入v1。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { classicCollectibles, STORY_NEUTRAL_V2_IDS } from '../../src/modes/interstellar/legacy/classicCollectibles';
import { RELICS } from '../../src/modes/interstellar/v2/relics';

// 1. 藏品牆：v1 + v2 故事觀無關藏品合併，去重，標示生效/未實裝。
const items = classicCollectibles();
assert.ok(items.length >= 20, `藏品數足夠：${items.length}`);
assert.ok(items.some(i => i.source === 'v1'), '含 v1 藏品');
assert.ok(items.some(i => i.source === 'v2-shared'), '含 v2 故事觀無關藏品');
const names = items.map(i => i.name);
assert.equal(new Set(names).size, names.length, '同名藏品已去重');
for (const id of STORY_NEUTRAL_V2_IDS) assert.ok(RELICS.some(r => r.id === id), `v2 仍有 ${id}（複製展示，不移除）`);
// 故事觀無關：'賈斯汀之臂'、'譜尼之袍'、'戰神之拳' 在；'星蝕之冠'、'黑太陽'、'黑日之心' 不在（屬星蝕劇情）。
assert.ok(names.includes('賈斯汀之臂') && names.includes('譜尼之袍') && names.includes('戰神之拳'), '本傳角色遺物在牆上');
assert.ok(!names.includes('星蝕之冠') && !names.includes('黑太陽') && !names.includes('黑日之心'), '星蝕劇情遺物不混入');
assert.ok(items.some(i => !i.effective), '尚未實裝的空格子有明確標示');

// 2. 首頁下半部：與上半部「星蝕迴廊」同構的對稱入口（左標題故事按鈕／右統計卡）。
const hub = await fs.promises.readFile('src/components/InterstellarExploration/InterstellarHub.tsx', 'utf8');
const entrance = fs.readFileSync('src/components/InterstellarExploration/legacy/VoyageEntrance.tsx', 'utf8');
assert.ok(hub.includes('<VoyageEntrance'), '首頁接入獨立入口');
assert.ok(entrance.includes('data-testid="expedition-hub"'), '有下半部航道區塊');
assert.ok(entrance.includes('data-testid="voyage-crew"'), '有右側統計卡／船員頭像');
assert.ok(entrance.includes('data-testid="legacy-interstellar-entry"'), '有「啟航」主按鈕');
assert.ok(entrance.includes('data-testid="legacy-collectibles-entry"'), '有「藏品」次按鈕');
// 與上半部同構：相同的 grid 骨架、roman→大標題→Ornament→故事 p→按鈕群。
const lower = entrance;
assert.ok(lower.includes('grid ecl-md:grid-cols-[1fr_auto] gap-10 items-center'), '下半部與上半部相同的 grid 骨架');
assert.ok(lower.includes('Voyage Expedition') && lower.includes('bt-title') && lower.includes('<Ornament'), '左側標題結構與上半部同構');
assert.ok(lower.includes('bt-panel p-6 w-full ecl-md:w-72'), '右側統計卡與上半部同構');
assert.ok(lower.includes('data-battle-theme="default"') && !lower.includes('vy-root'), '沿用預設對戰主題');
const directory=fs.readFileSync('src/components/InterstellarExploration/ExpeditionDirectory.tsx','utf8');
assert.ok(directory.includes('data-testid="future-expeditions"'), '下方保留擴展位置');
// 藏品已移到獨立分頁，主頁不再攤開藏品牆。
assert.ok(!lower.includes('data-testid="classic-collectibles"'), '主頁無攤開的藏品牆');
const collectiblesPage = hub.slice(hub.indexOf('menu === "legacy-collectibles"'));
assert.ok(collectiblesPage.includes('data-testid="classic-collectibles"'), '藏品在獨立分頁');
assert.ok(collectiblesPage.includes('bt-title text-4xl'), '藏品分頁使用預設對戰主題');
// 上方那行小字按鈕已移除。
assert.ok(!hub.includes('>舊版星際探索（經典）</button>'), '上方小字按鈕已取消');
assert.ok(hub.includes('role="alertdialog"') && hub.includes('autoFocus'), '放棄確認對話有 alertdialog 與取消紐聚焦');
const legacyHub = await fs.promises.readFile('src/components/InterstellarExploration/legacy/VoyageLaunchView.tsx', 'utf8');
assert.ok(legacyHub.includes('data-testid="legacy-back"'), '舊版返回按鈕有 testid');

// 3. NPC 頭像檔案存在且為 PNG。
for (const key of ['luojie', 'pate', 'xixi', 'ailisi', 'suk']) {
  const p = `public/seer/npc/${key}.png`;
  assert.ok(fs.existsSync(p), `缺頭像 ${key}`);
  assert.equal(fs.readFileSync(p).subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${key} 為 PNG`);
}
for(const item of items.filter(x=>x.source==='v2-shared')) assert.equal(item.status,'reference');
assert.equal(items.find(x=>x.key==='v1:six_wing')?.status,'unimplemented');
console.log('遠航入口：對稱骨架、預設主題、獨立藏品頁、擴展空間及真實效果標示通過');
