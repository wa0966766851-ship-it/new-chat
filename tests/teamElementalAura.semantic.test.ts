import assert from 'node:assert/strict';
import { createServer } from 'vite';
const server=await createServer({server:{middlewareMode:true,hmr:false,watch:null},appType:'custom',logLevel:'silent'});
const {createBattleEngine}=await server.ssrLoadModule('/src/engine/battleEngine.ts');
const {getBattleSkillRegistry}=await server.ssrLoadModule('/src/effects/battleEventRegistry.ts');
const {sequenceIssue}=await server.ssrLoadModule('/src/effects/sequenceContract.ts');
const {buildEffectViewModels}=await server.ssrLoadModule('/src/battle/effectViewModel.ts');
const {teamElementalAuraOperations,applyTeamElementalAuraToSkill,settleElementalEnvironmentAura}=await server.ssrLoadModule('/src/battle/teamElementalAura.ts');
const {createDamageComp}=await server.ssrLoadModule('/src/battle/damagePipeline.ts');
const {resolveDamageBlocking}=await server.ssrLoadModule('/src/battle/damageBlocking.ts');
const {brinkkOperations}=await server.ssrLoadModule('/src/blocks/ops/brinkk.ts');
const {handleAnnihilationLordSoulMark}=await server.ssrLoadModule('/src/effects/elves/zhakesi-annihilation/registry.ts');
const {EffectTiming}=await server.ssrLoadModule('/src/effects/types.ts');
const cfg={id:'fixture_aura',name:'元素測試',turns:3,elements:['水','火','草'],convertRatio:1.5,damageIncrease:15,ppPerSkill:3,protectMaxHp:true};
// Verify the official mark remains a round counter with intact presentation for either seat.
for (const actor of ['p1','p2']) {
  const displays:any[]=[];
  teamElementalAuraOperations.team_elemental_aura({
    actor, addTimerTo:(side:string,t:any)=>{assert.equal(side,actor);displays.push(t);},
    getPlayerState:()=>0, setPlayerState:()=>{},
  } as any, {...cfg,id:'shendai_taboo_elements',name:'神代禁忌元素',description:'免疫指定屬性以外的技能傷害'});
  const record=()=>buildEffectViewModels([],displays).find((view:any)=>view.semanticId==='team_elemental_aura:shendai_taboo_elements');
  assert.equal(record()?.icon,'/seer/signbuff/236.png');
  assert.equal(record()?.label,'神代禁忌元素');
  assert.equal(record()?.description,'免疫指定屬性以外的技能傷害');
  assert.equal(record()?.value,3);
  assert.equal(record()?.turns,3,'時間徽標應在圖標上方');
  assert.equal(record()?.unit,'回合');
  displays[0].remaining=1;
  assert.equal(record()?.value,1);
  assert.equal(record()?.turns,1);
  displays[0].remaining=0;
  assert.equal(record(),undefined);
}
const clause={raw:'陣營效果測試',trig:'entrance',parsed:true,body:[{acts:[{op:'team_elemental_aura',p:cfg,label:cfg.name}]}]};
assert.equal(sequenceIssue(clause,'on_entered'),null);
assert.notEqual(sequenceIssue({...clause,body:[{acts:[{op:'team_elemental_aura',p:{...cfg,elements:[{op:'heal'}]},label:cfg.name}]}]},'on_entered'),null);
const nameA='陣營測試換下', nameB='陣營測試在場', nameX='陣營測試對手';
const auraSkill='測試刷新元素', testEnv='測試環境傷害', testVanish='測試消逝與扣上限';
const skill=(name:string,type='普通',power=0)=>({name,category:power?'物理':'屬性',type,power,pp:10,maxPp:20,currentPp:10,isSureHit:true,description:''});
const elf=(id:string,hp:number,skills:any[],speed=100):any=>({id,name:id,battleId:id,type:'普通',level:100,currentHp:hp,maxHp:2000,
  baseStats:{hp:100,atk:100,def:100,spatk:100,spdef:100,speed},calculatedStats:{hp:2000,atk:300,def:200,spatk:300,spdef:200,speed},statStages:{},skills});
const starter=elf(nameA,500,[{...skill(auraSkill),effectMode:'kit',kit:[{codeId:'effect_sequence',node:'on_skill_use',source:'skill',role:'attached',order:0,params:{clause:{...clause,trig:'use'}}}]}],200);
starter.soulMark={name:'測',effectMode:'kit',kit:[{codeId:'effect_sequence',node:'on_entered',source:'soulmark',role:'innate',order:0,params:{clause}}]};
const partner=elf(nameB,500,[skill('備用')]);
const opponent=elf(nameX,2000,[skill('光攻擊','光',100),skill(testEnv),skill(testVanish)]);
const r=getBattleSkillRegistry();
r[testEnv]=(ctx:any)=>{ctx.applyEnvironmentDamage('p1',100,'環境轉化','光');ctx.applyEnvironmentDamage('p1',100,'元素環境','遠古.水');};
r[testVanish]=(ctx:any)=>{handleAnnihilationLordSoulMark(ctx,EffectTiming.DEATH_NODE_1);brinkkOperations({liveElf:(c:any,side:string)=>side==='p1'?c.activeP1:c.activeP2}).vanish_on_death_maxhp_share(ctx,{side:'opp',ratio:0.125});
 ctx.updateElf('p1',{maxHp:100,currentHp:100});const hold=ctx.getFullTeam('p1').find((e:any)=>e.id===nameA);
 if(hold){ctx.updateAnyElf('p1',hold.battleId,{maxHp:100,currentHp:100});ctx.vanishElf('p1',hold);} };
