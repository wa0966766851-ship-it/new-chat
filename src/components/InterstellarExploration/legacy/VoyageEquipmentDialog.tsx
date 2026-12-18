import React from 'react';
import ExpeditionDialog from '../shared/ExpeditionDialog';
import ExpeditionEquipmentPicker from '../shared/ExpeditionEquipmentPicker';
import {EQUIPMENT_CHANGE_COST,canManageRun} from '../../../modes/interstellar/legacy/management';
export default function VoyageEquipmentDialog({run,onChange,onClose}:{run:any;onChange:(type:'suit'|'title',id:string)=>void;onClose:()=>void}){
 const [draft,setDraft]=React.useState({type:run.equipType as 'suit'|'title',id:run.equipId as string});
 const same=draft.type===run.equipType&&draft.id===run.equipId,locked=!canManageRun(run);
 return <ExpeditionDialog title="途中換裝" onClose={onClose}>
  <p className="bt-muted text-sm mb-4">持有 {run.saerBeans} 賽爾豆。確認更換才支付 {EQUIPMENT_CHANGE_COST} 賽爾豆；瀏覽與取消不扣費，換裝不恢復 HP／PP。</p>
  <ExpeditionEquipmentPicker type={draft.type} id={draft.id} onChange={(type,id)=>setDraft({type,id})}/>
  <footer className="voyage-dialog-actions"><span className="bt-muted text-xs">{locked?'戰鬥或結算中，只可查看':same?'目前使用中':run.saerBeans<EQUIPMENT_CHANGE_COST?'賽爾豆不足':''}</span><button className="bt-btn" onClick={onClose}>取消</button><button className="voyage-primary" disabled={same||locked||run.saerBeans<EQUIPMENT_CHANGE_COST} onClick={()=>onChange(draft.type,draft.id)}>確認換裝 · {EQUIPMENT_CHANGE_COST} 賽爾豆</button></footer>
 </ExpeditionDialog>;
}
