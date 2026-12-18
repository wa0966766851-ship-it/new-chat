import {smallestGzip,writeChanged} from './lib/databaseCodec';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unpackReviewedKits} from '../src/data/packedReviewedKits';

export const legacyNames = ['legacyBuiltinDescriptions','legacyBuiltinSignatures','legacyCorruptedReyDefinitions',
  'legacyCorruptedReyDesktop','legacyDimensionalDragon','legacyDimensionalDragonWrappers',
  'legacyJiuqingDefinitions','legacyReyDescriptions','legacySoulKitFingerprints'] as const;
const source = Object.fromEntries(legacyNames.map(name=>[name,JSON.parse(readFileSync(`src/data/${name}.json`,'utf8'))]));
const raw = JSON.stringify(source);
const packed = {schemaVersion:1,gzip:smallestGzip(raw).toString('base64')};
assert.deepEqual(unpackReviewedKits(packed),source);
const path='src/data/legacyCorrections.packed.json';
if(process.argv.includes('--check')) assert.deepEqual(unpackReviewedKits(JSON.parse(readFileSync(path,'utf8'))),source);
else writeChanged(path,JSON.stringify(packed)+'\n');
console.log(`舊存檔相容資料無損深比較：${Buffer.byteLength(raw)} → ${Buffer.byteLength(JSON.stringify(packed))} bytes`);
