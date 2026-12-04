import assert from 'node:assert/strict';
import {generateLayerMap,nodeTravelCost} from '../../src/modes/interstellar/legacy/map';
import {moveRun} from '../../src/modes/interstellar/legacy/runState';
const a={id:'a',x:0,y:0};
assert.equal(nodeTravelCost(a,{id:'b',x:20,y:0}),1);
assert.equal(nodeTravelCost(a,{id:'b',x:20.1,y:0}),2);
assert.equal(nodeTravelCost(a,{id:'b',x:0,y:40}),1,'2:1 map aspect ratio affects vertical distance');
assert.equal(nodeTravelCost(a,{id:'b',x:100,y:0}),5);
assert.equal(nodeTravelCost(a,{id:'b',x:NaN,y:0}),null);
for(let id=1;id<=6;id++){
 const nodes=generateLayerMap(id);
 for(const from of nodes)for(const target of nodes.filter(n=>n.id!==from.id)){
  const run={currentLayer:id,fuel:10,layers:[{id,nodes:nodes.map(n=>({...n,status:n.id===from.id?'current':'unvisited',occupied:n.id===from.id}))}]};
  const cost=nodeTravelCost(from,target)!;const next=moveRun(run,target.id)!;
  assert.ok(next,'any same-layer destination works, even without a route edge');
  assert.equal(next.fuel,10-cost);assert.equal(next.layers[0].nodes.find((n:any)=>n.status==='current').id,target.id);
  const back=moveRun(next,from.id)!;assert.ok(back);assert.equal(back.fuel,10-2*cost);assert.equal(back.layers[0].nodes.find((n:any)=>n.id===from.id).occupied,true);
  assert.equal(moveRun({...run,fuel:cost-1},target.id),null,'cannot overspend fuel');
  assert.equal(moveRun(run,from.id),null);
  for(const patch of [{pendingBattle:{}},{lastBattleResult:{}},{runOver:true},{fuel:NaN},{fuel:Infinity}])assert.equal(moveRun({...run,...patch},target.id),null);
 }
}
console.log('Six layers: arbitrary destinations, straight-line 20%-width cost, symmetric return, occupancy and fuel guards passed');
