// 坍縮因子按頁分組。各欄為名稱、數值前後綴、三級實際參數。
export const seals={
  armor:['星核膨脹','體力 +','%',40,100,200],
  wrath:['赤熱脈衝','傷害 +','%',30,65,120],
  surge:['失控增幅','每過一回合增傷 ','%',5,12,25],
  echo:['雙重鎖定','第 ',' 回合起鎖定雙隊',5,3,1],
  regen:['逆流星河','回合末回復上限 ','%',2,5,10],
  drain:['吞光','吸收攻擊實傷的 ','%',25,60,100],
  frenzy:['猩紅視界','半血時增傷 ','%',50,100,200],
  execute:['終止訊號','斬殺攻擊後剩餘體力 ≤','% 的目標',10,25,45],

  level:['失重墜落','我方等級降低 ',' 級',20,45,75],
  hp:['生命剝落','我方體力上限 −','%',25,50,75],
  attack:['雙星黯淡','物攻、特攻 −','%',30,60,90],
  fragile:['空殼','我方受傷 +','%',25,60,100],
  silence:['醫療封鎖','支援治療 −','%',40,75,100],
  poison:['虛空侵蝕','回合末在場者損失上限 ','%',5,12,25],
  strike:['短兵','突擊威力 −','%',25,60,90],
  weaken:['殘光','我方半血時輸出 −','%',25,50,80],

  haste:['末日提前','每場少 ',' 回合',1,3,5],
  cool:['過熱','招式冷卻增加 ',' 回合',1,2,4],
  seal:['封存指令','封鎖前 ',' 個技能槽',1,2,4],
  guard:['屏障裂解','防禦僅減傷 ','%',50,25,0],
  switchCost:['艙壓異常','主動換入者損失上限 ','%',10,25,50],
  aid:['訊號干擾','支援增傷降至 ','%',30,10,0],
  reflect:['鏡面星穹','反射隊伍輸出的 ','%',10,30,60],
  bench:['遠端腐化','後備每回合損失上限 ','%',3,8,15],

  opening:['無光降臨','前 ',' 回合首領減傷 90%',1,2,3],
  cap:['相位壁壘','每隊單次輸出上限 ','',450,300,150],
  plating:['黑曜裝甲','首領常駐減傷 ','%',20,45,70],
  meteor:['天火','每兩回合全體追加 ',' 傷害',100,250,500],
  doom:['歸零時刻','第 ',' 回合起首領傷害翻三倍',6,4,2],
  pierce:['裂界','首領攻擊額外附加 ',' 無法防禦傷害',100,300,600],
  revive:['不滅星心','每場首次擊破重構 ','% 體力',25,60,100],
  eclipse:['黑潮輪轉','回合數為 ',' 的倍數回合免疫攻擊',4,3,2],
} as const;
export type Pact=keyof typeof seals;
export type Grade=0|1|2|3;
export type Pacts=Partial<Record<Pact,Grade>>;
export const keys=Object.keys(seals) as Pact[];
export const groups=['星核異變','小隊衰竭','戰術干擾','終焉天象'];
const points=[[0,6,13,20],[0,8,16,25],[0,10,20,30],[0,12,26,40]];
export const weight=(key:Pact,g:Grade)=>points[Math.floor(keys.indexOf(key)/8)][g];
export const risk=(p:Pacts)=>keys.reduce((sum,k)=>sum+weight(k,p[k]??0),0);
export const value=(p:Pacts,k:Pact,base=0)=>p[k]?Number(seals[k][2+p[k]!]):base;
export const describe=(k:Pact,g:Grade)=>seals[k][1]+seals[k][2+(g||1)]+seals[k][2];
export const preset=(g:Grade):Pacts=>Object.fromEntries(keys.map(k=>[k,g]));
export const ceiling=risk(preset(3));
