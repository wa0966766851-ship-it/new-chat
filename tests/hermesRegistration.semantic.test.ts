/**
 * 夢境之神.赫爾墨斯（5059）正式註冊驗收（2026-12-04）。
 *
 * 其他 AI 寫了模組與測試，但資料沒進 packed／manifest／atlas 時實際遊戲看不到。
 * 這裡鎖定從原始資料 → packed → 執行期名冊 → 圖鑑 → 戰鬥註冊表的整條鏈。
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { DEFAULT_ELVES } from '../src/data/defaultElves';
import { unpackReviewedKits } from '../src/data/packedReviewedKits';
import { NEW_ELF_SEEDS } from '../src/data/newElfDefinitions';
import { SOUL_MARK_MAPPING } from '../src/effects/battleEventRegistry';
import { HERMES_FIFTH_SKILLS } from '../src/effects/hermesFifths';
import { petAnimationBinding } from '../src/battle/petAnimationRegistry';
import { createServer } from 'vite';

// 1. 執行期名冊
const hermes = DEFAULT_ELVES.find(e => e.id === '5059');
assert.ok(hermes, '5059 必須在可出戰名冊');
assert.equal(hermes.name, '夢境之神.赫爾墨斯');
assert.equal(hermes.type, '遠古.超能');
assert.deepEqual(hermes.baseStats, { hp: 186, atk: 70, def: 112, spatk: 152, spdef: 112, speed: 145 });
assert.equal(Object.values(hermes.baseStats).reduce((a, b) => a + b, 0), 777, '種族值總和 777');
assert.equal(hermes.skills.length, 5, '主要技能五招（第五只裝一招）');
assert.equal(hermes.skillPool.length, 6, '技能池含兩招第五備選');
assert.equal(hermes.soulMark.badgeChar, '夢', '魂印單字代表');
assert.equal(hermes.soulMark.name, '夢', '魂印名稱一致');

// 2. packed 資料（遊戲實際載入的來源）
for (const [file, label] of [['src/data/newElves.packed.json', '新精靈'], ['src/data/defaultElfSeeds.packed.json', '預設精靈']] as const) {
  const packed = JSON.parse(fs.readFileSync(file, 'utf8'));
  const list = unpackReviewedKits(packed) as any[];
  assert.ok(Array.isArray(list), `${label} 封裝可解包`);
  const found = list.find((e: any) => e.id === '5059' || e.name === '夢境之神.赫爾墨斯');
  assert.ok(found, `${label} 封裝含 5059`);
  assert.equal(found.skills.length, 5, `${label} 封裝技能數`);
}
assert.ok(NEW_ELF_SEEDS.some(s => (s as any).name === '夢境之神.赫爾墨斯'), 'NEW_ELF_SEEDS 含赫爾墨斯');

// 3. 精靈總數與圖鑑
const manifest = fs.readFileSync('docs/精靈清單_權威事實源.md', 'utf8');
assert.match(manifest, /5059 \| 夢境之神\.赫爾墨斯/, '權威清單含 5059');
const rosterManifest=JSON.parse(fs.readFileSync('arena-test/out/elf-manifest.json','utf8'));
assert.equal(rosterManifest.total,rosterManifest.counts.loaded,'完整名冊口徑一致');
assert.match(manifest,/完整名冊/,'權威文件列明完整名冊');
assert.ok(rosterManifest.elves.some((e:any)=>e.id==='5059'),'完整名冊含赫爾墨斯');
const atlasIndex = JSON.parse(fs.readFileSync('encyclopedia/catalog/index.json', 'utf8'));
assert.ok(atlasIndex.find((e: any) => e.id === '5059'), '獨立圖鑑含 5059');
assert.equal(JSON.parse(fs.readFileSync('encyclopedia/catalog/version.json','utf8')).count,atlasIndex.length,'圖鑑版本計數與圖鑑索引一致');
assert.ok(fs.existsSync('encyclopedia/catalog/5059.json'), '5059 展示檔存在');

// 4. 戰鬥註冊表
assert.equal(SOUL_MARK_MAPPING['5059'], 'handleHermesSoulMark', '魂印 handler 映射');
assert.equal(SOUL_MARK_MAPPING['夢境之神.赫爾墨斯'], 'handleHermesSoulMark', '魂印名稱映射');
// 註冊表需要 vite import.meta.glob，用 SSR 模組載入（既有 tests 同做法）。
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const registry = await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  const soul = registry.getSoulMarkRegistry();
  assert.ok(soul['5059'] && soul['夢境之神.赫爾墨斯'], '魂印 handler 以 id 與名稱都可解析');
  const skills = registry.getBattleSkillRegistry();
  for (const name of ['滅跡', '夢隱天幕', '創世殘卷', '夢隱見花枯', '神殞.無終奇談', '神殞.碎夢無疆']) {
    assert.ok(skills[name], `技能註冊表含 ${name}`);
  }
} finally { await server.close(); }
assert.equal(Object.keys(HERMES_FIFTH_SKILLS).length, 2, '兩招第五技能都註冊');

// 5. 動畫綁定（兩款 skin 各自綁原生動作，不是只登記靜態圖）
const base = petAnimationBinding(hermes);
assert.ok(base && base !== 'rey70', '預設外觀有動畫綁定');
for (const skin of [{ skinId: 'hermes-original' }, { skinId: 'hermes-dream' }]) {
  const binding = petAnimationBinding({ ...hermes, ...skin } as any);
  assert.ok(binding, `${skin.skinId} 有動畫綁定`);
}

console.log('赫爾墨斯註冊：packed、名冊、圖鑑、manifest、戰鬥註冊表與動畫綁定通過');