const e=createBattleEngine({initialP1Team:[starter,partner],initialP2Team:[opponent],p1StarterId:nameA,p2StarterId:nameX,
  battleMode:'PVP',preparedTeams:true,isFast:()=>true,seed:1});
try{
  e.mount();e.start();await e.idle();
  const count=()=>e.getState().p1RegistryState['teamAuraChanges:fixture_aura'];
  const remaining=()=>e.getState().p1Timers.find((t:any)=>t.id==='team_elemental_aura:fixture_aura')?.remaining;
  assert.equal(count(),1,'登場獲得一次');
  assert.equal(remaining(),3);
  e.onSkillSelect('p1',e.getState().p1.skills[0]);e.onSkillSelect('p2',e.getState().p2.skills[0]);await e.idle();
  assert.equal(count(),3,'同值刷新及回合遞減各一次');
  assert.equal(remaining(),2);
  assert.ok(e.getState().p1.currentHp>500,'非指定屬性技能傷害轉為恢復');
  assert.equal(e.getState().p1.skills[0].pp,12,'本回合消耗 1 PP 後逐技能補 3 PP');
  e.onSwitchElf('p1',1);e.onSkillSelect('p2',e.getState().p2.skills[1]);await e.idle();
  assert.equal(count(),4);
  assert.equal(remaining(),1,'下場後效果整隊延續');
  assert.equal(e.getState().p1.name,nameB);
  assert.equal(e.getState().p1.currentHp,550,'光環境 100 轉 150 回復；遠古水環境直接扣 100');
  e.onSkillSelect('p1',e.getState().p1.skills[0]);e.onSkillSelect('p2',e.getState().p2.skills[2]);await e.idle();
  assert.equal(e.getState().p1.maxHp,2000,'抵擋對手的前排體力上限扣減');
  assert.equal(e.getState().p1Team[0].maxHp,2000,'抵擋對手的場下削減與消逝');
  assert.ok(!e.getState().p1Team[0].isVanished);
  assert.equal(e.getState().p1.currentHp,550,'被擋的上限不得順帶損失體力');
  assert.equal(remaining(),undefined);
  assert.equal(count(),5,'自然到期也保留變化次數');
  e.onSkillSelect('p1',e.getState().p1.skills[0]);e.onSkillSelect('p2',e.getState().p2.skills[2]);await e.idle();
  assert.equal(e.getState().p1.maxHp,100,'到期後恢復普通體力上限及消逝規則');
  assert.equal(e.getState().p1Team[0].isVanished,true);
  console.log('✓ 正式引擎：元素優勢、換入、PP、刷新、回合扣減、體力與消逝保護');
}finally{e.unmount();delete r[testEnv];delete r[testVanish];}

const p1=elf('left',500,[]);
const p2=elf('right',500,[]);
const timer={id:'team_elemental_aura:fixture_aura',scope:'team',remaining:3,payload:{teamElementalAura:cfg}};
const state:any={p1,p2,p1Timers:[timer],p2Timers:[]};
const emitted:any[]=[];const push=(x:any)=>emitted.push(x);
const comp=(type:string,category='skill_attack')=>createDamageComp({base:30,skillType:type,damageCategory:category});
let c=comp('遠古.火');applyTeamElementalAuraToSkill(state,'p1','p2',c,push);assert.equal(c.increasePercent,15);
c=comp('火');applyTeamElementalAuraToSkill({...state,p1:{...p1,isExtra:true}},'p1','p2',c,push);assert.equal(c.increasePercent,0);
c=comp('火');applyTeamElementalAuraToSkill({...state,p1:{...p1,initialBagGroup:'standby'}},'p1','p2',c,push);assert.equal(c.increasePercent,0);
c=comp('光','skill_attribute');applyTeamElementalAuraToSkill(state,'p2','p1',c,push);assert.equal(resolveDamageBlocking(c,30),0);
assert.equal(emitted.pop().data.amount,45);
c=comp('光','fixed');applyTeamElementalAuraToSkill(state,'p2','p1',c,push);assert.equal(resolveDamageBlocking(c,30),30);
assert.equal(settleElementalEnvironmentAura(state,'p1','p2',p2,30,'遠古.草',push,'left'),480);
assert.equal(settleElementalEnvironmentAura(state,'p1','p2',p2,30,'遠古.草',push,'場下'),30);
assert.equal(settleElementalEnvironmentAura(state,'p2','p1',{...p1,battleId:'bench'},30,'光',push),30,'不代場下目標轉化');
console.log('✓ 作用域：雙屬性、固定傷害、額外／待命、場下命中');
await server.close();
