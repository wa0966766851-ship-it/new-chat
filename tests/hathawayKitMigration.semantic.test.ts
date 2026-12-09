import assert from 'node:assert/strict';
import {createServer} from 'vite';
const h=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
let checks=0; const ok=(v:any,s:string)=>{assert.ok(v,s);checks++};
try{
 const m=await h.ssrLoadModule('/src/data/hathawayKits.ts');
 const soul=m.HATHAWAY_SOUL_KIT, skills=m.HATHAWAY_SKILL_KITS;
 ok(Array.isArray(soul)&&soul.length>0,'魂印 kit 非空');
 ok(Object.keys(skills).length===5,'5 招技能都有 kit');
 const {DEFAULT_ELVES}=await h.ssrLoadModule('/src/data/defaultElves.ts');
 const elf=DEFAULT_ELVES.find((e:any)=>String(e.id)==='5058');
 ok(elf&&elf.soulMark?.effectMode==='registry','effectMode 維持 registry');
 ok(elf&&(elf.skills||[]).every((s:any)=>(s.kit||[]).length>0),'技能都掛 kit');
 ok(Array.isArray(m.HATHAWAY_NEEDS_NEW_BLOCKS)&&m.HATHAWAY_NEEDS_NEW_BLOCKS.length>0,'NEEDS 登記非空');
 console.log(`幻世海瑟薇雙軌 Kit 遷移：${checks} 項通過（魂印 ${soul.length} 條、技能 ${Object.values(skills).flat().length} 條、NEEDS ${m.HATHAWAY_NEEDS_NEW_BLOCKS.length} 項）`);
}catch(e){console.error('✗',String(e).slice(0,300));process.exit(1)}
finally{await h.close()}
