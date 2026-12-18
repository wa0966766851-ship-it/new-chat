/** 同屏對戰依選招階段交接；連線畫面的本機席位優先。 */
export function localControlSide(mode:string|undefined,phase:string,owner?:'p1'|'p2'|null){
  return owner??(mode==='PVP'&&phase==='p2_select'?'p2':'p1');
}
export function nextLocalPhase(p1Pending:boolean,p2Pending:boolean){
  return p1Pending?'p1_select':p2Pending?'p2_select':'resolving';
}
