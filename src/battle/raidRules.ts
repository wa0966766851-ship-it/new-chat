/** 共鬥純規則（不依賴戰鬥引擎）：介面判斷誰該下指令、撤退觀戰。2026-12-14 自 raidEngine 拆出。 */
import type {Raid,Seat} from './worldBoss';

type Squad=Raid['sides'][number];
export const participating=(s:Squad)=>!s.retired&&(s.forced||!!s.units[s.active].hp);
export const needsReplacement=(r:Raid)=>r.sides.some(s=>!s.retired&&s.forced);
export const needsCommand=(r:Raid,i:Seat)=>participating(r.sides[i])&&(!needsReplacement(r)||r.sides[i].forced);

export function spectate(r:Raid,i:Seat):Raid{
  if(!participating(r.sides[i])||!participating(r.sides[1-i]))return r;
  const sides=r.sides.slice();
  sides[i]={...sides[i],retired:true,forced:false,choices:[],state:undefined,units:sides[i].units.map(u=>({...u,hp:0}))};
  return {...r,sides,intent:undefined,log:['P'+(i+1)+' 撤退觀戰',...r.log].slice(0,24)};
}
