import type {Elf} from '../types';
import {selectedElfSkin} from '../data/elfSkins';
/**
 * 新時代官方動作（Spine 技能時間軸 pskilltimeline_spines_*；@seer-pet-anim/spine-bundle 解析、spine-renderer 播放）。
 * 與 SWF 動作（petAnimationAssets）分開登記：只收已逐檔核對 hash／大小／sha256 的官方 bundle。
 *
 * 官方戰鬥把雙方原點放在畫面中心 ±4 世界單位、動畫縮放 1.25 → 對手在內容空間 reach＝8/1.25＝6.4 單位處。
 * 本專案場地比官方寬，直接照播會「打在場地中間」。改為出招時讓施放者走向對手：
 * 位移＝(對手中心 − 自身原點) − reach×每單位像素，招式結束再退回原位。
 */
export interface SpinePetAsset {
 name:string; body:string; entry:string; hash:string; size:number; sha256:string;
 /** 骨架朝向（官方左側＝朝右）。 */ facing:'right';
 /** 官方佈局中對手所在的內容座標距離（單位＝骨架×scale）。 */ reach:number;
 /** 本專案動作 → 官方序列。 */ sequences:{standby:string;attack:string;sa:string;cp:string;hited:string;extra:string;ultimate:string};
 /** 出招時走向對手的序列（全屏特寫序列也一併位移，特寫落在對手一側）。 */ approach:readonly string[];
}
const SEQ={standby:'await',attack:'attack',sa:'sa',cp:'cp',hited:'hited',extra:'cp',ultimate:'hidemove'} as const;
const APPROACH=['attack','sa','cp','hidemove'] as const;
export const SPINE_PET_ASSETS={
 weiershiOriginal:{name:'薇爾詩',body:'/seer/body/4000.png',entry:'pskilltimeline_spines_4000',hash:'38988f30b6aa0770ae7a4b92c16d946f',size:6609738,sha256:'8da3c8f16e9ed1464116ed2401ac3efdd1b5e6581bdcb7536142ffed92d79da3',facing:'right',reach:6.4,sequences:SEQ,approach:APPROACH},
 weiershiLife:{name:'於生命中得見·薇爾詩',body:'/seer/body/1400837.png',entry:'pskilltimeline_spines_1400837',hash:'94753018b662fc944e9b1b90ce9b635c',size:6296605,sha256:'27252219aeff5ae533284739f0377a37a819e739b65e54283a8ca4b6d04a2295',facing:'right',reach:6.4,sequences:SEQ,approach:APPROACH},
} as const satisfies Record<string,SpinePetAsset>;
export type SpinePetAssetId=keyof typeof SPINE_PET_ASSETS;
export const isSpinePetAsset=(id:unknown):id is SpinePetAssetId=>typeof id==='string'&&Object.hasOwn(SPINE_PET_ASSETS,id);

/** 外觀 → Spine 動作；只認皮膚明確登記的 spineAssetId，或預設外觀立繪與登記立繪相同。 */
export function spinePetBinding(elf:Pick<Elf,'id'|'name'|'skinId'|'path'>):SpinePetAssetId|null{
 const skin=selectedElfSkin(elf) as {spineAssetId?:string}|undefined;
 if(elf.skinId)return isSpinePetAsset(skin?.spineAssetId)?skin!.spineAssetId as SpinePetAssetId:null;
 const hit=Object.entries(SPINE_PET_ASSETS).find(([,meta])=>meta.body===elf.path);
 return hit?hit[0] as SpinePetAssetId:null;
}

export {spineApproachOffset} from './spineApproach';
