import assert from 'node:assert/strict';
import {createServer} from 'vite';
const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},resolve:{preserveSymlinks:true},server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
try{
 const r=await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
 const {hasRegisteredSkill,hasRegisteredSoul}=await server.ssrLoadModule('/src/effects/registryMetadata.ts');
 const actual=r.getSoulMarkRegistry();
 const {DEFAULT_ELVES}=await server.ssrLoadModule('/src/data/defaultElves.ts');
 const {describeExecution}=await server.ssrLoadModule('/src/blocks/audit.ts');
 let n=0;
 for(const elf of DEFAULT_ELVES){
  assert.equal(hasRegisteredSoul(elf.name),!!actual[elf.name],elf.name);
  const live={skill:r.hasSkillHandler,soul:(name:string)=>!!actual[name]};
  assert.deepEqual(describeExecution({elf}),describeExecution({elf},live),elf.name+'魂印來源完全一致');n++;
  for(const skill of elf.skillPool||elf.skills){assert.equal(hasRegisteredSkill(skill.name),r.hasSkillHandler(skill.name),skill.name);assert.deepEqual(describeExecution({elf,skill}),describeExecution({elf,skill},live),skill.name+'來源完全一致');n++;}
 }
 console.log(`✓ ${n}個效果：唯讀索引與實際註冊表／執行來源完全一致`);
}finally{await server.close();}
