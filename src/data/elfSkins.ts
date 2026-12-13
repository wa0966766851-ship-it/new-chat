import type {Elf} from '../types';
import type {PetAnimationAssetId} from '../battle/petAnimationAssets';

export interface ElfSkin {
 id:string; name:string; elfId:string; elfName:string; body:string;
 /** 有專用頭像時直接使用；否則從本皮膚立繪呈現頭像，不回到另一款外觀。 */
 head?:string;
 /** 動作屬於這款外觀；不得按精靈序號猜官方素材。 */
 animationAssetId?:PetAnimationAssetId;
 /** 新時代 Spine 動作（battle/spinePetAssets 的鍵）。 */
 spineAssetId?:string;
 portrait?:{scale?:number;origin?:string;position?:string};
}
/** 純外觀資料；不覆寫技能、魂印、種族或實戰數值。 */
export const ORIGINAL_REY_SKIN={id:'rey-original',name:'普通雷伊',body:'/seer/body/70.png',head:'/seer/head/70.png',animationAssetId:'rey70'} as const;
/** 聖靈譜尼可選用原版譜尼外觀；共用300動畫，不改本身戰鬥資料。 */
export const ORIGINAL_PUNI_SKIN={id:'puni-original',name:'原版譜尼',elfId:'5000',elfName:'聖靈譜尼',body:'/seer/body/300.png',head:'/seer/head/300.png',animationAssetId:'puni'} as const;
/**
 * 咤克斯三化身（憤怒／貪婪／恐懼）。原廠是同一模型、同一張近灰階圖集，差別只在影格 addColor；
 * 這裡把三者的立繪與動作都掛在「湮滅之主・咤克斯」底下當皮膚，任何一隻都能直接切換驗收。
 * 恐懼的化身同時是獨立精靈（5025），兩邊共用同一份素材。
 */
const ZHAKESI_BODY='/elf-art/zhakesi_fear_body.png',ZHAKESI_HEAD='/elf-art/zhakesi_fear_head.png';
export const ZHAKESI_AVATAR_SKINS:readonly ElfSkin[]=[
 {id:'zhakesi-fear',name:'恐懼的化身',elfId:'5024',elfName:'湮滅之主・咤克斯',body:ZHAKESI_BODY,head:ZHAKESI_HEAD,animationAssetId:'zhakesi15010'},
 {id:'zhakesi-wrath',name:'憤怒的化身',elfId:'5024',elfName:'湮滅之主・咤克斯',body:ZHAKESI_BODY,head:ZHAKESI_HEAD,animationAssetId:'zhakesi15008'},
 {id:'zhakesi-greed',name:'貪婪的化身',elfId:'5024',elfName:'湮滅之主・咤克斯',body:ZHAKESI_BODY,head:ZHAKESI_HEAD,animationAssetId:'zhakesi15009'},
];
/**
 * 岳峙淵渟.卡修斯 的兩套外觀（2026-10-31）。
 *  - 聖地卡修斯（3568）：預設外觀，SEER_ID_OVERRIDES 已指向此 id
 *  - 原版卡修斯（798）：最初型態，作為可切換皮膚
 * 純外觀；不覆寫技能、魂印、種族或實戰數值。
 */
