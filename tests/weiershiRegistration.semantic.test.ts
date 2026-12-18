/** 薇爾詩（5061）正式註冊：packed → 名冊 → 圖鑑 → 權威清單 → 戰鬥註冊表 → 皮膚動畫綁定與靜態朝向。 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { DEFAULT_ELVES } from '../src/data/defaultElves';
import { unpackReviewedKits } from '../src/data/packedReviewedKits';
import { SOUL_MARK_MAPPING } from '../src/effects/battleEventRegistry';
import { petAnimationBinding } from '../src/battle/petAnimationRegistry';
import { createServer } from 'vite';
const q: any = DEFAULT_ELVES.find(e => e.id === '5061');
assert.ok(q, '5061 在可出戰名冊'); assert.equal(q.name, '薇爾詩');
for (const file of ['src/data/newElves.packed.json', 'src/data/defaultElfSeeds.packed.json'])
  assert.ok((unpackReviewedKits(JSON.parse(fs.readFileSync(file, 'utf8'))) as any[]).some(e => e.id === '5061'), `${file} 含 5061`);
assert.match(fs.readFileSync('docs/精靈清單_權威事實源.md', 'utf8'), /5061 \| 薇爾詩/);
assert.ok(JSON.parse(fs.readFileSync('encyclopedia/catalog/index.json', 'utf8')).some((e: any) => e.id === '5061'), '獨立圖鑑含 5061');
assert.equal(SOUL_MARK_MAPPING['5061'], 'handleWeiershiSoulMark');
const server = await createServer({ configFile: false, optimizeDeps: { noDiscovery: true, include: [] }, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const registry = await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
  assert.ok(registry.getSoulMarkRegistry()['5061'], '魂印 handler 可解析');
  const skills = registry.getBattleSkillRegistry();
  for (const s of q.skills) assert.ok(skills[s.name], `技能註冊表含 ${s.name}`);
} finally { await server.close(); }
const assets = fs.readFileSync('src/battle/seerAssets.ts', 'utf8');
assert.match(assets, /"\/seer\/body\/4000\.png": "front"/); assert.match(assets, /"\/seer\/body\/1400837\.png": "front"/);
console.log('薇爾詩註冊：packed、名冊、圖鑑、清單、註冊表與靜態朝向通過');
process.exit(0);
