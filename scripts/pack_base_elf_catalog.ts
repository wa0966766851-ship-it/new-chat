/**
 * 2026-12-12 效能：百科「內建基底清單」只需要名字／技能名／種族值摘要，
 * 原本為此靜態載入整份種子原碼與所有精靈 Kit（約 1.37 MB）。改在 data:kit-pack 預先算好摘要。
 * `--check` 只比對，不寫檔（測試用）。
 */
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {baseElfCatalog} from '../src/data/defaultElfSeedsSource';

const path = 'src/data/baseElfCatalog.generated.json';
const data = baseElfCatalog();
const text = JSON.stringify(data) + '\n';
if (process.argv.includes('--check')) assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), JSON.parse(text), '內建基底清單摘要過期：執行 npm run data:kit-pack');
else writeFileSync(path, text);
console.log(`內建基底清單摘要：${data.length} 隻，${Buffer.byteLength(text)} bytes`);