export const CASSIUS_SKINS:readonly ElfSkin[]=[
 {id:'cassius-shandi',name:'聖地卡修斯',elfId:'5041',elfName:'岳峙淵渟.卡修斯',body:'/seer/body/3568.png',head:'/seer/head/3568.png',animationAssetId:'cassiusShandi'},
 {id:'cassius-original',name:'原版卡修斯',elfId:'5041',elfName:'岳峙淵渟.卡修斯',body:'/seer/body/798.png',head:'/seer/head/798.png',animationAssetId:'cassiusOriginal'},
];
export const GAIA_SKINS:readonly ElfSkin[]=[
 {id:"gaia-original",name:"原版蓋亞",elfId:"5043",elfName:"終焉戰神.蓋亞",body:"/seer/body/261.png",head:"/seer/head/261.png",animationAssetId:"finalGaia"},
 {id:"gaia-godslayer",name:"滅戰神決蓋亞",elfId:"5043",elfName:"終焉戰神.蓋亞",body:"/seer/body/4766.png",head:"/seer/head/4766.png",animationAssetId:"gaiaGodslayer"},
];
/** 聖靈奧斯卡（5048）：預設外觀為皮膚599 創界衣缽（素材 1400599，由 SEER_ID_OVERRIDES 指定）；原版 3425 可切換。純外觀。 */
export const OSCAR_SKINS:readonly ElfSkin[]=[
 {id:'oscar-genesis',name:'創界衣缽·奧斯卡',elfId:'5048',elfName:'聖靈奧斯卡',body:'/seer/body/1400599.png',head:'/seer/head/1400599.png',animationAssetId:'oscarGenesis'},
 {id:'oscar-original',name:'聖靈守護奧斯卡',elfId:'5048',elfName:'聖靈奧斯卡',body:'/seer/body/3425.png',head:'/seer/head/3425.png',animationAssetId:'oscarOriginal'},
];
/** 趙雲（5052）：預設 4421 赤膽游龍·趙雲；滄浪龍吟、聖貫宙合已核對官方原生動畫；各自登記來源與原始朝向。純外觀。 */
export const ZHAOYUN_SKINS:readonly ElfSkin[]=[
 {id:'zhaoyun-original',name:'赤膽游龍·趙雲',elfId:'5052',elfName:'趙雲',body:'/seer/body/4421.png',head:'/seer/head/4421.png',animationAssetId:'zhaoyun4421'},
 {id:'zhaoyun-canglang',name:'滄浪龍吟',elfId:'5052',elfName:'趙雲',body:'/seer/body/1400748.png',head:'/seer/head/1400748.png',animationAssetId:'zhaoyunCanglang'},
 {id:'zhaoyun-shengguan',name:'聖貫宙合',elfId:'5052',elfName:'趙雲',body:'/seer/body/1400887.png',head:'/seer/head/1400887.png',animationAssetId:'zhaoyunShengguan'},
];
/** 起始災厄.潘朵拉（5056）：使用者指定不用原本外觀；預設最新皮膚夜宴餘杯·潘多拉，萌皮災厄萌妃可切換。純外觀。 */
export const PANDORA_SKINS:readonly ElfSkin[]=[
 {id:'pandora-banquet',name:'夜宴餘杯·潘多拉',elfId:'5056',elfName:'起始災厄.潘朵拉',body:'/seer/body/1400893.png',head:'/seer/head/1400893.png',animationAssetId:'pandoraBanquet'},
 {id:'pandora-moe',name:'災厄萌妃',elfId:'5056',elfName:'起始災厄.潘朵拉',body:'/seer/body/1400334.png',head:'/seer/head/1400334.png',animationAssetId:'pandoraMoe'},
];
/** 啟靈元神（5060）：使用者指定只用兩款皮膚（不含原皮 3986）；預設夏日风情。純外觀。 */
export const QILING_SKINS:readonly ElfSkin[]=[
 {id:'qiling-summer',name:'夏日风情·启灵元神',elfId:'5060',elfName:'啟靈元神',body:'/seer/body/1400396.png',head:'/seer/head/1400396.png',animationAssetId:'qilingSummer'},
 {id:'qiling-winter',name:'冬雪感召·启灵元神',elfId:'5060',elfName:'啟靈元神',body:'/seer/body/1400427.png',head:'/seer/head/1400427.png',animationAssetId:'qilingWinter'},
];
/** 薇爾詩（5061）：原皮與於生命中得見（1400837）。動作是新時代 Spine 時間軸（battle/spinePetAssets）。純外觀。 */
export const WEIERSHI_SKINS:readonly ElfSkin[]=[
 {id:'weiershi-original',name:'薇爾詩',elfId:'5061',elfName:'薇爾詩',body:'/seer/body/4000.png',head:'/seer/head/4000.png',spineAssetId:'weiershiOriginal'},
 {id:'weiershi-life',name:'於生命中得見·薇爾詩',elfId:'5061',elfName:'薇爾詩',body:'/seer/body/1400837.png',head:'/seer/head/1400837.png',spineAssetId:'weiershiLife'},
];
/**
 * 聖光·莫妮卡（5062）：四款外觀，body/head 皆用 SeerAPI pet_skin 的 resource id。純外觀。
 * 2026-12-07 接上官方原生 .pet 動作：3711／1400286／1400813 各自有同資源的 bundle；
 * 皮膚 1400819 官方索引沒有動畫（ppets_1400819 不存在），故借用「莫妮卡」本體 3355 的動作（monikaBase），
 * 而不是借用聖光莫妮卡 3711 的動作——這款外觀就叫「莫妮卡」，3355 才是它的本體動作來源。
 */
