import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createServer} from 'vite';
const h=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
let checks=0; const ok=(v:any,s:string)=>{assert.ok(v,s);checks++};
try{
 const m=await h.ssrLoadModule('/src/data/qilingKits.ts');
 const soul=m.QILING_SOUL_KIT, skills=m.QILING_SKILL_KITS;
 ok(Array.isArray(soul)&&soul.length>=2,'魂印 kit ≥ 2 條（合約過濾後）');
 ok(Object.keys(skills).length===5,'5 招技能都有 kit');
 // raw 逐字對應 qilingText
 const txt=await h.ssrLoadModule('/src/data/qilingText.ts');
 const all=[...soul,...Object.values(skills).flat()];
 const src=[txt.QILING_SOUL_TEXT,...Object.values(txt.QILING_SKILL_TEXT)].join('\n');
 let mismatch=0;
 for(const e of all){const raw=e.params?.clause?.raw||'';if(raw&&!src.includes(raw))mismatch++;}
 ok(mismatch===0,'所有 raw 逐字對應原文（0 不符）');
 ok(Array.isArray(m.QILING_NEEDS_NEW_BLOCKS)&&m.QILING_NEEDS_NEW_BLOCKS.length>0,'NEEDS 登記非空');
 // effectMode 仍 registry（雙軌）
 const {DEFAULT_ELVES}=await h.ssrLoadModule('/src/data/defaultElves.ts');
 const q=DEFAULT_ELVES.find((e:any)=>String(e.id)==='5060');
 ok(q&&q.soulMark?.effectMode==='registry','魂印 effectMode 維持 registry（雙軌）');
 ok(q&&(q.skills||[]).every((s:any)=>s.effectMode==='registry'),'技能 effectMode 維持 registry');
 ok(q&&(q.skills||[]).every((s:any)=>(s.kit||[]).length>0),'技能都掛上 kit');
 console.log(`啟靈元神雙軌 Kit 遷移：${checks} 項通過（魂印 ${soul.length} 條、技能 ${Object.values(skills).flat().length} 條、NEEDS ${m.QILING_NEEDS_NEW_BLOCKS.length} 項）`);
}catch(e){console.error('✗',String(e).slice(0,300));process.exit(1)}
finally{await h.close()}
