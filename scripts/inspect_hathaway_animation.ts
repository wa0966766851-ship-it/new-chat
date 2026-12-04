/**
 * 唯讀解析海瑟薇三款外觀的官方原生動作（2026-12-03）。
 * 只讀本機 U 端快取，不修改／複製來源；解析結果寫回候選 JSON 供人工核對與註冊。
 * 用法：node --import tsx scripts/inspect_hathaway_animation.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {parseBundleCore,loadMaterialBundle} from '@seer-pet-anim/swf-bundle/parse';
import {MaterialResolver} from '@seer-pet-anim/swf-bundle';
import {PET_MATERIAL_BUNDLE} from '../src/battle/petAnimationAssets';

const file='docs/audits/2026-12-03-hathaway-animation-candidates.json';
const rows=JSON.parse(fs.readFileSync(file,'utf8'));
const root=JSON.parse(fs.readFileSync('launcher/animation-source.local.json','utf8')).cacheRoot;
const materialPath=path.join(root,PET_MATERIAL_BUNDLE.hash.slice(0,2),PET_MATERIAL_BUNDLE.hash,'__data');
const mat=fs.readFileSync(materialPath);
const resolver=new MaterialResolver();
await loadMaterialBundle(mat.buffer.slice(mat.byteOffset,mat.byteOffset+mat.byteLength),resolver);

for(const row of rows){
 const local=path.join(root,row.path.slice(0,2),row.path,'__data');
 if(!fs.existsSync(local))throw Error('缺少來源 bundle：'+local);
 const data=fs.readFileSync(local);
 if(data.length!==row.fileSize)throw Error(`來源大小不符 ${row.id}: ${data.length} != ${row.fileSize}`);
 const sha=crypto.createHash('sha256').update(data).digest('hex');
 const clip=await parseBundleCore(data,`${row.id}.pet`,resolver,{needAtlas:false});
 row.localFile=local;
 row.sha256=sha;
 row.parsed={
  clip:`${row.id}.pet`,
  fps:clip.frameRate,
  atlas:[clip.atlasWidth,clip.atlasHeight],
  sequences:clip.sequences.map(s=>({name:s.name,frames:s.frames.length,hits:s.frames.flatMap((f,i)=>f.labels.includes('action_hit')?[i]:[])})),
 };
 console.log(JSON.stringify({id:row.id,sha256:sha,...row.parsed}));
}
fs.writeFileSync(file,JSON.stringify(rows,null,2)+'\n');
