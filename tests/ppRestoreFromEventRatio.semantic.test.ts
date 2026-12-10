import assert from 'node:assert/strict';
import { astralOperations } from '../src/effects/astralOperations';
import { sequenceIssue } from '../src/effects/sequenceContract';
import { HERMES_SOUL_KIT } from '../src/data/hermesKits';

const params = { side: 'self', fromSlots: true, maxPpRatio: 1 / 3 };
const issue = (p: object) => sequenceIssue({raw:'PP回響',trig:'pp_changed',parsed:true,body:[{acts:[{op:'pp_restore_from_event',p}]}]} as any);
assert.equal(issue(params), null);
assert.ok(issue({...params,maxPpRatio: 0}));
assert.ok(issue({...params,maxPpRatio: 2}));
assert.ok(issue({...params,amount: 2}));
assert.ok(HERMES_SOUL_KIT.some(e=>JSON.stringify(e).includes('maxPpRatio')));
for (const actor of ['p1','p2'] as const) {
  const active:any = { id:'ally', battleId:'ally', effects:[], battleStatuses:{},
    skills:[{name:'a',pp:0,maxPp:5},{name:'b',pp:8,maxPp:10},{name:'c',pp:0,maxPp:20}] };
  const bench:any = {id:'bench',battleId:'bench',skills:[]};
  const ctx:any = {actor,targetSide:actor==='p1'?'p2':'p1',self:bench,
    getFullTeam:()=>[active,bench],getMarks:()=>[],updateAnyElf:(_s:string,id:string,patch:any)=>{
      assert.equal(id,'ally');Object.assign(active,patch);
    }};
  const op=astralOperations({liveElf:()=>active,run:()=>{}});
  const invoke=(removed:number,consumedSlots:number[])=>op.pp_restore_from_event(ctx,params,{event:{data:{removed,consumedSlots}}} as any);
  assert.equal(invoke(1,[0,1]),true);
  assert.deepEqual(active.skills.map((s:any)=>s.pp),[2,10,0],'ceil each affected slot max PP; clamp; do not touch other slots');
  assert.equal(invoke(0,[2]),false,'restoration must not recursively restore');
  assert.equal(invoke(5,[]),false,'no slot evidence must not restore all slots');
  assert.equal(invoke(1,[2]),true);
  assert.equal(active.skills[2].pp,7);
}
console.log('PP 回響：雙側、同槽、上限 1/3 向上取整、滿 PP 截斷、無槽／非減少防護通過');
