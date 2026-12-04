import React from 'react';
import {Compass,Fuel,Diamond,Coins,Package,Shield,ArrowLeft,LogOut} from 'lucide-react';
export default function VoyageRunHeader(p:{layer:number;name:string;fuel:number;maxFuel:number;diamonds:number;beans:number;count:number;equipment:string;onBag:()=>void;onEquipment:()=>void;onLeave?:()=>void;onEnd:()=>void}){
 return <header className="voyage-run-header" data-testid="voyage-run-header">
  <div className="voyage-run-title"><Compass size={24}/><div><div className="voyage-eyebrow">VOYAGE / SECTOR {String(p.layer).padStart(2,'0')}</div><h1>{p.name}</h1></div></div>
  <div className="voyage-run-resources">
   <div className="voyage-fuel" title="可前進或後退至任一點；每20%圖寬的直線距離消耗1燃料，向上取整"><Fuel size={18}/><span>燃料 <b>{p.fuel}<small> / {p.maxFuel}</small></b></span><progress value={p.fuel} max={p.maxFuel}/></div>
   <div title="鑽石"><Diamond size={16}/><b>{p.diamonds}</b></div><div title="賽爾豆"><Coins size={16}/><b>{p.beans}</b></div>
  </div>
  <nav className="voyage-run-tools" aria-label="航行操作">
   <button className="bt-btn" data-testid="voyage-equipment-open" onClick={p.onEquipment} title={p.equipment}><Shield size={16}/><span>{p.equipment}</span></button>
   <button className="bt-btn" data-testid="voyage-bag-open" onClick={p.onBag}><Package size={16}/>背包 <b>{p.count}</b></button>
   {p.onLeave&&<button className="bt-btn" data-testid="legacy-run-leave" onClick={p.onLeave}><ArrowLeft size={16}/>暫離</button>}
   <button className="bt-btn voyage-end" onClick={p.onEnd} title="結束本次探索並結算"><LogOut size={16}/><span>結束</span></button>
  </nav>
 </header>;
}
