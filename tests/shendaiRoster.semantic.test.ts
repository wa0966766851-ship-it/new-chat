import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { SHENDAI_KITS, SHENDAI_SEEDS } from '../src/data/shendai';
import { validateKit } from '../src/effects/kitValidation';
import { SEED_ELVES } from '../src/data/defaultElfSeedsSource';
import { unpackReviewedKits } from '../src/data/packedReviewedKits';
import packed from '../src/data/defaultElfSeeds.packed.json';
import legacyPacked from '../src/data/newElves.packed.json';
import eagerReviewed from '../src/data/reviewedKits.homepage.json';
import deferredReviewed from '../src/data/reviewedKits.deferred.json';
import fullReviewed from '../src/data/reviewedKits.compressed.json';
import source from '../src/data/shendai/source.json';

execFileSync(process.execPath,['scripts/pack_shendai_source.mjs','--check'],{stdio:'inherit'});
// 新增 Hermes 的消除旗標，不得令無關的技能在完整稽核／首頁／延後目錄中換鍵序。
type Reviewed = {elfIds:string[];name:string;kind?:string;description?:string;kit?:unknown[]};
const catalogue = unpackReviewedKits<Reviewed[]>(fullReviewed);
const catalogueKey=(d:Reviewed)=>JSON.stringify([d.elfIds,d.kind,d.name,d.description]);
const fullByKey=new Map(catalogue.map(d=>[catalogueKey(d),d]));
const veil=catalogue.find(d=>d.elfIds.includes('5059')&&d.name==='夢隱天幕');
assert.match(JSON.stringify(veil),/"expireOnClear":true/,'覆蓋新增布林旗標的實際封裝');
for(const pack of [eagerReviewed,deferredReviewed]) {
  for(const d of unpackReviewedKits<Reviewed[]>(pack)) {
    if(!d.kit)continue; // 首頁 legacy wrapper 只存指紋，並非同一份 JSON。
    assert.equal(JSON.stringify(d.kit),JSON.stringify(fullByKey.get(catalogueKey(d))?.kit),`封裝序列化一致：${d.elfIds}/${d.name}`);
  }
}
const known=catalogue.find(d=>d.elfIds.includes('5003')&&d.name==='天河衝擊');
assert.deepEqual(Object.keys(known!.kit![0] as object),['customText','codeId','params','source','order','node','role'],'保留既有存檔定義鍵序');
const byId = Object.fromEntries(source.elves.map(item=>[item.id,item]));
for (const seed of SHENDAI_SEEDS) {
  const original = byId[seed.id];
  assert.ok(original);
  assert.equal(seed.soulMark.description,original.soulText);
  assert.equal(seed.soulMark.effectMode,'kit');
  assert.equal(seed.skills.length,5);
  assert.equal(seed.skills[4].isFifthSkill,true);
  assert.equal(seed.skillPool.length,original.skills.length);
  const canonical=SEED_ELVES.filter(x=>x.id===seed.id);
  assert.equal(canonical.length,1);
  assert.deepEqual(unpackReviewedKits<{id:string}[]>(packed).find(x=>x.id===seed.id),canonical[0]);
  assert.ok(!unpackReviewedKits<{id:string}[]>(legacyPacked).some(x=>x.id===seed.id),'初始名冊不可重複進舊版來源 '+seed.id);
  assert.ok(!unpackReviewedKits<{elfIds:string[]}[]>(eagerReviewed).some(x=>x.elfIds.includes(seed.id)),'首頁不可重複裝載 Kit '+seed.id);
  assert.ok(!unpackReviewedKits<{elfIds:string[]}[]>(deferredReviewed).some(x=>x.elfIds.includes(seed.id)),'延後目錄不可重複裝載 Kit '+seed.id);
  assert.equal(unpackReviewedKits<{elfIds:string[]}[]>(fullReviewed).filter(x=>x.elfIds.includes(seed.id)).length,original.skills.length+1,'完整稽核保留神代定義');
  for(const s of seed.skillPool) {
    const raw=original.skills.find(x=>x.name===s.name)!;
    assert.equal(s.description,raw.description);
    assert.equal(s.priority,raw.priority);
    assert.equal(s.accuracy,raw.accuracy);
    assert.equal(s.power,raw.power);
    assert.equal(s.pp,raw.pp);
    assert.equal(s.effectMode,'kit');
    assert.ok(s.kit?.length,s.name+' 技能應有可驗證的積木');
  }
}
for(const kit of SHENDAI_KITS) validateKit(kit.kit,kit.elfIds[0]+'/'+kit.name);
assert.deepEqual(SHENDAI_SEEDS.map(s=>s.skills.slice(0,4).map(x=>x.name)),[
  ['神代·排山倒海','神代·閃擊','神代·水天一色','神代·隨風逐浪'],
  ['神代·絕命火焰','神代·音速火拳','神代·冥想','神代·覺醒'],
  ['神代·飛葉風暴','神代·強力吸取','神代·光合作用','神代·花草能量'],
]);
console.log('神代三主寵：原文、名冊、封裝、第五技能與 21 招欄位驗證通過');
