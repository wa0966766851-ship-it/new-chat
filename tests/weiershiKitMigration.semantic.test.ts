import assert from 'node:assert/strict';
import {createServer} from 'vite';
const h=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
let checks=0; const ok=(v:any,s:string)=>{assert.ok(v,s);checks++};
try{
 const m=await h.ssrLoadModule('/src/data/weiershiKits.ts');
 const soul=m.WEIERSHI_SOUL_KIT, skills=m.WEIERSHI_SKILL_KITS;
 ok(Array.isArray(soul)&&soul.length>=5,'魂印 kit ≥ 5 條（合約過濾後）');
 ok(Object.keys(skills).length===6,'6 招技能都有 kit');
 const txt=await h.ssrLoadModule('/src/data/weiershiText.ts');
 const all=[...soul,...Object.values(skills).flat()];
 const src=[txt.WEIERSHI_SOUL_TEXT,...Object.values(txt.WEIERSHI_SKILL_TEXT)].join('\n');
 let mismatch=0;for(const e of all){const raw=e.params?.clause?.raw||'';if(raw&&!src.includes(raw))mismatch++;}
 ok(mismatch===0,'所有 raw 逐字對應原文（0 不符）');
 ok(Array.isArray(m.WEIERSHI_NEEDS_NEW_BLOCKS)&&m.WEIERSHI_NEEDS_NEW_BLOCKS.length>0,'NEEDS 登記非空');
 const {DEFAULT_ELVES}=await h.ssrLoadModule('/src/data/defaultElves.ts');
 const w=DEFAULT_ELVES.find((e:any)=>String(e.id)==='5061');
 ok(w&&w.soulMark?.effectMode==='registry','effectMode 維持 registry');
 ok(w&&(w.skills||[]).every((s:any)=>(s.kit||[]).length>0),'技能都掛 kit');
 console.log(`薇爾詩雙軌 Kit 遷移：${checks} 項通過（魂印 ${soul.length} 條、技能 ${Object.values(skills).flat().length} 條、NEEDS ${m.WEIERSHI_NEEDS_NEW_BLOCKS.length} 項）`);
}catch(e){console.error('✗',String(e).slice(0,300));process.exit(1)}
finally{await h.close()}
