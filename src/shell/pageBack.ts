import {useEffect,useRef} from 'react';
export const PAGE_BACK_EVENT='seer-page-back';
/** A mounted subpage handles Back before the shell falls back to the lobby. */
export function requestPageBack():boolean{
 if(typeof window==='undefined')return false;
 const event=new window.CustomEvent(PAGE_BACK_EVENT,{cancelable:true});window.dispatchEvent(event);return event.defaultPrevented;
}
export function usePageBack(handler:()=>void|boolean,enabled=true){
 const callback=useRef(handler);callback.current=handler;
 useEffect(()=>{if(!enabled)return;const run=(event:Event)=>{if(!event.defaultPrevented&&callback.current()!==false)event.preventDefault();};window.addEventListener(PAGE_BACK_EVENT,run);return()=>window.removeEventListener(PAGE_BACK_EVENT,run);},[enabled]);
}
