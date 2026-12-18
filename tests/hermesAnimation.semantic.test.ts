import assert from 'node:assert/strict';
import fs from 'node:fs';
import {createHash} from 'node:crypto';
import {HERMES_SEED} from '../src/data/hermes';
import {availableElfSkins} from '../src/data/elfSkins';
import {PET_ANIMATION_ASSETS} from '../src/battle/petAnimationAssets';
import {petAnimationBinding,registerPetPlayer,registerPetTimings,readyPetTiming,observePetPlayback,reportPetPlayback} from '../src/battle/petAnimationRegistry';
import {BODY_SOURCE_FACING,mirrorSourceFacing,typeIconUrls} from '../src/battle/seerAssets';
import type {Elf} from '../src/types';
const rows=JSON.parse(fs.readFileSync('docs/audits/2026-12-03-hermes-animation-candidates.json','utf8'));
const elf={...HERMES_SEED,battleId:'hermes-animation-test',maxHp:100,currentHp:100,calculatedStats:HERMES_SEED.baseStats} as Elf;
assert.equal(petAnimationBinding(elf),'hermesOriginal');
for(const [skinId,key,id,hits] of [
 ['hermes-original','hermesOriginal',2102,[46,25,19]],
 ['hermes-dream','hermesDream',3420,[15,44,17]],
] as const){
 const skin=availableElfSkins(elf).find(s=>s.id===skinId)!;
 assert.ok(skin);assert.equal(skin.animationAssetId,key);
 const meta=PET_ANIMATION_ASSETS[key],row=rows.find((r:any)=>r.id===id);
 assert.equal(petAnimationBinding({...elf,skinId}),key);
 assert.equal(meta.body,skin.body);assert.equal(meta.clip,`${id}.pet`);
 assert.equal(meta.fps,25);assert.deepEqual(meta.sequences,row.parsed.sequences);
 assert.deepEqual(meta.atlas,row.parsed.atlas);
 assert.equal(meta.hash,row.path);assert.equal(meta.sha256,row.sha256);
 // CI may not have the user's optional U-client cache; never require a private absolute path.
 if(fs.existsSync(row.localFile))assert.equal(createHash('sha256').update(fs.readFileSync(row.localFile)).digest('hex'),meta.sha256);
 for(const [i,name] of ['attack','sa','cp'].entries()){
  const sequence=meta.sequences.find(s=>s.name===name)!;
  assert.deepEqual(sequence.hits,[hits[i]]);
  assert.ok(sequence.hits[0]<sequence.frames-1,'hit occurs before completion');
 }
 for(const area of ['body','head'])assert.equal(fs.readFileSync(`public/seer/${area}/${id}.png`).subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(BODY_SOURCE_FACING[skin.body],'left');assert.equal(meta.facing,'right');
 assert.equal(mirrorSourceFacing(meta.facing,'p1'),false);assert.equal(mirrorSourceFacing(meta.facing,'p2'),true);
 // Different sides and appearances cannot share timing or release each other's pending hit.
 const view={...elf,skinId},events:string[]=[];
 const stop=registerPetPlayer('p1',view),off=observePetPlayback('p1',view,e=>events.push(e.type));
 const undo=registerPetTimings('p1',view,{sa:{hit:hits[1]/25*1000,duration:meta.sequences.find(s=>s.name==='sa')!.frames/25*1000}});
 assert.equal(readyPetTiming('p2',view,'sa'),undefined);
 assert.equal(readyPetTiming('p1',view,'sa')!.hit,hits[1]/25*1000);
 reportPetPlayback('p2',view,{sequence:'sa',type:'marker',marker:{name:'action_hit'}});assert.deepEqual(events,[]);
 reportPetPlayback('p1',view,{sequence:'sa',type:'marker',marker:{name:'action_hit'}});assert.deepEqual(events,['marker']);
 reportPetPlayback('p1',view,{sequence:'sa',type:'complete'});assert.deepEqual(events,['marker','complete']);
 undo();off();stop();assert.equal(readyPetTiming('p1',view,'sa'),undefined);
}
for(const type of ['遠古.超能','超能.遠古'])assert.equal(decodeURIComponent(typeIconUrls(type)[0]),'/seer/xi/超能.遠古系.png');
console.log('Hermes: two official skins, source hashes, five sequences, native hit timings, P1/P2 isolation and requested type icon passed. GPU presentation acceptance pending.');
