export type InterstellarVariant='legacy'|'eclipse';
export function interstellarBattleSkin(mode:string|undefined,variant?:InterstellarVariant):'default'|'eclipse'{
 return mode==='interstellar'&&variant!=='legacy'?'eclipse':'default';
}
