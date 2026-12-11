/** Keep a bounded activity history without changing resource or reward rules. */
export function recordRunEvent(run:any,text:string):any{
 return {...run,chronicle:[text,...(Array.isArray(run.chronicle)?run.chronicle:[])].slice(0,100)};
}
