/** 只處理專屬特性（soulMark）的代表字；其他四類保留完整名稱。 */
export const EXCLUSIVE_TRAIT_BADGES:Readonly<Record<string,{name:string;glyph:string}>>={
 '5022':{name:'無序.六刃',glyph:'六'},'7070':{name:'魔化.雷伊',glyph:'魔'},
 '5037':{name:'魔化.瑞爾斯',glyph:'劣'},'5038':{name:'不滅.艾恩斯',glyph:'焚'},
 '5039':{name:'毀滅之神.莫迪西斯',glyph:'滅'},'5040':{name:'赫爾卡星魂',glyph:'赫'},
 '5043':{name:'終焉戰神.蓋亞',glyph:'戰'},'5044':{name:'炫彩山之神.迪符特',glyph:'彩'},
 '5045':{name:'月鈴極樂·奈尼芬多',glyph:'樂'},'5046':{name:'聖光天馬.珀伽索斯',glyph:'伽'},
 '5049':{name:'格勞恩斯',glyph:'煷'},'5050':{name:'洪荒·列奧尼達',glyph:'荒'},
 '5052':{name:'趙雲',glyph:'膽'},'5053':{name:'晻藹夜靈.布萊克',glyph:'藹'},
 '5057':{name:'無序·怒殛',glyph:'殛'},'arena_12':{name:'無為龍者',glyph:'O'},
 'arena_13':{name:'龍錄天鋒',glyph:'鋒'},'arena_14':{name:'無極聖武',glyph:'武'},
 'arena_15':{name:'命運龍輪 莫伊萊',glyph:'輪'},'arena_16':{name:'鎮世龍魂・龍之治癒',glyph:'滯'},
 'wiki_4937':{name:'星光·雷納多',glyph:'納'},'5058':{name:'幻世·海瑟薇',glyph:'薇'},
};
type Owner={id?:string;name?:string};
function assigned(owner?:Owner){
 if(!owner)return;
 const exact=EXCLUSIVE_TRAIT_BADGES[String(owner.id)];
 return exact?.name===owner.name?exact:Object.values(EXCLUSIVE_TRAIT_BADGES).find(e=>e.name===owner.name);
}
export function exclusiveTraitGlyph(definition:{name?:string;badgeChar?:string}|undefined|null,owner?:Owner):string {
 if(!definition)return '?';
 const configured=assigned(owner);if(configured)return configured.glyph;
 const value=String(definition?.badgeChar||definition?.name||'').replace(/[「」『』【】“”‘’"'\s]/gu,'');
 return Array.from(value)[0]||'?';
}
/** 舊存檔仍可讀取原名稱／機制；只補正專屬特性的徽章欄位。 */
export function withExclusiveTraitBadge<T extends Owner&{soulMark?:{name?:string;badgeChar?:string}}>(elf:T):T{
 const configured=assigned(elf);
 return !configured||!elf.soulMark||elf.soulMark.badgeChar===configured.glyph?elf:{...elf,soulMark:{...elf.soulMark,badgeChar:configured.glyph}};
}
