import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { gzipSync } from "node:zlib";

type Chunk = { file: string; imports?: string[]; isEntry?: boolean };
const dist = resolve(process.argv[2] || "dist");
const manifest = JSON.parse(readFileSync(resolve(dist, ".vite/manifest.json"), "utf8")) as Record<string, Chunk>;
const entry = Object.entries(manifest).find(([, chunk]) => chunk.isEntry);
assert.ok(entry, "請先建置，產生前端載入清單");
const initial = new Set<string>();
function visit(key: string) {
  if (initial.has(key)) return;
  initial.add(key);
  for (const imported of manifest[key].imports || []) visit(imported);
}
visit(entry[0]);
for (const key of initial) {
  assert.ok(!/vendor-blockly|blockly-core-|codexRegistry|blockLibrary|abilityRegistry|KitEffectBuilder|ElfBlocklyPanel|cardTemplates|EffectLibraryModal|ControlHubPanel|EvNaturePanel|ResistancePanel|TypeMatchupPanel|InscriptionModal|importedElves|data\/imported\//.test(key),
    `首頁不應提前載入未開啟的效果工具／設定／調校面板：${key}`);
}
// 匯入精靈（API 匯入的資料與打包檔）只能經動態 import 取得：首頁初始區塊不得含其模組或其特有字串。
for (const key of initial) {
  const text = readFileSync(resolve(dist, manifest[key].file), "utf8");
  assert.ok(!text.includes("匯入精靈資料版本不相容"), `首頁初始區塊不應內含匯入精靈資料模組：${key}`);
  assert.ok(!text.includes("staged_arena_"), `首頁初始區塊不應內含階段競技場精靈資料模組：${key}`);
}
assert.ok(Object.entries(manifest).some(([key,chunk])=>/reviewedKits\.deferred/.test(key)&&!initial.has(key)&&chunk.isDynamicEntry),'競技場圖紙應隨精靈延後載入');
assert.ok(Object.entries(manifest).some(([key, chunk]) => /stagedArenaElves/.test(key) && !initial.has(key) && chunk.isDynamicEntry), "階段競技場精靈應為獨立的延後載入區塊");
assert.ok(Object.entries(manifest).some(([key, chunk]) => /importedElves/.test(key) && !initial.has(key) && chunk.isDynamicEntry), "匯入精靈應為獨立的延後載入區塊");
const entryBytes = statSync(resolve(dist, entry[1].file)).size;
assert.ok(entryBytes < 480_000, `首頁主區塊超過480 kB回歸預算：${entryBytes}`);
for (const [key, chunk] of Object.entries(manifest)) {
  if (/codexRegistry|blockLibraryData|blockly-core-|vendor-blockly/.test(key)) {
    assert.ok(statSync(resolve(dist, chunk.file)).size < 500_000, `效果／積木區塊超過500 kB預算：${key}`);
  }
}
// Include every JS chunk, not just Blockly/data: a new page must not silently
// bring back the warning after the homepage has been reduced.
for (const [key, chunk] of Object.entries(manifest)) {
  assert.ok(statSync(resolve(dist, chunk.file)).size < 500_000, `JS 區塊超過500 kB預算：${key}`);
}
// Vite's page manifest omits Worker chunks. Include those assets so background
// modules cannot evade the same limit applied to pages.
const jsAssets = readdirSync(resolve(dist, "assets")).filter(file => file.endsWith(".js"));
for (const file of jsAssets) {
  assert.ok(statSync(resolve(dist, "assets", file)).size < 500_000, `頁面／Worker JS 區塊超過500 kB預算：${file}`);
}
console.log(`全部 ${jsAssets.length} 個頁面／Worker JS 區塊均低於500 kB。`);

// 精靈動作（pixi／Unity 解碼／圖像編解碼／@seer-pet-anim）只在使用者切到「精靈動作」且真的要播放時才動態載入：
// 首頁初始區塊不得含它們，也不得靜態引入它們。500 kB 上限不設例外：最大的 vendor-pet-pixi 已拆為獨立區塊。
for (const key of initial) {
  assert.ok(!/vendor-pet|PetActionSprite|HomePetActionLayer|swf-renderer|swf-bundle/.test(`${key} ${manifest[key].file}`), `首頁初始區塊不得含精靈動作依賴：${key}`);
}
assert.ok(Object.entries(manifest).some(([key, chunk]) => /PetActionSprite/.test(key) && chunk.isDynamicEntry && !initial.has(key)), "PetActionSprite 應為獨立的延後載入區塊");

