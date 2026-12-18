import assert from 'node:assert/strict';
import { createHarness } from './helpers/migrationHarness';

// 用正式載入名冊跑 PVP。這是路由及所有技能可出手測試，不取代逐項機制測試。
const h=await createHarness();
try {
  const { DEFAULT_ELVES }=await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  let count=0;
  for (const id of ['4976','4977','4978']) {
    const roster=DEFAULT_ELVES.find((e:any)=>String(e.id)===id);
    assert.ok(roster,'執行期名冊未載入 '+id);
    for (const skill of roster.skillPool) {
      h.assertKitOnly(skill);
      for (const side of ['p1','p2'] as const) {
        const self=structuredClone(roster);
        // 避免第一輪火猴或水王高倍率攻擊讓正常路由測試被越界 HP 影響。
        self.skills=structuredClone([skill]);
        Object.assign(self,{battleId:'shendai-'+id,currentHp:50000,maxHp:50000,
          calculatedStats:{hp:50000,atk:100,def:100,spatk:100,spdef:100,speed:200},statStages:{}});
        const opp=h.unit('probe-enemy',50000,[h.wait()]);
        const [result]=await h.play(side,{self,opp});
        assert.ok(result,side+' '+skill.name+' 回合未結算');
        assert.ok(result.logs.some((log:string)=>log.includes(skill.name)),side+' '+skill.name+' 沒有正式出招日誌');
        assert.ok(!result.logs.some((log:string)=>log.includes('【效果待接通】')),side+' '+skill.name+'\n'+result.logs.join('\n'));
        count++;
      }
    }
  }
  assert.equal(count,42);
  console.log('神代三主寵：三個正式名冊、P1/P2 全 21 招均可出手且無合約拒絕');
} finally { await h.close(); }
