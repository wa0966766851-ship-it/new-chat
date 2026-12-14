// Pair-level accounting: both sides play the exact same matchup in each sample.
export type Result = 'p1' | 'p2' | 'draw' | 'unfinished';
export type Finish = 'normal' | 'rule_limit' | 'turn_cap' | 'stalled' | 'runtime_error';
export type Game = { result: Result; finish: Finish; rounds: number; selectionMs: number; settlementMs: number; trace: string };
type Row = { n: number; sum: number; sumSquares: number; leads: number; leadSum: number };
export type Stats = ReturnType<typeof newStats>;
export function newStats(n: number) {
  return {
    pairs: 0, ratedPairs: 0, games: 0, rounds: 0, selectionMs: 0, settlementMs: 0,
    outcomes: { p1: 0, p2: 0, draw: 0, unfinished: 0 }, finishes: { normal: 0, rule_limit: 0, turn_cap: 0, stalled: 0, runtime_error: 0 },
    policy: { a: 0, b: 0, draw: 0 },
    rows: Array.from({length:n}, ():Row=>({n:0,sum:0,sumSquares:0,leads:0,leadSum:0})),
    gram: Array.from({length:n},()=>Array<number>(n).fill(0)), rhs: Array<number>(n).fill(0),
  };
}
const score = (r: Result) => r === 'draw' ? 0.5 : r === 'p1' ? 1 : 0;
export function recordPair(s: Stats, a: number[], b: number[], games: [Game,Game], ab = false) {
  s.pairs++;
  for (const g of games) {
    s.games++; s.outcomes[g.result]++; s.finishes[g.finish]++; s.rounds+=g.rounds;
    s.selectionMs+=g.selectionMs; s.settlementMs+=g.settlementMs;
  }
  if (games.some(g=>g.result==='unfinished')) return;
  s.ratedPairs++;
  const y = (score(games[0].result)+1-score(games[1].result))/2;
  if (ab) {
    for (const [i,g] of games.entries()) s.policy[g.result==='draw'?'draw':(g.result==='p1')===(i===0)?'a':'b']++;
    return; // A/B games estimate policies, not the roster under a common policy.
  }
  const features=[...a.map(i=>({i,v:1})),...b.map(i=>({i,v:-1}))];
  for (const {i,v} of features) {
    const p=v>0?y:1-y, r=s.rows[i];
    r.n++; r.sum+=p; r.sumSquares+=p*p;
    if(i===a[0]||i===b[0]){r.leads++;r.leadSum+=p;}
    s.rhs[i]+=v*(y-0.5);
    for(const z of features) s.gram[i][z.i]+=v*z.v;
  }
}
export function addStats(a: Stats, b: Stats) {
  for(const k of ['pairs','ratedPairs','games','rounds','selectionMs','settlementMs'] as const) a[k]+=b[k];
  for(const k of Object.keys(a.outcomes) as Result[]) a.outcomes[k]+=b.outcomes[k];
  for(const k of Object.keys(a.finishes) as Finish[]) a.finishes[k]+=b.finishes[k];
  for(const k of ['a','b','draw'] as const) a.policy[k]+=b.policy[k];
  for(const [i,r] of a.rows.entries()) {
    for(const k of ['n','sum','sumSquares','leads','leadSum'] as const) r[k]+=b.rows[i][k];
    a.rhs[i]+=b.rhs[i];
    for(let j=0;j<a.rows.length;j++) a.gram[i][j]+=b.gram[i][j];
  }
  return a;
}
// Small positive ridge keeps overlapping or sparse rosters identifiable.
// The coefficients are from a linear team-score model, not win probabilities.
export function ratings(s: Stats, ridge=12) {
  const n=s.rows.length, a=s.gram.map((r,i)=>[...r.map((x,j)=>x+(i===j?ridge:0)),s.rhs[i]]);
  for(let i=0;i<n;i++){
    const p=a[i][i];
    for(let j=i;j<=n;j++) a[i][j]/=p;
    for(let k=0;k<n;k++) if(k!==i) {
      const f=a[k][i]; for(let j=i;j<=n;j++) a[k][j]-=f*a[i][j];
    }
  }
  return a.map(r=>r[n]);
}
export function summarize(s:Stats, roster:{id:string;name:string}[]) {
  const coefs=ratings(s);
  const round=(n:number)=>Number(n.toFixed(4));
  return roster.map((elf,i)=>{
    const {n,sum,sumSquares,leads,leadSum}=s.rows[i];
    const m=n?sum/n:null;
    const half=m!==null && n>=20 ? 1.96*Math.sqrt(Math.max(0,(sumSquares-n*m*m)/(n-1))/n) : null;
    return {...elf,pairedAppearances:n,leadPairs:leads,leadScore:leads?round(leadSum/leads):null,
      rawScore:m===null?null:round(m),
      rawApprox95:m===null||half===null?null:[round(Math.max(0,m-half)),round(Math.min(1,m+half))],
      adjustedPoints:n>=20?round(100*coefs[i]):null};
  }).sort((a,b)=>(b.adjustedPoints??-Infinity)-(a.adjustedPoints??-Infinity)||a.id.localeCompare(b.id));
}
export function splitmix(seed:number) {
  return ()=>{ seed=(seed+0x6d2b79f5)|0; let t=Math.imul(seed^(seed>>>15),seed|1);
    t^=t+Math.imul(t^(t>>>7),t|61);return ((t^(t>>>14))>>>0)/4294967296; };
}
export function pairSeed(seed:number,i:number){return (seed^Math.imul(i+1,0x9e3779b9))>>>0;}
function shuffle<T>(list:T[],random:()=>number) {
  for(let i=list.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[list[i],list[j]]=[list[j],list[i]];}
  return list;
}
export function pairTeams(n:number, seed:number, index:number):[number[],number[]] {
  if(n<12) throw new Error('需要至少 12 隻可選精靈。');
  const deck=shuffle(Array.from({length:n},(_,i)=>i),splitmix(pairSeed(seed,Math.floor(index/n))));
  const start=(index%n)*12;
  const pool=Array.from({length:12},(_,i)=>deck[(start+i)%n]);
  shuffle(pool,splitmix(pairSeed(seed^0x85ebca6b,index)));
  return [pool.slice(0,6),pool.slice(6)];
}