// 區塊之間不得有「靜態引入循環」：manualChunks 把互相依賴的套件拆到不同區塊時，ES 模組循環會讓先求值的區塊
// 在對方尚未初始化前就使用它（Cannot access 'x' before initialization），精靈動作會永遠載入失敗。
{
  const deps = new Map<string, string[]>();
  for (const file of jsAssets) {
    const text = readFileSync(resolve(dist, "assets", file), "utf8");
    const list = new Set<string>();
    for (const match of text.matchAll(/(?:from|import)\s*"\.\/([^"]+\.js)"/g)) if (jsAssets.includes(match[1])) list.add(match[1]);
    deps.set(file, [...list]);
  }
  const state = new Map<string, 1 | 2>();
  const stack: string[] = [];
  const visitChunk = (file: string) => {
    if (state.get(file) === 2) return;
    if (state.get(file) === 1) assert.fail(`區塊間存在靜態引入循環：${[...stack.slice(stack.indexOf(file)), file].join(" -> ")}`);
    state.set(file, 1); stack.push(file);
    for (const dep of deps.get(file) || []) visitChunk(dep);
    stack.pop(); state.set(file, 2);
  };
  for (const file of jsAssets) visitChunk(file);
  console.log("區塊間無靜態引入循環。");
}

// buffer-setup（把 Buffer 設到 globalThis）必須與 buffer 同在最先求值的共用塊；@jimp 等模組求值時就讀全域 Buffer。
for (const pattern of [/^vendor-pet-shared-/, /^ai-vendor-(?!image)/]) {
  const file = jsAssets.find(name => pattern.test(name));
  assert.ok(file, `找不到 ${pattern} 區塊`);
  assert.ok(/\.Buffer\|\|\(\w+\.Buffer=\w+\.Buffer\)/.test(readFileSync(resolve(dist, "assets", file), "utf8")), `${file} 必須含 buffer-setup（全域 Buffer 設定），否則 image 區塊先求值時 Buffer 未定義`);
}
let initialBytes = 0;
for (const key of initial) {
  const bytes = readFileSync(resolve(dist, manifest[key].file));
  initialBytes += bytes.length;
  console.log(`${manifest[key].file}: ${(bytes.length / 1000).toFixed(2)} kB / gzip ${(gzipSync(bytes).length / 1000).toFixed(2)} kB`);
}
// 20261012：匯入精靈（資料＋打包檔）與階段競技場精靈（stagedArenaElves＋heavyweights.json）已改為延後載入（loadImportedElves），
// 首頁初始 JS 964.2 → 955.1 → 938.4 kB；預算由 960 kB 降為 950 kB（餘裕約 11.6 kB）。
// 20261029：v1.2.0（次數免疫六色系、四龍治癒追加效果、印記圖示映射、公告版本說明、背包／編成場景擴充）讓初始圖
// 938.4 → 960.5 kB（index +26.7 kB、battleHelpers +8.9 kB，分散於 54 檔的功能碼，無單一可延後肥塊）；
// 預算由 950 kB 調升為 970 kB（餘裕約 9.5 kB），待後續新一輪延後載入再降回。
// 20261212：舊版外框延後載入（桌面閒置預載）：948.2 → 840.5 kB；預算降回 900 kB（餘裕約 60 kB）。
assert.ok(initialBytes < 900_000, `首頁初始 JS 超過900 kB回歸預算：${initialBytes}`);
console.log(`首頁靜態 JS 總量 ${(initialBytes / 1000).toFixed(2)} kB；延後載入與主區塊大小回歸檢查通過。`);

/** 首頁已下載的共用模組只算一次；頁面各自檢查新增的靜態依賴。 */
function staticDependencies(keys: readonly string[]) {
  const found = new Set<string>();
  function add(key: string) {
    if (found.has(key)) return;
    const chunk = manifest[key];
    assert.ok(chunk, `缺少建置區塊：${key}`);
    found.add(key);
    for (const dependency of chunk.imports || []) add(dependency);
  }
  for (const key of keys) add(key);
  return found;
}

