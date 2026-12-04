import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {expandRows,type PackedRows} from '../src/data/packedJson';
import {unpackReviewedKits} from '../src/data/packedReviewedKits';

// 保留既有字典格式與全部原文；執行端再用gzip封裝，減少戰鬥首次載入。
const dictionary=readFileSync('src/data/codex.packed.json','utf8');
const source=JSON.parse(readFileSync('src/data/codex.json','utf8'));
const packed={schemaVersion:2,gzip:gzipSync(dictionary,{level:9}).toString('base64')};
const restored=expandRows(unpackReviewedKits<PackedRows<Record<string,unknown>>>(packed));
assert.deepEqual(restored,source,'百科執行資料還原後必須逐值相同');
const path='src/data/codex.compressed.json';
if(process.argv.includes('--check'))assert.deepEqual(unpackReviewedKits(JSON.parse(readFileSync(path,'utf8'))),unpackReviewedKits(packed));
else writeFileSync(path,JSON.stringify(packed)+'\n');
console.log(`百科字典無損壓縮：${Buffer.byteLength(dictionary)} → ${Buffer.byteLength(JSON.stringify(packed))} bytes，${source.length}條逐值相同`);
