/**
 * 原生動畫顯示倍率分析（2026-11-30）：比較各官方素材的待機身體框（尺寸基準 refH）、
 * 出招序列相對待機的最大外框倍數，以及身體圖塊的紋理密度（圖集像素／網格單位）。
 * 戰鬥把待機身體框拉到同一顯示高度：refH 小或紋理密度低的舊素材會被放大更多、出招外框也跟著變大、畫質下降。
 * 只讀素材；用法：node --import tsx scripts/analyze_pet_display_scale.ts [cacheRoot] [顯示高度]
 */
import fs from 'node:fs';
import path from 'node:path';
import {parseBundleCore,loadMaterialBundle} from '@seer-pet-anim/swf-bundle/parse';
import {MaterialResolver} from '@seer-pet-anim/swf-bundle';
import {PET_ANIMATION_ASSETS,PET_MATERIAL_BUNDLE} from '../src/battle/petAnimationAssets';
import {bodyTiles,nativeBodyBounds,nativeRestBounds} from '../src/battle/petAnimationGeometry';
async function main(){
const root=process.argv[2]||JSON.parse(fs.readFileSync('launcher/animation-source.local.json','utf8')).cacheRoot;
const display=Number(process.argv[3]||300);
const file=(hash:string)=>path.join(root,hash.slice(0,2),hash,'__data');
const resolver=new MaterialResolver();
const material=fs.readFileSync(file(PET_MATERIAL_BUNDLE.hash));
await loadMaterialBundle(material.buffer.slice(material.byteOffset,material.byteOffset+material.byteLength),resolver);
const rows:any[]=[];
for(const [key,meta] of Object.entries(PET_ANIMATION_ASSETS) as [string,any][]){
 if(meta.custom||!meta.hash)continue;
 const f=file(meta.hash);if(!fs.existsSync(f))continue;
 const id=String(meta.clip||'').replace(/\.pet$/,'');
 try{
  const clip:any=await parseBundleCore(fs.readFileSync(f),id,resolver,{needAtlas:false});
  const standby=clip.sequences.find((s:any)=>s.name==='standby')?.frames||[];
  const rest=nativeRestBounds(standby.map((x:any)=>x.mesh));if(!rest)continue;
  const tiles=bodyTiles(standby.map((x:any)=>x.mesh));
  const refH=rest.bottom-rest.top,refW=rest.right-rest.left;
  // 紋理密度：待機首幀每個身體圖塊的 (UV 高度×圖集高) / 網格高度 的中位數。
  const mesh=standby.find((x:any)=>nativeBodyBounds(x.mesh))?.mesh;const dens:number[]=[];
  for(let i=0;mesh&&i+7<mesh.positions.length;i+=8){
   const ys=[1,3,5,7].map(j=>mesh.positions[i+j]),vs=[1,3,5,7].map(j=>mesh.uvs[i+j]);
   const h=Math.max(...ys)-Math.min(...ys),v=(Math.max(...vs)-Math.min(...vs))*clip.atlasHeight;
   if(h>0.01&&v>0)dens.push(v/h);
  }
  dens.sort((a,b)=>a-b);const density=dens.length?dens[Math.floor(dens.length/2)]:NaN;
  let attackSpan=0;
  for(const seq of clip.sequences){if(!['attack','sa','cp'].includes(seq.name))continue;
   for(const fr of seq.frames){const b=nativeBodyBounds(fr.mesh,tiles)??nativeBodyBounds(fr.mesh);if(b)attackSpan=Math.max(attackSpan,(b.bottom-b.top)/refH,(b.right-b.left)/Math.max(refW,1));}}
  const scale=display/refH;
  rows.push({key,id:Number(id),name:meta.name,atlas:`${clip.atlasWidth}x${clip.atlasHeight}`,refH:+refH.toFixed(3),scale:+scale.toFixed(2),density:+density.toFixed(2),
   upscale:+(scale/(density||1)).toFixed(2),attackSpan:+attackSpan.toFixed(2),battleScale:meta.battleScale??1});
 }catch(e){rows.push({key,error:String(e).slice(0,80)});}
}
rows.sort((a,b)=>(a.id||0)-(b.id||0));
console.log(JSON.stringify(rows));
}
void main();