const routeLimits: Record<string, number> = {
  'src/components/BattleScreen.tsx': 2_700_000,
  'src/components/BlocklyBuilder.tsx': 2_300_000,
  'src/components/EffectConnectionControls.tsx': 2_100_000,
  'src/components/ElfBlocklyPanel.tsx': 2_100_000,
  // 編輯器本頁有 30+ 個必要的靜態 import（面板／驗證／描述／計算），是已知重量頁；
  // 給略高於實測的額度，仍能在未來膨脹時攔下。
  'src/components/ElfEditor.tsx': 1_350_000,
  // 官方效果查詢頁 lazy 掛在 OpCodePanel 下，靜態依賴含整份百科唯讀模組群；
  // 赫爾墨斯註冊後實測約1.16 MB。沿用其他重量頁做法給明確額度（非放寬通用 500 kB 區塊上限），
  // 仍攔截未來異常膨脹。
  'src/components/OfficialEffectCatalogPanel.tsx': 1_300_000,
  'src/components/KitEffectBuilder.tsx': 1_550_000,
  'src/components/LazyBlockProgramView.tsx': 2_100_000,
  'src/components/ReusableEffectLibrary.tsx': 2_100_000,
  'src/components/TestRunnerPage.tsx': 350_000,
  // 世界首領（共鬥）在按下開打時才載入的戰鬥引擎：與 BattleScreen 同一套引擎，編成頁本身維持一般 800 kB 上限。
  'src/battle/raidEngine.ts': 2_800_000,
};
const ROUTE_LIMIT = 800_000;
const assetSizes = new Map<string, {raw: number; gzip: number}>();
function measure(keys: Iterable<string>, alreadyLoaded?: ReadonlySet<string>) {
  let raw = 0, gzip = 0;
  const unique = new Set<string>();
  for (const key of keys) {
    if (alreadyLoaded?.has(key)) continue;
    const file = manifest[key].file;
    if (unique.has(file) || !file.endsWith('.js')) continue;
    unique.add(file);
    let size = assetSizes.get(file);
    if (!size) {
      const data = readFileSync(resolve(dist, file));
      size = {raw: data.length, gzip: gzipSync(data).length};
      assetSizes.set(file, size);
    }
    raw += size.raw;
    gzip += size.gzip;
  }
  return {raw, gzip};
}

function routeChunk(source: string) {
  if (manifest[source]) return source;
  const name = source.split('/').at(-1)?.replace(/\.[^.]+$/, '');
  const match = Object.keys(manifest).find(key => manifest[key].isDynamicEntry && manifest[key].file.startsWith(`assets/${name}-`));
  assert.ok(match, `缺少頁面入口：${source}`);
  return match;
}
const routes = new Map(Object.keys(manifest).filter(key => /^src\//.test(key) && manifest[key].isDynamicEntry).map(key => [key,key]));
for (const source of Object.keys(routeLimits)) routes.set(source,routeChunk(source));
const battleChunk = routeChunk('src/components/BattleScreen.tsx');
const battlePanels = new Set(['src/components/ElfReadOnlyProfile.tsx', 'src/components/StatusInspector.tsx',
  'src/components/battle/BattleResult.tsx', 'src/components/BattleEndDialog.tsx', 'src/components/battle/BattleLoadoutDetails.tsx', 'src/components/StatusBadgePanel.tsx']);
// These dialogs only open inside a mounted battle. Charge their added dependencies
// to the dialog and the shared engine to BattleScreen, which is checked separately.
// 2026-12-12：舊版外框改為延後載入；戰鬥畫面一律掛在舊版外框內（App.tsx：view === 'battle' 走 LegacyShell），
// 因此開戰時外框依賴必已載入，計入 BattleScreen 會重複收費。
const shellLoaded = new Set([...initial, ...staticDependencies([routeChunk('src/shell/LegacyShell.tsx')])]);
const battleLoaded = new Set([...shellLoaded, ...staticDependencies([battleChunk])]);
const pageRows = [...routes].map(([key,chunk]) => {
  const deps = staticDependencies([chunk]);
  const limit = routeLimits[key] ?? ROUTE_LIMIT;
  const size = measure(deps, battlePanels.has(key) ? battleLoaded : key === 'src/components/BattleScreen.tsx' ? shellLoaded : initial);
  assert.ok(size.raw < limit, `${key} 初次開啟的依賴超過預算：${size.raw} / ${limit} bytes`);
  if (key === 'src/components/TestRunnerPage.tsx') {
    assert.ok(!deps.has(battleChunk), '自動測試應在按下開始後才載入戰鬥');
  }
  return {key, ...size, limit};
});

const firstScreen = measure(staticDependencies([
  entry[0], routeChunk('src/shell/AegisShell.tsx'), 'src/shell/scenes/LobbyScene.tsx', 'src/data/importedElves.ts',
  'src/data/stagedArenaElves.ts', 'src/data/reviewedKits.deferred.json',
]));
// 2026-12-05：維持 1,240,000 原預算（航行日誌 NoticeSheet 與 releaseNotes 改為點擊後延後載入）。
assert.ok(firstScreen.raw < 1_240_000, `首次首頁與名冊依賴超過預算：${firstScreen.raw} / 1240000 bytes`);
console.log(`首次首頁與名冊：${(firstScreen.raw/1000).toFixed(1)} kB / gzip ${(firstScreen.gzip/1000).toFixed(1)} kB。`);
for (const {key,raw,gzip,limit} of pageRows.sort((a,b)=>b.raw-a.raw)) {
  console.log(`${key}: ${(raw/1000).toFixed(1)} / ${limit/1000} kB，餘裕 ${((limit-raw)/1000).toFixed(1)} kB，gzip ${(gzip/1000).toFixed(1)} kB`);
}
