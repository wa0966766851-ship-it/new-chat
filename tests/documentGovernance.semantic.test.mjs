import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { inflateRawSync } from 'node:zlib';
import { resolve } from 'node:path';
const root=resolve(import.meta.dirname,'..');
const read=p=>readFileSync(resolve(root,p),'utf8');
const rules=read('AGENTS.md');
assert.match(rules,/禁止新增精靈專屬 registry/);
assert.match(rules,/現行工作清單/);
assert.doesNotMatch(rules,/不是 57|必須搬遷至該精靈的專屬 effects 註冊表/);
assert.match(read('arena-test/gen_elf_manifest.mts'),/import\(['"]\.\.\/tools\/gen_elf_facts\.mjs['"]\)/);
assert.doesNotMatch(read('arena-test/gen_elf_manifest.mts'),/writeFileSync/);
const facts=read('docs/精靈清單_權威事實源.md');
const manifest=JSON.parse(read('arena-test/out/elf-manifest.json'));
assert.equal(manifest.total,manifest.counts.loaded);
assert.equal(manifest.elves.length,manifest.counts.loaded);
assert.equal(Object.values(manifest.soulModes).reduce((a,b)=>a+b,0),manifest.counts.loaded);
assert.match(facts,/基礎名冊/);
assert.match(facts,/完整名冊/);
assert.match(read('docs/README.md'),/現行工作清單/);
assert.match(read('docs/現行工作清單.md'),/session-d9ed4bd8-8313-42c7-a4e8-adfb5a455da5/);
assert.match(read('docs/現行工作清單.md'),/session-758665e8-b2d8-42c3-a3cd-458e0289f6c5/);
// 封存檔的每一筆原文需與索引雜湊一致，不只檢查 ZIP 存在。
const archive=readFileSync(resolve(root,'docs/archive/歷史開發紀錄_20261210.zip'));
const manifestRows=JSON.parse(read('docs/archive/history-manifest.json').replace(/^\uFEFF/,''));
const eocd=archive.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
assert.ok(eocd>=0,'ZIP 結尾');
const count=archive.readUInt16LE(eocd+10),entries=new Map();let offset=archive.readUInt32LE(eocd+16);
for(let n=0;n<count;n++){
 assert.equal(archive.readUInt32LE(offset),0x02014b50);
 const method=archive.readUInt16LE(offset+10),size=archive.readUInt32LE(offset+20),nameLength=archive.readUInt16LE(offset+28),extra=archive.readUInt16LE(offset+30),comment=archive.readUInt16LE(offset+32),local=archive.readUInt32LE(offset+42);
 const name=archive.subarray(offset+46,offset+46+nameLength).toString('utf8');
 const start=local+30+archive.readUInt16LE(local+26)+archive.readUInt16LE(local+28);
 const payload=archive.subarray(start,start+size);
 entries.set(name,method===8?inflateRawSync(payload):payload);
 offset+=46+nameLength+extra+comment;
}
assert.equal(entries.size,manifestRows.length+1);
for(const row of manifestRows){
 const data=entries.get(row.path);assert.ok(data,row.path);
 assert.equal(data.length,row.bytes,row.path);
 assert.equal(createHash('sha256').update(data).digest('hex').toUpperCase(),row.sha256,row.path);
 if(!row.kept)assert.equal(existsSync(resolve(root,row.path)),false,'已歸檔不得重生舊指示 '+row.path);
}
assert.match(read('docs/archive/註冊表模式_完整舊版_AGENTS_826f5cc.md'),/註冊表模式 \(Registry Pattern\)/);
assert.match(read('docs/guides/精靈建立與動畫整合流程.md'),/petAnimationAssets\.ts/);
assert.match(read('docs/README.md'),/精靈建立與動畫整合流程/);
assert.match(rules,/精靈建立與動畫整合流程/);
console.log('開發治理守護：Kit-only、名冊唯一產生器、雙口徑、現行入口、歷史文件排除通過');
