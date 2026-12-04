/** Settlement must survive leaving before the final presentation finishes. */
export function createBattleEndDelivery<T>(callback:()=>((winner:string,team:T[])=>unknown)|undefined){
 let sent=false;
 return {delivered:()=>sent,notify(winner:string,team:T[]){
  if(sent)return false;sent=true;
  try{callback()?.(winner,team);return true;}catch(error){sent=false;throw error;}
 }};
}
