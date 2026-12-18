import assert from 'node:assert/strict';
import {createServer} from 'vite';
import {startRaid,forecast,valid} from '../src/battle/worldBoss';
import {DEFAULT_AI_SETTINGS} from '../src/battle/ai/settings';
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
try{
  const {bossOptions,teamOptions,createRaidAI}=await server.ssrLoadModule('/src/battle/ai/worldBossAI.ts') as typeof import('../src/battle/ai/worldBossAI');
  const elf:any={name:'測試',path:'PRIVATE',calculatedStats:{hp:500,atk:450,spatk:500},
    skills:[{name:'弱',category:'物理',power:60},{name:'強',category:'特殊',power:210},{name:'支援',category:'屬性',power:0}]};
  const team=Array(6).fill(elf);
  const raid=startRaid([team,team],'hunt',{seal:1},elf);
  const opts=bossOptions(raid,DEFAULT_AI_SETTINGS);
  assert.ok(opts.length>1&&opts.length<=8);
  assert.equal(opts[0].action.slot,1);
  raid.intent=opts[0].action;
  assert.equal(forecast(raid).name,'強');
  const actions=teamOptions(raid,[false,true],[{kind:'guard'},null],DEFAULT_AI_SETTINGS);
  for(const {action} of actions){
    assert.equal(action[0]?.kind,'guard');
    assert.ok(valid(raid,1,action[1]));
  }
  const both=teamOptions(raid,[true,true],[null,null],DEFAULT_AI_SETTINGS);
  assert.ok(both.length<=8&&both.length>1);
  let calls=0;
  const ai=createRaidAI(async (route,body:any)=>{
    calls++;assert.equal(route,'decide');
    assert.ok(!JSON.stringify(body).includes('PRIVATE'));
    assert.ok(body.input.candidates.length<=8);
    return {choice:'a1',confidence:0.98};
  });
  const job=new AbortController();
  const local=await ai(raid,'team',both,DEFAULT_AI_SETTINGS,job.signal);
  assert.equal(calls,0);
  assert.equal(local.action,both[0].action);
  const enabled={...DEFAULT_AI_SETTINGS,modelEnabled:true};
  const choice=await ai(raid,'team',both,enabled,job.signal);
  assert.equal(choice.action,both[1].action);
  assert.equal(calls,1);
  const fail=createRaidAI(async()=>{throw Error('offline')});
  assert.equal((await fail(raid,'boss',opts,enabled,job.signal)).action,opts[0].action);
  const invalid=createRaidAI(async()=>({choice:'a99',confidence:1}));
  assert.equal((await invalid(raid,'team',both,enabled,job.signal)).action,both[0].action);
  job.abort();
  await assert.rejects(ai(raid,'team',both,enabled,job.signal));
  console.log('共鬥戰術評分、手動指令保留、模型候選、失敗回退與取消通過');
}finally{await server.close();}
