import assert from 'node:assert/strict';
import {exclusiveTraitGlyph} from '../src/battle/exclusiveTraitPresentation';
for(const [input,expected] of [
 [{name:'無序'},'無'],[{name:'原名',badgeChar:'「幻世」'},'幻'],[{name:'劍',badgeChar:'劍'},'劍'],
 [{name:'𠮷祥'},'𠮷'],[{name:'「」'},'?'],[undefined,'?'],
] as const){
 const before=JSON.stringify(input);assert.equal(exclusiveTraitGlyph(input),expected);
 assert.equal(Array.from(exclusiveTraitGlyph(input)).length,1);assert.equal(JSON.stringify(input),before);
}
console.log('專屬徽章：一字、無引號、Unicode完整且不改名稱／描述通過');
