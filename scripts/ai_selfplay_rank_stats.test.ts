import assert from 'node:assert/strict';
import { addStats, newStats, pairTeams, recordPair, summarize, type Game } from './ai_selfplay_rank_stats';

const n=73, seed=1214, appearances=Array<number>(n).fill(0);
for(let i=0;i<n;i++){
  const [a,b]=pairTeams(n,seed,i);
  assert.equal(a.length,6);assert.equal(b.length,6);assert.equal(new Set([...a,...b]).size,12);
  assert.deepEqual(pairTeams(n,seed,i),[a,b]);
  for(const j of [...a,...b])appearances[j]++;
}
assert.deepEqual(appearances,Array(n).fill(12),'一輪每隻出場同樣多');
const game=(result:Game['result'],finish:Game['finish']='normal'):Game=>({result,finish,rounds:12,selectionMs:2,settlementMs:4,trace:''});
const [a,b]=pairTeams(n,seed,0), one=newStats(n), two=newStats(n);
recordPair(one,a,b,[game('p1'),game('p2')]); // A 勝兩局
assert.equal(one.rows[a[0]].sum,1);
assert.equal(one.rows[b[0]].sum,0);
recordPair(two,a,b,[game('p1'),game('p1')]); // 純座位優勢抵消
assert.equal(two.rows[a[0]].sum,0.5);
assert.equal(two.rows[b[0]].sum,0.5);
recordPair(two,a,b,[game('draw','rule_limit'),game('unfinished','turn_cap')]);
assert.equal(two.ratedPairs,1);assert.equal(two.rows[a[0]].n,1);
assert.equal(two.outcomes.draw,1);assert.equal(two.finishes.turn_cap,1);
const combined=addStats(addStats(newStats(n),one),two);
assert.equal(combined.games,6);assert.equal(combined.ratedPairs,2);
assert.equal(combined.rows[a[0]].sum,1.5);
const roster=Array.from({length:n},(_,i)=>({id:String(i),name:'E'+i}));
assert.ok(summarize(combined,roster).every(r=>r.adjustedPoints===null));
const ab=newStats(n);
recordPair(ab,a,b,[game('p1'),game('p2')],true);
assert.deepEqual(ab.policy,{a:2,b:0,draw:0});assert.equal(ab.rows[a[0]].n,0);
const signal=newStats(n);
for(let i=0;i<30;i++)recordPair(signal,a,b,[game('p1'),game('p2')]);
const ranked=summarize(signal,roster);
assert.ok(ranked.find(x=>x.id===String(a[0]))!.adjustedPoints!>0);
assert.ok(ranked.find(x=>x.id===String(b[0]))!.adjustedPoints!<0);
console.log('自我對戰統計：名冊均衡、無重複、配對、分片合併、完賽分類、A/B 局數與調整排名通過');
