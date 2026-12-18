/** Offline mesh review. Does not open a browser or control the desktop.
 * CPU reference only: alpha/colour and facing can be inspected; GPU blend/stencil need player acceptance.
 */
import fs from 'node:fs';
import path from 'node:path';
import {PNG} from 'pngjs';
import {parseBundleCore,loadMaterialBundle} from '@seer-pet-anim/swf-bundle/parse';
import {MaterialResolver} from '@seer-pet-anim/swf-bundle';
import {PET_MATERIAL_BUNDLE} from '../src/battle/petAnimationAssets';
const rows=JSON.parse(fs.readFileSync('docs/audits/2026-12-03-hermes-animation-candidates.json','utf8'));
const root=JSON.parse(fs.readFileSync('launcher/animation-source.local.json','utf8')).cacheRoot;
const mat=fs.readFileSync(path.join(root,PET_MATERIAL_BUNDLE.hash.slice(0,2),PET_MATERIAL_BUNDLE.hash,'__data'));
const resolver=new MaterialResolver();await loadMaterialBundle(mat.buffer.slice(mat.byteOffset,mat.byteOffset+mat.byteLength),resolver);
const out='.seer-cache/hermes-animation';fs.mkdirSync(out,{recursive:true});
for(const row of rows){
 const clip=await parseBundleCore(fs.readFileSync(row.localFile),`${row.id}.pet`,resolver);
 const atlas=clip.atlasPixels!;
 const samples=clip.sequences.flatMap(s=>[...new Set([0,...s.frames.flatMap((f,i)=>f.labels.includes('action_hit')?[i]:[])])].map(i=>({name:s.name,index:i,mesh:s.frames[i].mesh})));
 const cell=384,sheet=new PNG({width:cell*samples.length,height:cell*2});
 for(const [column,sample] of samples.entries()){
  const m=sample.mesh,xs=Array.from(m.positions).filter((_,i)=>i%2===0),ys=Array.from(m.positions).filter((_,i)=>i%2===1);
  const bounds=[Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)],cx=(bounds[0]+bounds[2])/2,cy=(bounds[1]+bounds[3])/2;
  const scale=(cell-24)/Math.max(bounds[2]-bounds[0],bounds[3]-bounds[1]);
  // Source uses +X and -Y, matching the native player's transform.
  for(let side=0;side<2;side++)for(let q=0;q<m.positions.length/2;q+=4){
   const p=Array.from(m.positions.slice(q*2,q*2+8),(v,i)=>i%2?cell/2-(v-cy)*scale:cell/2+(v-cx)*scale*(side?-1:1));
   const uv=m.uvs.slice(q*2,q*2+8),ax=p[2]-p[0],ay=p[3]-p[1],bx=p[6]-p[0],by=p[7]-p[1],det=ax*by-ay*bx;if(Math.abs(det)<1e-8)continue;
   for(let y=Math.max(0,Math.floor(Math.min(p[1],p[3],p[5],p[7])));y<Math.min(cell,Math.ceil(Math.max(p[1],p[3],p[5],p[7])));y++)
   for(let x=Math.max(0,Math.floor(Math.min(p[0],p[2],p[4],p[6])));x<Math.min(cell,Math.ceil(Math.max(p[0],p[2],p[4],p[6])));x++){
    const dx=x+.5-p[0],dy=y+.5-p[1],s=(dx*by-dy*bx)/det,t=(ax*dy-ay*dx)/det;if(s<0||s>1||t<0||t>1)continue;
    const u=uv[0]+s*(uv[2]-uv[0])+t*(uv[6]-uv[0]),v=uv[1]+s*(uv[3]-uv[1])+t*(uv[7]-uv[1]);
    const sx=Math.max(0,Math.min(atlas.width-1,Math.floor(u*atlas.width))),sy=Math.max(0,Math.min(atlas.height-1,Math.floor(v*atlas.height)));
    const at=(sy*atlas.width+sx)*4,a=atlas.rgba[at+3]/255*m.mulColors[q*4+3];if(a<=0)continue;
    const dst=((side*cell+y)*sheet.width+column*cell+x)*4,old=sheet.data[dst+3]/255,alpha=a+old*(1-a);
    for(let c=0;c<3;c++){const color=Math.max(0,Math.min(255,atlas.rgba[at+c]*m.mulColors[q*4+c]+m.addColors[q*4+c]*255));sheet.data[dst+c]=(color*a+sheet.data[dst+c]*old*(1-a))/alpha;}
    sheet.data[dst+3]=alpha*255;
   }
  }
 }
 fs.writeFileSync(`${out}/${row.id}-source-and-mirror.png`,PNG.sync.write(sheet));
 fs.writeFileSync(`${out}/${row.id}-samples.json`,JSON.stringify(samples.map(({name,index})=>({name,index})),null,2));
 console.log(row.id,'rendered',samples.length,'samples; source upper row / mirror lower row');
}
