import {createServer} from 'vite';
import {readFileSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},resolve:{preserveSymlinks:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
try{
 const r=await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
 const data={skills:Object.keys(r.getBattleSkillRegistry()).sort(),souls:Object.keys(r.getSoulMarkRegistry()).sort()};
 const file='src/data/effectRegistryMetadata.json';
 if(process.argv.includes('--check'))assert.deepEqual(JSON.parse(readFileSync(file,'utf8')),data,'註冊表能力索引需重新產生');
 else writeFileSync(file,JSON.stringify(data)+'\n');
 console.log(`註冊表唯讀索引：${data.skills.length}個技能、${data.souls.length}個魂印入口；與實際註冊表一致`);
}finally{await server.close();}
