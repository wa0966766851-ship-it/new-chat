/**
 * 2026-11-24 噩夢圖示（裂鏡多手意象，原「未命名異常」，2026-12-02 定名）呈現驗收：
 * 2026-12-03：使用無損WebP；噩夢已接入正式異常規則，圖示沿用使用者提供的原圖。
 */
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { createServer } from 'vite';

const server = await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]}, server: { middlewareMode: true, hmr: false, watch: null }, appType: 'custom', logLevel: 'silent' });
try {
  const { statusVisual, UNKNOWN_EFFECT_ICON } = await server.ssrLoadModule('/src/battle/effectIcons.ts');
  const {StatusRegistry}=await server.ssrLoadModule('/src/effects/statusRegistry.ts');
  const source=JSON.parse(readFileSync(resolve('src/data/hathawaySource.json'),'utf8'));
  const visual = statusVisual('噩夢');
  assert.ok(visual, '噩夢有視覺設定');
  assert.equal(visual!.icon, '/status-icons/噩夢.webp', '圖示路徑正確');
  assert.equal(visual!.category,'WEAKENING');
  assert.ok(visual!.desc?.includes('衍化類異常'));
  assert.equal(visual!.desc,source.statuses['噩夢'],'圖標說明與海瑟薇原文逐字一致');
  assert.equal(StatusRegistry['噩夢'].description,source.statuses['噩夢'],'狀態定義共用原文');
  assert.deepEqual(StatusRegistry['噩夢'].categories,['WEAKENING','EVOLUTIONARY'],'弱化、衍化兩種分類都保留');
  assert.equal(StatusRegistry['沉睡'].description,source.statuses['沉睡']);
  assert.notEqual(visual!.icon, UNKNOWN_EFFECT_ICON, '不是佔位圖');
  const file = resolve('public', 'status-icons', '噩夢.png');
  assert.ok(existsSync(file), '圖示檔存在');
  const bytes = readFileSync(file);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', '是有效 PNG');
  const webp=readFileSync(resolve('public','status-icons','噩夢.webp'));
  assert.equal(webp.subarray(0,4).toString(),'RIFF');assert.equal(webp.subarray(8,12).toString(),'WEBP');
  assert.ok(webp.length<bytes.length);
  // 未接入規則：未知的異常名仍回 null（不因這張圖而憑空多一個狀態）
  assert.equal(statusVisual('不存在異常XYZ'), null, '不建立新異常規則');
  console.log('噩夢圖示：無損WebP、分類與描述通過；原始PNG保留');
} finally {
  await server.close();
}
