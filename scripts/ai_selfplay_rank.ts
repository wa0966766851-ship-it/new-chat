// Offline, bounded-memory Peak 6v6 benchmark. No provider or browser required.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, resolve } from 'node:path';
import { createServer } from 'vite';
import type { Elf } from '../src/types';
import type { AIStyle } from '../src/battle/ai/types';
import { addStats, newStats, pairSeed, pairTeams, recordPair, splitmix, summarize, type Game, type Stats } from './ai_selfplay_rank_stats';

const args=new Map<string,string>();
for(const token of process.argv.slice(2)){
  const m=/^--([a-z-]+)(?:=(.*))?$/.exec(token);
  if(!m||args.has(m[1])||!['games','seed','max-turns','shard','checkpoint','report','checkpoint-every','batch-pairs','merge','a','b','verify','help'].includes(m[1])) throw new Error('不明或重複參數：'+token);
  args.set(m[1],m[2]??'');
}
const val=(k:string,d:string)=>args.get(k)??d;
function number(k:string,d:number,min:number,max:number){
  const raw=val(k,String(d)), n=Number(raw);
  if(!/^\d+$/.test(raw)||!Number.isSafeInteger(n)||n<min||n>max)throw new Error('--'+k+' 必須介於 '+min+' 與 '+max);
  return n;
}
const style=(k:string):AIStyle=>{
  const value=val(k,'balanced');
  if(!['balanced','aggressive','defensive','disruptive','sustain','attrition'].includes(value))throw new Error('未知 AI 風格：'+value);
  return value as AIStyle;
};
const writeJson=(path:string,data:unknown)=>{
  const file=resolve(path);mkdirSync(dirname(file),{recursive:true});
  const tmp=file+'.'+process.pid+'.tmp';
  writeFileSync(tmp,JSON.stringify(data)+'\n',{flag:'wx'});renameSync(tmp,file);
};
function fingerprint(){
  const paths=[...new Set(execFileSync('git',['ls-files','-z','--cached','--others','--exclude-standard','--','src','scripts','package.json','package-lock.json','tsconfig.json','vite.config.ts'],{encoding:'utf8',maxBuffer:20*1024**2}).split('\0').filter(Boolean))].sort();
  if(!paths.length||paths.some(p=>isAbsolute(p)))throw new Error('請在專案 Git 根目錄執行。');
  const h=createHash('sha256');
  for(const p of paths){
    if(!existsSync(p)){h.update(p+'\0missing\0');continue;}
    const bytes=readFileSync(p);
    h.update(p+'\0'+bytes.length+'\0');h.update(bytes);
  }
  return h.digest('hex');
}
type Header={
  version:2; commit:string; fingerprint:string; node:string; mode:'rank'|'ab'; rules:string;
  seed:number; games:number; maxTurns:number; shardCount:number; a:AIStyle; b:AIStyle; roster:{id:string;name:string}[];
};
type Saved={header:Header; shard:number; next:number; stats:Stats};
const load=(p:string)=>JSON.parse(readFileSync(p,'utf8')) as Saved;
function report(h:Header,s:Stats,parts:number,complete:boolean){
  return {header:h,shardsPresent:parts,complete,playedPairs:s.pairs,ratedPairs:s.ratedPairs,playedGames:s.games,
    outcomes:s.outcomes,finishes:s.finishes,policy:h.mode==='ab'?s.policy:null,
    avgRounds:s.games?s.rounds/s.games:null,
    timings:{selectionMs:s.selectionMs,settlementMs:s.settlementMs,perGameMs:s.games?(s.selectionMs+s.settlementMs)/s.games:null},
    ranking:h.mode==='rank'?summarize(s,h.roster):null,
    notes:['巔峰 6v6 無禁選抽樣（狂野名單，雙方不重複基底 ID），不是大師／專家選禁排名。','使用同一 matchup 與種子交換 P1/P2；配對內任一局未完成，整對排除評分。','rawScore：勝1、正式平手0.5。調整分是正則化隊伍模型係數，不是單隻精靈勝率。','原始區間只供初篩，樣本不足20對不給調整分；不以單次排名判定強弱。','離線啟發式；A/B 比較本地 AI 風格，不跑 NONO／外部模型或跨隊首領規則。']};
}
function validate(s:Saved){
  const h=s.header, t=s.stats;
  if(h?.version!==2||!Number.isInteger(s.shard)||s.shard<0||s.shard>=h.shardCount||!Number.isInteger(s.next)||s.next!==s.shard+t.pairs*h.shardCount||t.games!==2*t.pairs||t.ratedPairs>t.pairs||
    t.pairs>Math.max(0,Math.ceil((h.games/2-s.shard)/h.shardCount))||t.rows.length!==h.roster.length||t.rhs.length!==h.roster.length||t.gram.length!==h.roster.length||t.gram.some(x=>x.length!==h.roster.length))
    throw new Error('進度檔損毀或格式不符。');
}
function emit(output:unknown,path:string){if(path)writeJson(path,output);else console.log(JSON.stringify(output,null,2));}
async function main(){
  if(args.has('help')){
    console.log('node --import tsx scripts/ai_selfplay_rank.ts --games=1000 --seed=1214 --shard=0/4 --checkpoint=out/0.json [--report=out/report-0.json] [--verify]\n--a=balanced --b=disruptive enables mirrored style A/B. Merge: --merge=file0,file1,... --report=out/report.json');return;
  }
  if(args.has('merge')){
    if([...args.keys()].some(k=>k!=='merge'&&k!=='report'))throw new Error('--merge 只能搭配 --report');
    const parts=val('merge','').split(',').map(load), h=parts[0].header, s=newStats(h.roster.length), ids=new Set<number>();
    for(const p of parts){validate(p);if(JSON.stringify(p.header)!==JSON.stringify(h)||ids.has(p.shard))throw new Error('不能合併不同設定、不同來源或重複分片。');ids.add(p.shard);addStats(s,p.stats);}
    emit(report(h,s,ids.size,s.games===h.games&&ids.size===h.shardCount),val('report',''));return;
  }
  const games=number('games',200,2,1_000_000), seed=number('seed',1214,0,0xffffffff), maxTurns=number('max-turns',50,1,50);
  if(games%2)throw new Error('--games 必須為偶數，才能交換 P1／P2。');
  const sh=/^(\d+)\/(\d+)$/.exec(val('shard','0/1'));
  if(!sh)throw new Error('--shard 格式必須是 0/4 等零起算分片。');
  const shard=Number(sh[1]), shardCount=Number(sh[2]);
  if(shardCount<1||shardCount>128||shard>=shardCount||shardCount>games/2)throw new Error('分片數無效或超過配對數。');
  const cp=val('checkpoint',''), dest=val('report',''), checkpointEvery=number('checkpoint-every',5,1,1000), batchPairs=number('batch-pairs',500000,1,500000);
  if(args.has('batch-pairs')&&!cp)throw new Error('--batch-pairs 需要進度檔。');
  if(cp&&dest&&resolve(cp)===resolve(dest))throw new Error('進度檔與報表不能寫到同一路徑。');
  const mode=args.has('a')||args.has('b')?'ab':'rank', a=style('a'), b=style('b');
  if(mode==='ab'&&a===b)throw new Error('A/B 請選不同本地風格。');
  const identity={commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),fingerprint:fingerprint(),node:process.version};
  const server=await createServer({configFile:false,optimizeDeps:{noDiscovery:true,include:[]},server:{middlewareMode:true,hmr:false,watch:null,ws:false},appType:'custom',logLevel:'error'});
  try{
    const {createBattleEngine}=await server.ssrLoadModule('/src/engine/battleEngine.ts') as typeof import('../src/engine/battleEngine');
    const {DEFAULT_ELVES}=await server.ssrLoadModule('/src/data/defaultElvesLoaded.ts') as typeof import('../src/data/defaultElvesLoaded');
    const {prepareSavedBattleRoster}=await server.ssrLoadModule('/src/data/prepareSavedBattleRoster.ts') as typeof import('../src/data/prepareSavedBattleRoster');
    const {pickAiAction,pickAiForcedSwitch}=await server.ssrLoadModule('/src/utils/ai.ts') as typeof import('../src/utils/ai');
    const {DEFAULT_AI_SETTINGS}=await server.ssrLoadModule('/src/battle/ai/settings.ts') as typeof import('../src/battle/ai/settings');
    const {baseElfId,peakTeamIssues,peakPickIssues,DEFAULT_RULESET}=await server.ssrLoadModule('/src/battle/peakRuleSet.ts') as typeof import('../src/battle/peakRuleSet');
    const rules={...DEFAULT_RULESET,unique:true};
    const pool:Elf[]=[...new Map(DEFAULT_ELVES.filter(e=>!e.isExtra&&!e.isBoss&&e.skills?.length).map(e=>[baseElfId(e),e])).values()]
      .sort((x,y)=>String(x.id).localeCompare(String(y.id),'en'));
    if(pool.length<12)throw new Error('有效名冊少於 12 隻。');
    const header:Header={version:2,...identity,mode,rules:'Peak 6v6 / wild pool / no draft / disjoint teams / default equipment',seed,games,maxTurns,shardCount,a,b,roster:pool.map(e=>({id:String(e.id),name:e.name}))};
    const started=performance.now();
    let saved:Saved={header,shard,next:shard,stats:newStats(pool.length)};
    if(cp&&existsSync(cp)){
      saved=load(cp);validate(saved);
      if(saved.shard!==shard||JSON.stringify(saved.header)!==JSON.stringify(header))throw new Error('進度與本次來源、設定或分片不符，另開進度檔。');
    }
    async function play(left:number[],right:number[],rngSeed:number,styleL:AIStyle,styleR:AIStyle,traceEnabled:boolean):Promise<Game>{
      const prep=(xs:number[],side:'p1'|'p2')=>{
        const team=prepareSavedBattleRoster(xs.map(i=>structuredClone(pool[i])),DEFAULT_ELVES,false,side)
          .map(elf=>({...elf,statStages:{...elf.statStages}})); // 缺省階級等同零，避免舊效果直接索引空面板。
        const issues=[...peakTeamIssues(team,rules),...peakPickIssues(team,rules)];
        if(team.length!==6||issues.length||team.some(e=>!(e.currentHp>0)))throw new Error('無效初始隊伍：'+issues.join('、'));
        return team;
      };
      const lt=prep(left,'p1'),rt=prep(right,'p2');
      const streams={p1:splitmix(rngSeed^17),p2:splitmix(rngSeed^31)};
      const options={settings:{...DEFAULT_AI_SETTINGS,mode:'heuristic' as const,modelEnabled:false,explain:false,
        style:styleR,ownStyle:styleL},battleFormat:'peak_6v6' as const};
      let openings=0, selectionMs=0, settlementMs=0;
      const hash=createHash('sha256');
      const engine=createBattleEngine({initialP1Team:lt,initialP2Team:rt,p1StarterId:lt[0].battleId,p2StarterId:rt[0].battleId,
        battleMode:'PVP',preparedTeams:true,simulation:true,randomSeed:rngSeed,battleFormat:'peak_6v6',isFast:()=>true,
        onNode:(id)=>{if(id==='1.1')openings++;if(traceEnabled)hash.update(id+'\0');}});
      const idle=async()=>{const t=performance.now();await engine.idle();settlementMs+=performance.now()-t;};
      const previousError=console.error;
      let runtimeErrors=0;
      console.error=(...messages:unknown[])=>{runtimeErrors++;if(runtimeErrors===1)previousError(...messages);};
      try{
        engine.mount();
        engine.start();await idle();
        if(openings!==1)throw new Error('正式開戰節點沒有恰好觸發一次：'+openings);
        let guard=0, unchanged=0, observedRounds=Number(engine.getState().roundNumber??0);
        const stateKey=()=>{const st=engine.getState();return JSON.stringify([st.phase,st.turnNumber,st.roundNumber,st.p1ActiveIndex,st.p2ActiveIndex]);};
        const submit=(side:'p1'|'p2')=>{
          const st=engine.getState(), t=performance.now();
          if(st.phase==='forced_switch_both'||st.phase===('forced_switch_'+side)){
            const idx=pickAiForcedSwitch(st,side,undefined,undefined,streams[side],options);
            selectionMs+=performance.now()-t;if(idx>=0)engine.onSwitchElf(side,idx);return;
          }
          if(st.phase!==(side+'_select'))return;
          const result=pickAiAction(st,side,undefined,undefined,streams[side],options);
          selectionMs+=performance.now()-t;
          if(result.type==='skill'&&result.skill&&result.skill.name!=='等待')engine.onSkillSelect(side,result.skill);
          else if(result.type==='switch'&&result.switchIndex!==undefined)engine.onSwitchElf(side,result.switchIndex);
          else if(result.type==='item'&&result.item)engine.onUseItem(side,result.item);
          else engine.onPass(side);
        };
        while(guard++<maxTurns*8+20){
          const st=engine.getState();
          if(st.winner||st.phase==='game_over'||st.turnNumber>maxTurns)break;
          const before=stateKey();
          submit('p1');submit('p2');await idle();
          const state=engine.getState();
          observedRounds=Math.max(observedRounds,Number(state.roundNumber??0));
          if(traceEnabled)hash.update(JSON.stringify([state.phase,state.turnNumber,[...state.p1Team,...state.p2Team].map(e=>[e.id,e.currentHp,e.skills.map(x=>x.pp)])]));
          unchanged=before===stateKey()?unchanged+1:0;
          if(unchanged>=4)break;
        }
        const end=engine.getState();
        const result=!runtimeErrors&&(end.winner==='p1'||end.winner==='p2'||end.winner==='draw')?end.winner:'unfinished';
        const rounds=Math.max(0, end.turnNumber-1, observedRounds-1);
        const finish=runtimeErrors?'runtime_error':result==='unfinished'?(end.turnNumber>maxTurns?'turn_cap':'stalled'):(end.turnNumber>50?'rule_limit':'normal');
        return {result,finish,rounds,selectionMs,settlementMs,trace:traceEnabled?hash.digest('hex'):''};
      }finally{try{engine.unmount();}finally{console.error=previousError;}}
    }
    async function playPair(i:number,trace=false):Promise<[number[],number[],[Game,Game]]>{
      const [left,right]=pairTeams(pool.length,seed,i), rs=pairSeed(seed,i);
      return [left,right,[await play(left,right,rs,a,b,trace),await play(right,left,rs,b,a,trace)]];
    }
    if(args.has('verify')){
      const repeat=async()=> (await playPair(shard,true))[2].map(({result,finish,rounds,trace})=>({result,finish,rounds,trace}));
      const x=await repeat(), y=await repeat();
      if(JSON.stringify(x)!==JSON.stringify(y)||x.some(g=>(g.finish==='stalled'||g.finish==='runtime_error')))throw new Error('固定種子重跑不一致或引擎卡住。');
      console.error('固定種子重跑一致（節點、HP、PP、勝負）。');
    }
    const until=saved.stats.pairs+batchPairs;
    for(let i=saved.next;i<games/2&&saved.stats.pairs<until;i+=shardCount){
      recordPair(saved.stats,...await playPair(i),mode==='ab');saved.next=i+shardCount;
      if(cp&&(saved.stats.pairs%checkpointEvery===0||saved.next>=games/2))writeJson(cp,saved);
      if(saved.stats.pairs%checkpointEvery===0)console.error(JSON.stringify({shard,games:saved.stats.games,elapsedMs:Math.round(performance.now()-started)}));
    }
    if(cp)writeJson(cp,saved);
    emit(report(header,saved.stats,1,shardCount===1&&saved.stats.games===games),dest);
  }finally{await server.close();}
}
main().catch(err=>{console.error(err);process.exitCode=1;});
