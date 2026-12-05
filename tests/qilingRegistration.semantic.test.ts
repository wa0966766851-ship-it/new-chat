/** 啟靈元神（5060）正式註冊：packed → 名冊 → 圖鑑 → 權威清單 → 戰鬥註冊表 → 皮膚動畫綁定與靜態朝向。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_ELVES } from '../src/data/defaultElves';
import { unpackReviewedKits } from '../src/data/packedReviewedKits';
import { SOUL_MARK_MAPPING } from '../src/effects/battleEventRegistry';
import { petAnimationBinding } from '../src/battle/petAnimationRegistry';
import { createServer } from 'vite';
const q = DEFAULT_ELVES.find(e => e.id === '5060');
assert.ok(q, '5060 在可出戰名冊'); assert.equal(q.name, '啟靈元神');
for (const file of ['src/data/newElves.packed.json', 'src/data/defaultElfSeeds.packed.json'])
  assert.ok((unpackReviewedKits(JSON.parse(fs.readFileSync(file, 'utf8'))) as any[]).some(e => e.id === '5060'), `${file} 含 5060`);
assert.match(fs.readFileSync('docs/精靈清單_權威事實源.md', 'utf8'), /5060 \| 啟靈元神/);
assert.ok(JSON.parse(fs.readFileSync('encyclopedia/catalog/index.json', 'utf8')).some((e: any) => e.id === '5060'), '獨立圖鑑含 5060');
assert.equal(SOUL_MARK_MAPPING['5060'], 'handleQilingSoulMark');
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const registry = await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  assert.ok(registry.getSoulMarkRegistry()['5060'], '魂印 handler 可解析');
  const skills = registry.getBattleSkillRegistry();
  for (const s of q.skills) assert.ok(skills[s.name], `技能註冊表含 ${s.name}`);
} finally { await server.close(); }
for (const skinId of ['qiling-summer', 'qiling-winter']) assert.ok(petAnimationBinding({ ...q, skinId } as any), `${skinId} 有動畫綁定`);
const assets = fs.readFileSync('src/battle/seerAssets.ts', 'utf8');
assert.match(assets, /"\/seer\/body\/1400396\.png": "right"/); assert.match(assets, /"\/seer\/body\/1400427\.png": "front"/);
console.log('啟靈元神註冊：packed、名冊、圖鑑、清單、註冊表、皮膚動畫與朝向通過');
process.exit(0);
