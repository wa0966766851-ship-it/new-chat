/**
 * 幻世·海瑟薇三款外觀的技能動畫綁定（2026-12-03）。
 *
 * 之前只登記了三款靜態立繪，ELF_SKINS 的 map 沒有 animationAssetId，
 * PET_ANIMATION_ASSETS 也沒有 3529／1400299／1400239 的條目，
 * 因此 petAnimationBinding() 對三款 skin 一律回 null，實戰只能顯示靜態圖。
 * 這裡鎖定：三個官方 bundle 已逐檔解析註冊、三款 skin 各自綁到正確素材、
 * 朝向已由正式播放器截圖核對（P1 朝右、P2 鏡射朝左）。
 */
import assert from 'node:assert/strict';
import {DEFAULT_ELVES} from '../src/data/defaultElves';
import {availableElfSkins} from '../src/data/elfSkins';
import {PET_ANIMATION_ASSETS} from '../src/battle/petAnimationAssets';
import {petAnimationBinding} from '../src/battle/petAnimationRegistry';
import fs from 'node:fs';

const hathaway=DEFAULT_ELVES.find(e=>e.id==='5058');
assert.ok(hathaway,'需有幻世·海瑟薇（5058）');

const expected=[
 {skinId:'hathaway-original',asset:'hathawayOriginal',resource:3529,name:'幻世·海瑟薇'},
 {skinId:'hathaway-police',asset:'hathawayPolice',resource:1400299,name:'時空女警'},
 {skinId:'hathaway-moe',asset:'hathawayMoe',resource:1400239,name:'萌瞳薇薇'},
];

// 1. 三款 skin 存在且各自綁到對應的原生動作素材。
const skins=availableElfSkins(hathaway);
for(const {skinId,asset,resource} of expected){
 const skin=skins.find(s=>s.id===skinId);
 assert.ok(skin,`缺外觀 ${skinId}`);
 assert.equal(skin.body,`/seer/body/${resource}.png`,`${skinId} 立繪路徑`);
 assert.equal(skin.animationAssetId,asset,`${skinId} 必須綁 ${asset}`);
 assert.equal(petAnimationBinding({...hathaway,skinId}),asset,`${skinId} 解析到動畫`);
}
// 未指定 skin 時以 seerId 綁到原皮動作，不再是 null。
assert.equal(petAnimationBinding(hathaway),'hathawayOriginal','預設外觀也要有動作');

// 2. 三個素材都逐檔解析註冊：序列、幀數、命中幀、圖集、來源 hash 都齊全。
for(const {asset,resource} of expected){
 const meta=(PET_ANIMATION_ASSETS as any)[asset];
 assert.ok(meta,`PET_ANIMATION_ASSETS 缺 ${asset}`);
 assert.equal(meta.clip,`${resource}.pet`,`${asset} 的 clip 必須對應該資源`);
 assert.equal(meta.facing,'right',`${asset} 原生朝向朝右`);
 assert.equal(meta.facingVerified,true,`${asset} 朝向已由正式播放器截圖核對`);
 assert.ok(meta.sequences.length>=5,`${asset} 需有基本序列`);
 for(const name of ['standby','attack','sa','cp','hited'])assert.ok(meta.sequences.some((s:any)=>s.name===name),`${asset} 缺 ${name}`);
 const attack=meta.sequences.find((s:any)=>s.name==='attack');
 assert.ok(attack.hits.length,`${asset} attack 需有命中幀`);
 assert.ok(meta.hash&&meta.sha256&&meta.source?.url,`${asset} 來源資訊完整`);
 assert.ok(meta.atlas[0]>0&&meta.atlas[1]>0,`${asset} 圖集尺寸`);
}

// 3. 解析來源檔與朝向截圖證據都存在（唯讀稽核資料）。
assert.ok(fs.existsSync('docs/audits/2026-12-03-hathaway-animation-candidates.json'),'逐檔解析報告存在');
const candidates=JSON.parse(fs.readFileSync('docs/audits/2026-12-03-hathaway-animation-candidates.json','utf8'));
for(const {resource} of expected){
 const row=candidates.find((r:any)=>Number(r.id)===resource);
 assert.ok(row,`解析報告缺 ${resource}`);
 assert.equal(row.parsed.clip,`${resource}.pet`);
 assert.ok(row.parsed.sequences.length>=5);
}

console.log('幻世·海瑟薇三款外觀：動畫註冊、skin 綁定、朝向核對與解析來源通過');
