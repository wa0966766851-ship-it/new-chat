import React from 'react';
import {Compass,Fuel,Diamond,Package,Shield,ArrowLeft,LogOut} from 'lucide-react';
import BeanIcon from './BeanIcon';
import type {Elf} from '../../../types';
import {ElfAvatar} from '../../SeerImages';
import {isAliveBySurvivalRule} from '../../../battle/survivalRules';
export default function VoyageRunHeader(p:{layer:number;name:string;fuel:number;maxFuel:number;diamonds:number;beans:number;count:number;equipment:string;onBag:()=>void;onEquipment:()=>void;onLeave?:()=>void;onEnd:()=>void;team?:Elf[]}){
 return <header className="voyage-run-header" data-testid="voyage-run-header">
  <div className="voyage-run-title"><Compass size={24}/><div><div className="voyage-eyebrow">VOYAGE / SECTOR {String(p.layer).padStart(2,'0')}</div><h1>{p.name}</h1></div></div>
  {/* 2026-12-12：出戰隊伍常駐在標題列（原本要打開背包才知道隊伍有誰）；點擊開背包。 */}
  {!!p.team?.length&&<button type="button" className="voyage-team-strip" data-testid="voyage-team-strip" onClick={p.onBag} title="出戰隊伍（點擊開啟背包）">
   {p.team.slice(0,6).map((e,i)=>{const max=e.maxHp||1,hp=Math.max(0,e.currentHp??max),dead=!isAliveBySurvivalRule(e.currentHp,e.survivalRule),lv=Number(e.level)||100;
    return <span key={e.battleId??i} className="voyage-team-mate" data-dead={dead||undefined} title={`${e.name}　Lv.${lv}　${Math.round(hp)}/${max}`}>
     <span className="av"><ElfAvatar elf={e} kind="head" className="w-full h-full object-cover"/></span>
     {i===0&&<em className="lead">首</em>}{lv>100&&<em className="lv">{lv}</em>}
     <i style={{width:`${dead?0:Math.min(100,hp/max*100)}%`}} data-low={hp/max<.3||undefined}/>
    </span>;})}
  </button>}
  <div className="voyage-run-resources">
   <div className="voyage-fuel" title="可前進或後退至任一點；每20%圖寬的直線距離消耗1燃料，向上取整"><Fuel size={18}/><span>燃料 <b>{p.fuel}<small> / {p.maxFuel}</small></b></span><progress value={p.fuel} max={p.maxFuel}/></div>
   <div title="鑽石"><Diamond size={16}/><b>{p.diamonds}</b></div><div title="賽爾豆"><BeanIcon size={18}/><b>{p.beans}</b></div>
  </div>
  <nav className="voyage-run-tools" aria-label="航行操作">
   <button className="bt-btn" data-testid="voyage-equipment-open" onClick={p.onEquipment} title={p.equipment}><Shield size={16}/><span>{p.equipment}</span></button>
   <button className="bt-btn" data-testid="voyage-bag-open" onClick={p.onBag}><Package size={16}/>背包 <b>{p.count}</b></button>
   {p.onLeave&&<button className="bt-btn" data-testid="legacy-run-leave" onClick={p.onLeave}><ArrowLeft size={16}/>暫離</button>}
   <button className="bt-btn voyage-end" onClick={p.onEnd} title="結束本次探索並結算"><LogOut size={16}/><span>結束</span></button>
  </nav>
 </header>;
}
