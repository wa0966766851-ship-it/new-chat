import {unpackReviewedKits} from './packedReviewedKits';
import type {KitEntry} from '../effects/effectSystem.schema';
export type OfficialEffectRow={
 id:number;info:string;sample:string;skills:number;status:string;reason:string;tags:string[];
 ops:string[];suggest:string[];rest:string[];damageKinds:string[];damageNeedsReview:boolean;
 damageKindInferred:boolean;damageEvidence:{kind:string;text:string;inferred:boolean}[];
 parameterReview:boolean;contractValid:boolean;contractIssues:string[];propertyPreset?:KitEntry[];
};
let loaded:Promise<OfficialEffectRow[]>|undefined;
/** Only opened catalogue pages download/decompress the official evidence. */
export function loadOfficialEffectCatalog():Promise<OfficialEffectRow[]> {
 return loaded??=import('./officialEffects.packed.json').then(m=>unpackReviewedKits<OfficialEffectRow[]>(m.default))
  .catch(error=>{loaded=undefined;throw error;});
}
