import type {Elf,Skill} from '../../types';
import {scoreActions,AI_DEFAULT,AI_HARD,AI_EASY} from './legacyScoring';
import {AI_STYLES} from './styles';
import {settingsForSide} from './settings';
import {providerPost} from './providerApi';
import type {AISettings} from './types';
import {active,autopilot,forecast,hitPower,resolveRaid,seats,valid,type Raid,type Seat,type Order,type Orders} from '../worldBoss';
import {value} from '../eclipse';

type Candidate<T>={action:T;label:string;score:number};
type Intent=NonNullable<Raid['intent']>;
type Shot={damage:number;name:string};
// 僅作候選評分，正式回合交給戰鬥引擎。
function projection(id:string,hp:number,max:number,shots:Shot[]):Elf{
  return {id,battleId:id,name:id,type:'普通',level:100,currentHp:hp,maxHp:max,statStages:{},
    skills:shots.map(({name,damage})=>({name,power:damage,type:'普通',category:damage?'物理':'屬性',
      description:'',pp:1,maxPp:1,priority:0} as Skill))} as Elf;
}
function ratings(self:Elf,opponent:Elf,settings:AISettings){
  const cfg=settings.difficulty==='easy'?AI_EASY:settings.difficulty==='hard'?AI_HARD:AI_DEFAULT;
  const scores=scoreActions({self,opponent,team:[self],activeIndex:0,items:[],canSwitch:false,
    canUseItem:false,turnNumber:1},{
      estimateDamage:(_a,_b,s)=>s.power,getTypeMatchup:()=>1,getStatuses:()=>({}),
      isSkillUsable:()=>true,isControlStatus:()=>false,rng:()=>0.5,
    },{...cfg,aggression:AI_STYLES[settings.style].aggression});
  const out=self.skills.map(()=>0);
  for(const {action,score} of scores)if(action.kind==='skill'&&Number.isFinite(score))out[action.moveIndex]=score;
  return out;
}
export function bossOptions(r:Raid,settings:AISettings):Candidate<Intent>[]{
  const candidates:Candidate<Intent>[]=[];
  for(const target of seats){
    const unit=active(r,target);
    if(!unit.hp||r.sides[target].retired)continue;
    const moves=Array.from({length:r.moves.length||1},(_,slot)=>forecast({...r,intent:{slot,target}}));
    if(target===1&&moves[0].targets.length===2)continue;
    const ally=projection('target',unit.hp,unit.max,[{name:'突擊',damage:unit.strike}]);
    const scores=ratings(projection('boss',r.hp,r.max,moves),ally,settings);
    moves.forEach((m,slot)=>{
      const skill=r.leader?.skills[slot];
      if(r.native&&skill&&(skill.charge??skill.pp??0)<=0)return;
      const recovered=Math.min(m.restore,r.max-r.hp);
      const lethal=m.targets.filter(i=>active(r,i).hp<=m.damage+value(r.pacts,'pierce')).length;
      const score=scores[slot]+lethal*300+recovered/4+m.damage/10+(target===(r.round-1)%2?1:0);
      candidates.push({action:{slot,target},label:m.name.slice(0,65)+' → '+m.targets.map(i=>'P'+(i+1)).join('+')+' 傷害 '+m.damage,score});
    });
  }
  return candidates.sort((a,b)=>b.score-a.score).slice(0,8);
}
function seatOptions(r:Raid,i:Seat,settings:AISettings):Candidate<Order|null>[]{
  const u=active(r,i);
  if(!u.hp)return [{action:null,label:'全滅',score:0}];
  if(r.native){
    const choices=r.sides[i].choices;
    const attacks=choices.filter(a=>a.kind==='skill');
    const candidates=attacks.length?attacks:choices.filter(a=>a.kind==='pass'||a.kind==='switch'||a.kind==='strike');
    return candidates.map(action=>{
      const move=action.kind==='skill'?u.moves[action.slot]:undefined;
      return {action,label:move?.name??action.kind,score:move?.support?(u.hp<u.max/2?450:80):move?.damage??0};
    });
  }
  const incoming=forecast(r);
  const attacks=[...u.moves.map((m,slot)=>({name:m.name,damage:hitPower(r,i,m.damage),action:{kind:'skill',slot} as Order})),
    {name:'突擊',damage:hitPower(r,i,u.strike),action:{kind:'strike'} as Order}].filter(m=>valid(r,i,m.action));
  const scores=ratings(projection('team'+i,u.hp,u.max,attacks),projection('boss',r.hp,r.max,
    incoming.targets.includes(i)?[incoming]:[]),settingsForSide(settings,i?'p2':'p1'));
  const list:Candidate<Order>[] = attacks.map((a,k)=>({action:a.action,label:a.name.slice(0,60),score:scores[k]}));
  list.push({action:{kind:'guard'},label:'防禦',score:0});
  r.sides[i].units.forEach((_,slot)=>{
    const action:Order={kind:'switch',slot};
    if(valid(r,i,action))list.push({action,label:'換入第 '+(slot+1)+' 格',score:0});
  });
  const fallback=autopilot(r,i);
  for(const c of list)if(JSON.stringify(c.action)===JSON.stringify(fallback))c.score+=10;
  return list;
}
export function teamOptions(r:Raid,auto:boolean[],orders:Orders,settings:AISettings){
  const lists=seats.map(i=>auto[i]?seatOptions(r,i,settings):[{action:orders[i],label:'手動已選',score:0}]);
  const options:Candidate<Orders>[]=[];
  for(const a of lists[0])for(const b of lists[1]){
    const action:Orders=[a.action,b.action];
    if(r.native){
      options.push({action,label:'P1 '+a.label+' · P2 '+b.label,score:a.score+b.score});
      continue;
    }
    const next=resolveRaid(r,action);
    if(next===r)continue;
    const damage=next.sides.reduce((n,s,i)=>n+s.total-r.sides[i].total,0);
    const survival=seats.reduce((n,i)=>{
      const before=active(r,i),after=next.sides[i].units[r.sides[i].active];
      const style=settingsForSide(settings,i?'p2':'p1').style;
      return n+(after.hp-before.hp)/before.max*(1-AI_STYLES[style].aggression)*160-(before.hp&&!after.hp?100:0);
    },0);
    const win=next.between||next.result==='十二輪制霸';
    const score=a.score+b.score+damage/3+survival+(win?5000:next.result==='全隊撤離'?-2000:0);
    options.push({action,label:'P1 '+a.label+' · P2 '+b.label+' · 輸出 '+damage,score});
  }
  return options.sort((a,b)=>b.score-a.score).slice(0,8);
}