export const MONIKA_SKINS:readonly ElfSkin[]=[
 {id:'monika-original',name:'聖光·莫妮卡',elfId:'5062',elfName:'聖光·莫妮卡',body:'/seer/body/3711.png',head:'/seer/head/3711.png',animationAssetId:'monika'},
 {id:'monika-base',name:'莫妮卡',elfId:'5062',elfName:'聖光·莫妮卡',body:'/seer/body/1400819.png',head:'/seer/head/1400819.png',animationAssetId:'monikaBase'},
 {id:'monika-cloud',name:'云端少女·莫妮卡',elfId:'5062',elfName:'聖光·莫妮卡',body:'/seer/body/1400286.png',head:'/seer/head/1400286.png',animationAssetId:'monikaCloud'},
 {id:'monika-swallow',name:'燕归青野·莫妮卡',elfId:'5062',elfName:'聖光·莫妮卡',body:'/seer/body/1400813.png',head:'/seer/head/1400813.png',animationAssetId:'monikaSwallow'},
];
/** 不提供「原始外觀」選項的精靈（使用者指定不用原本皮膚）。 */
const NO_ORIGINAL_SKIN=new Set(['5056','5060','5061','5062']); // 5061 薇爾詩／5062 莫妮卡：原皮各自以 weiershi-original／monika-original 明列
export const ELF_SKINS:readonly ElfSkin[]=[
 {id:'rebirth-wing-dragon',name:'千古龍帝·重生之翼',elfId:'2987',elfName:'重生之翼',body:'/seer/body/1400171.png',head:'/seer/head/1400171.png',animationAssetId:'rebirthWingDragon'},
 {id:'rebirth-wing-matrix',name:'神經矩陣·重生之翼',elfId:'2987',elfName:'重生之翼',body:'/seer/body/1400509.png',head:'/seer/head/1400509.png',animationAssetId:'rebirthWingMatrix'},
 ...[{id:'hermes-original',name:'赫爾墨斯',resource:2102,animationAssetId:'hermesOriginal' as const},{id:'hermes-dream',name:'夢赫爾墨斯',resource:3420,animationAssetId:'hermesDream' as const}].map(s=>({id:s.id,name:s.name,elfId:'5059',elfName:'夢境之神.赫爾墨斯',body:`/seer/body/${s.resource}.png`,head:`/seer/head/${s.resource}.png`,animationAssetId:s.animationAssetId})),
 ...[{id:'hathaway-original',name:'幻世·海瑟薇',resource:3529,animationAssetId:'hathawayOriginal' as const},{id:'hathaway-police',name:'時空女警',resource:1400299,animationAssetId:'hathawayPolice' as const},{id:'hathaway-moe',name:'萌瞳薇薇',resource:1400239,animationAssetId:'hathawayMoe' as const}].map(s=>({id:s.id,name:s.name,elfId:'5058',elfName:'幻世·海瑟薇',body:`/seer/body/${s.resource}.png`,head:`/seer/head/${s.resource}.png`,animationAssetId:s.animationAssetId})),
 ...PANDORA_SKINS,...QILING_SKINS,...WEIERSHI_SKINS,...MONIKA_SKINS,
 ...[{id:'dido-detective',name:'剖玄析微·蒂小朵',resource:1400473,animationAssetId:'didoDetective' as const},{id:'dido-original',name:'蒂朵',resource:4377,animationAssetId:'didoOriginal' as const},{id:'dido-summer',name:'汐風微涼·蒂朵',resource:1400467,animationAssetId:'didoSummer' as const}].map(s=>({id:s.id,name:s.name,elfId:'5055',elfName:'蒂朵',body:`/seer/body/${s.resource}.png`,head:`/seer/head/${s.resource}.png`,animationAssetId:s.animationAssetId})),
 { id: 'huoguang-beiming', name: '北冥之怒·霍光', elfId: '5051', elfName: '霍光', body: '/seer/body/1400551.png', head: '/seer/head/1400551.png', animationAssetId: 'huoguangBeiming' }, ...GAIA_SKINS,...ZHAOYUN_SKINS,...OSCAR_SKINS,...ZHAKESI_AVATAR_SKINS,ORIGINAL_PUNI_SKIN,...CASSIUS_SKINS,{
 id:'rey-thunder-dragon-v1',name:'雷龍之翼',elfId:'5029',elfName:'異境神霆·雷伊',body:'/elf-skins/rey-thunder-dragon-v1.png',portrait:{scale:3,origin:'50% 70%',position:'50% 60%'},
}, ...[{elfId:'5029',elfName:'異境神霆·雷伊'},{elfId:'7070',elfName:'魔化.雷伊'},{elfId:'707070',elfName:'墜霆.雷伊'}].map(owner=>({
 ...owner,...ORIGINAL_REY_SKIN,
}))];
export function availableElfSkins(elf:Pick<Elf,'id'|'name'>){
 const original:ElfSkin={id:'',name:'原始外觀',elfId:String(elf.id),elfName:elf.name,body:''};
 const own=ELF_SKINS.filter(s=>String(elf.id)===s.elfId||elf.name===s.elfName);
 return NO_ORIGINAL_SKIN.has(String(elf.id))&&own.length?own:[original,...own];
}
export function selectedElfSkin(elf:Pick<Elf,'id'|'name'|'skinId'>){
 return availableElfSkins(elf).find(s=>s.id===elf.skinId);
}
