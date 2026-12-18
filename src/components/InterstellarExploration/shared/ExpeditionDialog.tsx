import React from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {usePageBack} from '../../../shell/pageBack';
export default function ExpeditionDialog({title,onClose,children}:{title:string;onClose:()=>void;children:React.ReactNode}){
 const ref=React.useRef<HTMLDialogElement>(null);
 const close=React.useRef(onClose);close.current=onClose;
 React.useEffect(()=>{const d=ref.current;if(d?.showModal)d.showModal();else d?.setAttribute('open','');return()=>d?.close?.();},[]);
 usePageBack(()=>{const dialogs=document.querySelectorAll('dialog[open]');if(dialogs[dialogs.length-1]!==ref.current)return false;close.current();});
 const host=document.querySelector('.voyage-ui')??document.body;
 return createPortal(<dialog ref={ref} className="expedition-dialog" data-expedition-dialog aria-label={title} onCancel={e=>{e.preventDefault();onClose();}}>
  <header><h2>{title}</h2><button className="bt-btn" aria-label={`關閉${title}`} onClick={onClose}><X size={18}/></button></header>
  <div className="expedition-dialog-body">{children}</div>
 </dialog>,host);
}
