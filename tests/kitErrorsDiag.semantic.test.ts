import { createHarness } from './helpers/migrationHarness';
const h = await createHarness();
try {
  const { DEFAULT_ELVES } = await h.server.ssrLoadModule('/src/data/defaultElvesLoaded.ts');
  const targets=[['5059','夢隱天幕'],['5060','神話歸來'],['5061','樂園初誕'],['5058','仙元返照']];
  const errs=new Set<string>();
  for(const [id,sn] of targets){
    const elf:any=DEFAULT_ELVES.find((e:any)=>String(e.id)===id);
    const sk=[...elf.skills,...(elf.skillPool||[])].find((s:any)=>s.name===sn);
    const kitSkill={...structuredClone(sk),effectMode:'kit'};
    const self=h.unit(id,10000,[kitSkill]);
    const opp=h.unit('foe',20000,[h.wait()],{speed:100});
    try{
      const r=await h.play('p1',{self,opp,turns:()=>[0,0]},2);
      for(const l of r.flatMap((x:any)=>x.logs))if(String(l).includes('效果待接通'))errs.add(String(l));
    }catch{}
  }
  console.log('=== 所有「效果待接通」錯誤（去重）===');
  for(const e of errs)console.log('•',e.slice(0,180));
  console.log('\n共',errs.size,'種');
} finally { await h.close(); }
process.exit(0);
