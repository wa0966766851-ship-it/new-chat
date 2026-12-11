import React from 'react';
export type ExpeditionEntry={id:string;title:string;art?:'upper'|'lower';content:React.ReactNode};
/** Each mode owns a complete band. Adding a mode never places content across another mode's axis. */
export default function ExpeditionDirectory({entries}:{entries:ExpeditionEntry[]}){
 return <>{entries.map((entry,i)=><React.Fragment key={entry.id}>
  <section className={`expedition-theme-band ${entry.art==='upper'?'expedition-eclipse-band':entry.art==='lower'?'expedition-voyage-band':'expedition-additional-band'}`} data-testid={`${entry.id}-theme-band`} aria-label={entry.title}>
   <div className="expedition-theme-inner">{entry.content}</div>
  </section>
  <div className="expedition-boundary" data-testid={i===0?'expedition-theme-boundary':'expedition-next-boundary'} role="separator" aria-label={`${entry.title}分區結束`}/>
 </React.Fragment>)}<div data-testid="future-expeditions" className="expedition-future" aria-hidden="true"/></>;
}