// 每個陣營每回合最多送一組候選。只傳公開戰況和候選文字，不傳精靈原稿或裝備。
export function createRaidAI(call=providerPost){
  let calls=0,last=0;
  return async function select<T>(r:Raid,role:'boss'|'team',choices:Candidate<T>[],settings:AISettings,signal:AbortSignal){
    const local=choices[0];
    if(!local)throw Error('沒有合法候選');
    const useLocal=(source:string)=>({action:local.action,source});
    if(!settings.modelEnabled||choices.length===1)return useLocal('本機 AI');
    if(calls>=200)return useLocal('請求達上限 · 本機 AI');
    const controller=new AbortController();
    const abort=()=>controller.abort();
    if(signal.aborted)throw new DOMException('Cancelled','AbortError');
    signal.addEventListener('abort',abort,{once:true});
    const timeoutMs=settings.modelTimeoutMs??15000;
    const timer=setTimeout(abort,timeoutMs+600);
    try{
      const delay=520-(Date.now()-last);
      if(delay>0)await new Promise(done=>setTimeout(done,delay));
      controller.signal.throwIfAborted();
      const input={context:{mode:'世界首領',goal:role==='boss'?'擊倒兩支小隊，首領先預告':'兩隊為友軍，合作擊破首領，保留手動指令',
        modeId:r.mode,stage:r.stage,turn:r.round,limit:r.limit,bossHp:r.hp,max:r.max,factors:r.pacts,
        teams:seats.map(i=>r.sides[i].units.map((u,j)=>({hp:u.hp,max:u.max,active:j===r.sides[i].active}))),
        intent:role==='team'?forecast(r):undefined},
        candidates:choices.map((c,i)=>({id:'a'+i,label:c.label,score:Math.round(c.score)}))};
      calls++;last=Date.now();
      const answer=await call('decide',{input,timeoutMs,model:settings.modelName},controller.signal);
      controller.signal.throwIfAborted();
      if(answer.choice==='local')return useLocal('決策 AI 同意本機');
      const selected=typeof answer.choice==='string'&&/^a[0-7]$/.test(answer.choice)?choices[Number(answer.choice[1])]:undefined;
      const assist=settings.modelAuthority==='assist';
      if(!selected||!Number.isFinite(answer.confidence)||answer.confidence<(assist?0.55:0.35)||
        (assist&&local.score-selected.score>40)||local.score-selected.score>1500)return useLocal('保留本機選擇');
      return {action:selected.action,source:'決策 AI'};
    }catch(error){
      if(signal.aborted)throw error;
      return useLocal(controller.signal.aborted?'決策逾時 · 本機 AI':'決策不可用 · 本機 AI');
    }finally{clearTimeout(timer);signal.removeEventListener('abort',abort);}
  };
}
