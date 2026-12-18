import React from 'react';
import SuitSelect,{type EquipType} from '../eclipse/SuitSelect';
import {useEclRootRef} from '../eclipse/parts';
/** Shared visual selector; mode-specific rewards are explicitly excluded from voyage equipment. */
export default function ExpeditionEquipmentPicker({type,id,onChange}:{type:EquipType;id:string;onChange:(type:EquipType,id:string)=>void}){
 const [query,setQuery]=React.useState('');
 const rootRef=useEclRootRef();
 return <div ref={rootRef} className="ecl-root expedition-equipment-picker" data-testid="expedition-equipment-picker">
  <input className="voyage-search" aria-label="搜尋出戰裝備" placeholder="搜尋裝備名稱或效果" value={query} onChange={e=>setQuery(e.target.value)}/>
  <SuitSelect equipType={type} equipId={id} onChange={onChange} showModePerks={false} filterText={query}/>
 </div>;
}
