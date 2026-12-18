import assert from 'node:assert/strict';
import {createHarness} from './helpers/migrationHarness';
import {WING_ENERGY} from '../src/data/rebirthWingKits';

const h=await createHarness();
try{
  const {DEFAULT_ELVES}=await h.server.ssrLoadModule('/src/data/defaultElves.ts');
  const {hasBattleItem}=await h.server.ssrLoadModule('/src/battle/itemInventory.ts');
  const {BATTLE_ITEMS}=await h.server.ssrLoadModule('/src/utils/battleHelpers.ts');
  const wing=DEFAULT_ELVES.find((e:any)=>e.id==='2987');assert.ok(wing);
  assert.equal(wing.skillPool.length,11);
  for(const side of ['p1','p2'] as const){
    const own=(skills:any[])=>h.unit('wing-'+side,8000,skills,{speed:300,extra:{name:wing.name,type:wing.type,soulMark:structuredClone(wing.soulMark)}});
    const enemy=h.unit('foe-'+side,300000,[h.wait()]);
    const skill=(name:string)=>structuredClone(h.find('2987',name));
    const count=(r:any)=>r.state[`${side}Marks`].find((x:any)=>x.id===WING_ENERGY)?.count??0;
    const stock=(r:any)=>r.state[`${side}ItemInventory`];
    for(const data of wing.skillPool){
      const configured=skill(data.name);
      const test=await h.play(side,{self:own([configured]),opp:enemy,turns:()=>[0,'pass']},1);
      assert.equal(test[0].self.skills[0].pp,configured.pp-1,side+' '+data.name+' 正式出招扣一次PP');
      assert.ok(Number.isFinite(test[0].opp.currentHp),side+' '+data.name+' 體力結算值有效');
    }
    const earned=await h.play(side,{self:own([skill('黎羽幻生'),skill('正義天啟歌')]),opp:enemy,turns:(_e,t)=>[t===1?0:1,'pass']},2);
    assert.equal(count(earned[0]),2,side+' 正常使用後加兩層');
    assert.equal(stock(earned[0]).rebirth_wing_feather.left,1,side+' 開戰給一份');
    assert.equal(hasBattleItem(stock(earned[0]),'rebirth_wing_feather'),false,side+' 首次消耗前不可使用');
    assert.equal(count(earned[1]),0,side+' 非滿層第五消耗全部');
    assert.equal(hasBattleItem(stock(earned[1]),'rebirth_wing_feather'),true,side+' 首次消耗後解鎖');
    const full=await h.play(side,{self:own([skill('黎羽幻生'),skill('天啟封魔曲')]),opp:enemy,turns:(_e,t)=>[t<5?0:1,'pass']},5);
    assert.deepEqual(full.map(count),[2,4,6,6,6],side+' 上限與滿層新第五不消耗');
    assert.equal(hasBattleItem(stock(full[4]),'rebirth_wing_feather'),false,side+' 滿層不算消耗');
    const feather=BATTLE_ITEMS.find((i:any)=>i.id==='rebirth_wing_feather');
    h.S['seal-'+side]=(ctx:any,event:string)=>{
      if(event==='AFTER_ACTION')ctx.addTimerTo(ctx.targetSide,{id:'羽毛測試封技',remaining:1,kind:'use_counter',source:'skill',tickAt:'never',payload:{block:{invalid:'all'}}},false);
    };
    const sealed=await h.play(side,{self:own([skill('黎羽幻生'),skill('正義天啟歌'),skill('無上天命劍')]),
      selfBench:[h.unit('feather-'+side,1000,[h.wait()])],
      opp:h.unit('seal-'+side,300000,[h.wait()]),
      turns:(_engine,t)=>[t===3?{item:{...feather,picked:{side,battleId:'feather-'+side}}}:t===4?2:t-1,t===2?0:'pass']},4);
    assert.equal(stock(sealed[2]).rebirth_wing_feather.left,0,side+' 羽毛實際使用');
    assert.ok(sealed[3].logs.some((m:string)=>m.includes('技能無效')&&m.includes('無上天命劍')),side+' 攻擊確實被判無效');
    assert.ok(sealed[3].opp.currentHp<sealed[2].opp.currentHp,side+' 羽毛使無變威攻擊仍按公式命中');
    const revived=await h.play(side,{self:own([h.wait()]),selfBench:[h.unit('dead-'+side,0,[{...h.wait(),pp:0}],{maxHp:1000})],
      opp:h.unit('execution-'+side,9000,[h.kitSkill('擊敗測試',[{op:'instant_kill',p:{chance:100}}])]),turns:(_e,t)=>t===1?['pass',0]:[{switch:1},'pass']},2);
    assert.equal(revived[0].self.currentHp,0,side+' 持有者第一段仍陣亡');
    assert.ok(revived[0].state[`${side}Team`][1].currentHp>0,side+' 被擊敗時先復活場下');
    assert.equal(revived[1].state[`${side}Team`][0].currentHp,8000,side+' 指定復活對象登場後才救回持有者');
  }
  console.log('2987 packed 雙側：11 招出手、神耀能量上限、第五耗能、羽毛鎖定與強制命中、兩段復活');
}finally{await h.close();}
