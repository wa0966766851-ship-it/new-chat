/** 新時代 Spine 動作（薇爾詩）：白名單、外觀綁定、出招走向對手的位移（2026-12-05）。 */
import assert from 'node:assert/strict';
import { SPINE_PET_ASSETS, spinePetBinding, spineApproachOffset } from '../src/battle/spinePetAssets';
import { PET_BUNDLES } from '../server/petAnimationCache';
for (const [id, meta] of Object.entries(SPINE_PET_ASSETS)) {
  assert.match(meta.hash, /^[a-f0-9]{32}$/); assert.match(meta.sha256, /^[a-f0-9]{64}$/); assert.ok(meta.size > 0);
  assert.equal((PET_BUNDLES as any)[id]?.hash, meta.hash, `${id} 進官方白名單`);
  assert.equal(meta.sequences.standby, 'await'); assert.equal(meta.sequences.ultimate, 'hidemove');
}
const w = { id: '5061', name: '薇爾詩' } as any;
assert.equal(spinePetBinding({ ...w, skinId: 'weiershi-original' }), 'weiershiOriginal');
assert.equal(spinePetBinding({ ...w, skinId: 'weiershi-life' }), 'weiershiLife');
assert.equal(spinePetBinding({ ...w, path: '/seer/body/4000.png' }), 'weiershiOriginal', '預設外觀依登記立繪綁定');
assert.equal(spinePetBinding({ id: '70', name: '雷伊', path: '/seer/body/70.png' } as any), null, '其他精靈不受影響');
// 位移：對手距離 1000px、每單位 50px → 落點 reach 6.4×50＝320px，走近 680px；前後 15% 漸入漸出
assert.equal(spineApproachOffset(1000, 6.4, 50, .5), 680);
assert.equal(spineApproachOffset(1000, 6.4, 50, 0), 0);
assert.equal(spineApproachOffset(1000, 6.4, 50, 1), 0);
assert.ok(spineApproachOffset(1000, 6.4, 50, .07) > 0 && spineApproachOffset(1000, 6.4, 50, .07) < 680);
assert.equal(spineApproachOffset(200, 6.4, 50, .5), 0, '對手已在落點內不移動');
console.log('Spine 動作：白名單、綁定與出招位移通過');
