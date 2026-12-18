import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { smallestGzip,writeChanged } from './lib/databaseCodec';
import { unpackReviewedKits } from '../src/data/packedReviewedKits';
import { gunzipSync, strFromU8 } from 'fflate';
import { expandRows, unpackJson, type PackedJson, type PackedValue } from "../src/data/packedJson";
import { assertPackedDescriptions } from './lib/packedDescriptions';

/** 機械式資料產生器：原始 JSON 留作編輯來源，執行端只載入去重版。 */
function pack(source: unknown, shortIndexCount=0): PackedJson {
  const strings: string[] = [];
  const indexes = new Map<string, number>();
  const frequencies: number[] = [];
  let countUses = shortIndexCount > 0;
  function index(text: string) {
    if (!indexes.has(text)) { indexes.set(text, strings.length); strings.push(text); }
    const id = indexes.get(text)!;
    if (countUses) frequencies[id] = (frequencies[id] || 0) + 1;
    return id;
  }
  function encode(value: any): PackedValue {
    if (typeof value === "string") return index(value);
    if (typeof value === "number") return [0, value];
    if (value === null || typeof value === "boolean") return value;
    if (Array.isArray(value)) return [1, ...value.map(encode)];
    return [2, ...Object.entries(value).flatMap(([key, item]) => [index(key), encode(item)])];
  }
  const root = encode(source);
  if (!shortIndexCount) return { strings, root };
  // 只調整字典索引，root 中的原始物件鍵、陣列與列順序均不變。
  const ids = strings.map((_, i) => i);
  const mostUsed = [...ids].sort((a, b) => frequencies[b] - frequencies[a] || a - b).slice(0,shortIndexCount);
  const promoted = new Set(mostUsed);
  const ordered = [...mostUsed, ...ids.filter(i=>!promoted.has(i))].map(i=>strings[i]);
  countUses = false;
  indexes.clear();
  ordered.forEach((text,i)=>indexes.set(text,i));
  return { strings: ordered, root: encode(source) };
}

// 描述編輯來源統一封裝。原始檔保留，執行時完整還原；不以壓縮改寫技能語意。
const descriptions = Object.fromEntries(['elfSourceText', 'skillReferences.generated', 'newElfSources', 'hamoSource']
  .map(name => [name, JSON.parse(readFileSync(`src/data/${name}.json`, 'utf8'))]));
const descriptionBytes = Buffer.from(JSON.stringify(descriptions));
const compressed = smallestGzip(descriptionBytes);
assert.deepEqual(JSON.parse(strFromU8(gunzipSync(compressed))), descriptions, '首頁描述及新精靈資料必須逐值完全相同');
const descriptionOutput = JSON.stringify({ schemaVersion: 1, gzip: compressed.toString('base64') }) + '\n';
const descriptionPath = 'src/data/descriptions.compressed.json';
if (process.argv.includes('--check')) assertPackedDescriptions(readFileSync(descriptionPath, 'utf8'), descriptions);
else writeChanged(descriptionPath, descriptionOutput);
console.log(`descriptions: ${descriptionBytes.length} → ${Buffer.byteLength(descriptionOutput)} bytes；完整還原相同。`);

function compactRows(rows: Record<string, unknown>[]) {
  const defaults: Record<string, unknown> = {};
  for (const key of Object.keys(rows[0]).filter(key => rows.every(row => Object.hasOwn(row, key)))) {
    const counts = new Map<string, number>();
    for (const row of rows) {
      const value = JSON.stringify(row[key]);
      counts.set(value, (counts.get(value) || 0) + 1);
    }
    defaults[key] = JSON.parse([...counts].sort((a, b) => b[1] - a[1])[0][0]);
  }
  return { defaults, rows: rows.map(row => Object.fromEntries(Object.entries(row).filter(([key, value]) =>
    !Object.hasOwn(defaults, key) || JSON.stringify(value) !== JSON.stringify(defaults[key]),
  ))) };
}

for (const name of ["codex", "blockLibrary"]) {
  const sourcePath = `src/data/${name}.json`;
  const outputPath = name === "codex" ? "src/data/codex.compressed.json" : "src/data/blockLibrary.packed.json";
  const source = JSON.parse(readFileSync(sourcePath, "utf8"));
  const compact = name === "codex" ? compactRows(source) : { ...compactRows(source.blocks), pools: source.pools };
  const packed = pack(compact);
  const decoded = unpackJson<typeof compact>(packed);
  const restored = name === "codex" ? expandRows(decoded) : { pools: decoded.pools, blocks: expandRows(decoded) };
  assert.deepEqual(restored, source, `${name} 全資料還原必須一致`);
  // 比較直接壓縮與字典壓縮。保留既有兩版解碼協定，省去中間字典檔。
  const encodings = [compact,packed];
  if (name === 'codex') encodings.push(pack(compact,100));
  const variants = encodings.map((value,i)=>({
    schemaVersion:i===0?1:2, gzip:smallestGzip(JSON.stringify(value)).toString("base64")
  }));
  const selected = variants.sort((a,b)=>a.gzip.length-b.gzip.length)[0];
  assert.equal(JSON.stringify(unpackReviewedKits(selected)),JSON.stringify(compact),name+' 封裝不得改變資料或走訪順序');
  const generated = JSON.stringify(selected) + "\n";
  if (process.argv.includes("--check")) {
    assert.deepEqual(unpackReviewedKits(JSON.parse(readFileSync(outputPath, "utf8"))), compact, `${name} 去重資料過期，請執行 npm run data:pack`);
  } else {
    // 此為可重現的機械式資料轉換，不修改手寫來源。
    writeChanged(outputPath, generated);
  }
  console.log(`${name}: ${Buffer.byteLength(JSON.stringify(source))} → ${Buffer.byteLength(generated)} bytes；完整還原相同。`);
}
