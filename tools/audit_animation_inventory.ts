import fs from 'node:fs';
import {PET_ANIMATION_ASSETS} from '../src/battle/petAnimationAssets';
import {SPINE_PET_ASSETS} from '../src/battle/spinePetAssets';
const entries=Object.entries(PET_ANIMATION_ASSETS);
const official=entries.filter(([,a])=>!('custom' in a&&a.custom));
const custom=entries.filter(([,a])=>'custom' in a&&a.custom);
const report={
 generatedFrom:'src/battle/petAnimationAssets.ts + src/battle/spinePetAssets.ts',
 officialPetEntries:official.length,officialPetUniqueClips:new Set(official.map(([,a])=>a.clip)).size,
 customEntries:custom.length,spineEntries:Object.keys(SPINE_PET_ASSETS).length,
 unverified:entries.filter(([,a])=>!a.facingVerified).map(([id,a])=>({id,name:a.name,clip:a.clip,facing:a.facing,
  reason:'動畫本體尚無播放器方向證據；不以靜態立繪推定'})),
};
fs.writeFileSync('docs/audits/2026-12-11-animation-inventory.json',JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
