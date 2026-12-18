import React from "react";
import { motion } from "motion/react";
import type { Elf } from "../../types";
import { appearanceElf } from "../../battle/illusionPresentation";
import { ElfAvatar } from "../SeerImages";
import { hiddenFromViewer } from "../../battle/viewerPerspective";
import { useBattleViewMode } from "../../battle/viewerMode";
import { placeSprite, spriteHeightRatio, battleSpriteSizeRatio, BATTLE_GROUND_LIFT, type OpaqueBox, type VisibleBox } from "../../battle/spriteMetrics";
import { BATTLE_LAYERS } from "../../battle/battleLayers";
import { measureOpaqueBoxResult as measure } from "../../battle/opaqueMeasure";
import { registerVisibleBox, notifyVisibleBoxChanged, subscribeVisibleBox, getVisibleBox, popupAnchor } from "../../battle/visibleBox";
import {animationModeFor,animationSpeed,readAnimationSettings,BATTLE_ANIMATION_EVENT} from '../../battle/animationSettings';
import {petAnimationBinding,isPetDegraded,onPetDegraded,type PetAction} from '../../battle/petAnimationRegistry';
import {battleSpriteProfile} from '../../battle/seerAssets';
import {battleFormAsset} from '../../battle/battleFormPresentation';
import {usePetFormPlayback} from './usePetFormPlayback';
import {useFullscreenFxActive} from '../../battle/fullscreenFx';
import {isFifthSkillAnim,ultimateSequenceOf} from '../../battle/petActionRouting';
import {UnknownElfAction} from './UnknownElfAction';
import {PET_ANIMATION_ASSETS,type PetAnimationAsset} from '../../battle/petAnimationAssets';
const PetActionSprite=React.lazy(()=>import('./PetActionSprite').then(m=>({default:m.PetActionSprite})));
const SpinePetSprite=React.lazy(()=>import('./SpinePetSprite').then(m=>({default:m.SpinePetSprite})));
import {spinePetBinding,SPINE_PET_ASSETS} from '../../battle/spinePetAssets';

/**
 * 把子層（飄字、技能名）放在該側立繪「實際可見框」上：水平置中於可見框、垂直取可見框高度的 fraction 處（自上緣往下）。
 * 位置讀 getVisibleBox（有動畫時為動畫當前包圍框）；resize、換人、載圖、動畫切換時重算；讀不到時沿用 fallbackBottom。
 */
/** 同一幀內多次「可見框變了」只量一次版面。 */
const framePlacements = new Set<() => void>();
let framePlacementScheduled = false;
function placeNextFrame(place: () => void) {
  framePlacements.add(place);
  if (framePlacementScheduled) return;
  framePlacementScheduled = true;
  requestAnimationFrame(() => {
    framePlacementScheduled = false;
    const jobs = [...framePlacements]; framePlacements.clear();
    for (const job of jobs) job();
  });
}
export const AnchoredToVisible: React.FC<{ side: "p1" | "p2"; fraction: number; fallbackBottom: number; className?: string; z?: number; children?: React.ReactNode; deps?: unknown }> = ({ side, fraction, fallbackBottom, className, z, children, deps }) => {
  const ref = React.useRef<HTMLDivElement>(null);
  const place = React.useCallback(() => {
    const el = ref.current, parent = el?.parentElement; if (!el || !parent) return;
    const box = getVisibleBox(side), pr = parent.getBoundingClientRect();
    if (!box) { el.style.removeProperty("left"); el.style.bottom = `${fallbackBottom}px`; return; }
    const a = popupAnchor(box);
    const y = box.top + (box.bottom - box.top) * fraction;
    el.style.left = `${a.x - pr.left}px`;
    el.style.bottom = `${Math.max(0, pr.bottom - y)}px`;
  }, [side, fraction, fallbackBottom]);
  // 2026-11-29 效能：children 每次重繪都是新物件，原本每次重繪都強制量一次版面（戰鬥一回合數十次）。
  // 改成只在「飄字數量變了」或 deps 改變時同步重算；可見框變動（動畫影格、換人）合併到下一個畫面幀一次處理。
  const count = React.Children.count(children);
  React.useLayoutEffect(() => { place(); }, [place, deps, count]);
  React.useEffect(() => subscribeVisibleBox(() => {
    if (ref.current?.firstChild) placeNextFrame(place);
  }), [place]);
  return <div ref={ref} className={className} style={{ bottom: fallbackBottom, zIndex: z }}>{children}</div>;
};

/**
 * 依身高比例擺放的戰鬥立繪：量測圖片實際不透明區域，讓可見部分高度＝場地高 × 身高比例，腳底貼地、水平置中於錨點。
 * overlay 取得可見高度（px），用來把受擊數字、技能名放在立繪上方。
 */
interface ProportionalSpriteProps {
  elf: Elf; side: "p1" | "p2"; anchorX: number; stageW: number; stageH: number;
  anim: any; dead: boolean; opacity: number;
  /** 簡易演出動畫長度（秒）；未給為 0.35。幻化／額外行動需要較長的時間才看得清楚。 */
  animDuration?: number;
  appearanceState?:Record<string,unknown>;
  action?:PetAction;actionToken?:unknown;
  canvasW?:number;
  targetX?:number;targetBox?:()=>DOMRect|null;heightRatio?:number;
  fieldH?:number;
  overlay: (visibleHeight: number) => React.ReactNode;
}
/** 第五技能且素材登記了絕招序列才改播 ultimate；否則維持既有對應。 */
const routeFifth=(action:PetAction,token:unknown,asset:Parameters<typeof ultimateSequenceOf>[0]):PetAction=>(action==='attack'||action==='sa'||action==='cp')&&isFifthSkillAnim(token)&&ultimateSequenceOf(asset)?'ultimate':action;
export const ProportionalSprite: React.FC<ProportionalSpriteProps> = ({ elf, side, anchorX, stageW, stageH, anim, animDuration, dead, opacity, overlay,appearanceState,action='standby',actionToken,canvasW,targetX,targetBox,heightRatio,fieldH }) => {
  const disguised=!!elf.illusion;
  elf = appearanceElf(elf);
  const requestedAsset=battleFormAsset(elf,disguised?undefined:appearanceState);
  // 隱匿：不可見方只顯示共用鬼影，不載入真實動作模型，也不依真實身高決定大小。
  const concealed = hiddenFromViewer(elf, side, useBattleViewMode());
  const wrap = React.useRef<HTMLDivElement>(null);
  const [m, setM] = React.useState<{ src: string; box: OpaqueBox; mirrored: boolean; measured: boolean } | null>(null);
  const [fallback, setFallback] = React.useState(false);
  const [settings,setSettings]=React.useState(readAnimationSettings);
  const [degradedTick,setDegradedTick]=React.useState(0);
  React.useEffect(()=>onPetDegraded(()=>setDegradedTick(n=>n+1)),[]);
  React.useEffect(()=>{const refresh=()=>setSettings(readAnimationSettings());window.addEventListener(BATTLE_ANIMATION_EVENT,refresh);window.addEventListener('storage',refresh);return()=>{window.removeEventListener(BATTLE_ANIMATION_EVENT,refresh);window.removeEventListener('storage',refresh);};},[]);
  const mode=animationModeFor(settings,elf);
  const fxActive=useFullscreenFxActive();
  const useActions=!concealed&&mode==='actions'&&settings.skill&&!!requestedAsset&&!dead&&opacity>0&&!(degradedTick>=0&&isPetDegraded(side,elf));
  const form=usePetFormPlayback(elf,side,requestedAsset,action as PetAction,useActions);
  // 新時代 Spine 動作（battle/spinePetAssets）：與 SWF 動作互斥。
  const spineAsset=!disguised&&!requestedAsset?spinePetBinding(elf):null;
  const useSpine=!concealed&&mode==='actions'&&settings.skill&&!!spineAsset&&!dead&&opacity>0&&!(degradedTick>=0&&isPetDegraded(side,elf));
  const [spineReady,setSpineReady]=React.useState(false);
  React.useEffect(()=>{setSpineReady(false);},[spineAsset,elf.battleId]);
  const showActions=(useActions&&form.currentReady)||(useSpine&&spineReady);

  // 量測：圖片載入後量一次；圖片來源改變（備援鏈切換）時才重量。不輪詢，避免戰鬥中持續耗用。
  React.useEffect(() => {
    let alive = true;
    let retry: ReturnType<typeof setTimeout> | undefined; let tries = 0;
    // 身分改變（幻化開始／解除、換精靈、換皮）時舊量測屬於另一張圖：必須丟棄，否則尺寸設定檔沿用舊圖。
    // 同一身分內的短暫換圖（備援鏈、透明度）才沿用上一次有效量測。
    setM(null);
    const root = wrap.current; if (!root) return;
    const pendingLoads = new Map<HTMLImageElement, EventListener>();
    const check = () => {
      if (!alive) return;
      const img = root.querySelector("img");
      // 換圖（幻化／皮膚／型態／透明度）期間沿用「上一次有效的量測」直到新圖量完，不可先設 null——
      // m 一旦為 null，visible 會跳到備援尺寸、動畫畫布跟著重排再跳回，就是「精靈偶爾變很小」。
      if (!img) { setFallback(true); return; }
      const source = img.src;
      setFallback(false);
      const done = () => {
        clearTimeout(retry);
        if (!alive || !root.contains(img) || img.src !== source || !img.naturalWidth) return;
        const src = img.currentSrc || img.src;
        const mirrored = /scaleX\(-1\)/.test(img.style.transform || "");
        setFallback(false);
        const result = measure(img);
        setM(prev => prev && prev.src === src && prev.mirrored === mirrored && (prev.measured || !result.measured) ? prev : { src, box: result.box, mirrored, measured: result.measured });
        // 量不到像素（結果未快取）：稍後重試一次，成功就換成真正的可見框。
        if (!result.measured && tries++ < 2) retry = setTimeout(() => { if (alive && root.contains(img) && img.src === source) done(); }, 600);
      };
      const previous = pendingLoads.get(img);
      if (previous) img.removeEventListener("load", previous);
      pendingLoads.delete(img);
      if (img.complete) done(); else {
        pendingLoads.set(img, done);
        img.addEventListener("load", done, { once: true });
      }
    };
    check();
    const mo = new MutationObserver(records => {
      // 同一網址的P1/P2反轉也需要重量；不因外層動作動畫反覆量圖。
      if (records.some(r => r.type === "childList" || (r.target as Element).tagName === "IMG")) check();
    });
    mo.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ["src", "style"] });
    // 持續沒有圖片才放棄舊量測（真的缺圖）；短暫換圖不會走到這裡。
    const t = setTimeout(() => { if (alive && !root.querySelector("img")) { setFallback(true); setM(null); } }, 1200);
    return () => {
      alive = false; mo.disconnect(); clearTimeout(t); clearTimeout(retry);
      pendingLoads.forEach((handler, img) => img.removeEventListener("load", handler));
    };
  }, [elf.battleId, elf.id, elf.name, elf.path, elf.skinId, side]);

  const placeholder=concealed||(!useActions&&!!m?.src.includes('/unknown_myth_ghost_'));
  const profile=placeholder?null:battleSpriteProfile(elf.name,m?.src),colossal=profile?.framing==='colossal';
  // 所有立繪（含首領）一律以同一塊場地高度為基準；首領只透過 heightRatio 略高，
  // 不再另外換用更大的場地高度，否則實際高度會變成一般精靈的兩倍、頂端直接穿出畫面。
  const layoutH=stageH;
  // 舊素材原生尺寸校準（petAnimationAssets.nativeScale）：靜態與動作共用同一倍率，切換演出模式不跳大小。
  const nativeScale = requestedAsset ? Number((PET_ANIMATION_ASSETS[requestedAsset] as PetAnimationAsset | undefined)?.nativeScale) || 1 : 1;
  const baseRatio = placeholder ? battleSpriteSizeRatio(NaN) : heightRatio??profile?.heightRatio??battleSpriteSizeRatio(Number(elf.height));
  const ratio = baseRatio * (placeholder ? 1 : nativeScale);
  const place = m && layoutH > 0 ? placeSprite(m.box, stageW, layoutH, ratio, 1, m.mirrored, colossal?'colossal':'area') : null;
  // 首領（咤克斯）比場地高：多出來的高度往下沉，頭頂留在場地上緣、腳底被下緣裁掉，
  // 與原廠實戰畫面一致；往上長就會變成「太上去了」。
  const fbSize = Math.min(stageW, stageH * 0.45);
  // 靜態圖缺檔時，原生動畫仍按本體比例擺放，不能繼承佔位頭像的小方框。
  const visible = place ? (m!.box.bottom - m!.box.top) * place.scale : useActions ? layoutH*ratio : fbSize;
  // 下沉量以「可見高度」為準（整張圖高含透明邊，用它會多沉幾個 px，頭頂就跑出場地上緣）。
  const sink = place && colossal ? Math.max(0, visible - stageH) * (profile?.sink ?? 0) : 0;
  const displayAnchor=anchorX+(side==='p1'?-1:1)*visible*(profile?.outward??0);
  const style: React.CSSProperties = place
    ? { position: "absolute", left: place.offsetX, bottom: place.offsetBottom - sink, width: place.width, height: place.height }
    : { position: "absolute", left: -fbSize / 2, bottom: 0, width: fbSize, height: fbSize, opacity: fallback ? 1 : 0 };
  // 驗收用：靜態立繪「不透明區域」相對本精靈外層 div 的幾何（px，y 以場地下緣為 0、往上為正）。
  // 原生動畫的待機框必須落在同一個矩形，切換演出模式時才不會位移或跳大小。
  const opaque = place ? (() => { const box = m!.box, s = place.scale, base = place.offsetBottom - sink;
    const l = mirroredX => place.offsetX + (mirroredX ? box.w - box.right : box.left) * s;
    const r = mirroredX => place.offsetX + (mirroredX ? box.w - box.left : box.right) * s;
    return { left: l(m!.mirrored), right: r(m!.mirrored), bottomY: base + (box.h - box.bottom) * s, topY: base + (box.h - box.top) * s };
  })() : null;

  // 登錄靜態立繪的可見框（DOM 包圍框扣除透明邊）；版面、換圖、載入完成後通知重算。
  React.useEffect(() => {
    if (!m || !place) return;
    const box = m.box, mirrored = m.mirrored;
    return registerVisibleBox(side, 'image', (): VisibleBox | null => {
      const img = wrap.current?.querySelector('img'); if (!img || opacity === 0) return null;
      const r = img.getBoundingClientRect(); if (!r.width || !r.height) return null;
      const sx = r.width / box.w, sy = r.height / box.h;
      const l = mirrored ? box.w - box.right : box.left, rr = mirrored ? box.w - box.left : box.right;
      return { left: r.left + l * sx, right: r.left + rr * sx, top: r.top + box.top * sy, bottom: r.top + box.bottom * sy };
    });
  }, [side, m, place?.width, place?.height, place?.offsetX, anchorX, stageW, stageH, opacity]);
  React.useEffect(() => { notifyVisibleBoxChanged(); }, [action, showActions, dead]);

  return (
    <div className="absolute bottom-0 pointer-events-none" style={{ left: displayAnchor, bottom:colossal?0:stageH*BATTLE_GROUND_LIFT, opacity, zIndex:fxActive||(showActions&&action!=='standby')?BATTLE_LAYERS.SPRITES:undefined, display: opacity === 0 ? "none" : undefined }} data-form-assets-ready={form.formsReady} data-sprite-side={side} data-sprite-ratio={baseRatio.toFixed(2)} data-native-scale={nativeScale!==1?nativeScale.toFixed(2):undefined} data-sprite-visible={visible.toFixed(1)} data-sprite-opaque={opaque ? `${opaque.left.toFixed(1)},${opaque.right.toFixed(1)},${opaque.bottomY.toFixed(1)},${opaque.topY.toFixed(1)}` : undefined} data-sprite-sink={sink.toFixed(1)}>
      <motion.div ref={wrap} animate={mode==='static'||showActions||concealed||m?.src.includes('/unknown_myth_ghost_')?{x:0,filter:'brightness(1)'}:anim} transition={{ duration: (animDuration ?? 0.35)/animationSpeed(settings.speed) }} style={{...style,visibility:showActions?'hidden':undefined}}
        className={`${dead ? "opacity-30 grayscale" : ""} will-change-transform`}>
        <ElfAvatar elf={elf} kind="body" battleSide={side} className="w-full h-full object-fill"
          fallbackClassName="w-full h-full rounded-full overflow-hidden ring-2 ring-white/15 flex items-center justify-center text-5xl font-black text-slate-200 bg-black/20" />
      </motion.div>
      {!dead&&opacity>0&&mode!=='static'&&settings.skill&&!useActions&&(concealed||m?.src.includes('/unknown_myth_ghost_'))&&<UnknownElfAction elf={elf} side={side} action={action as PetAction} actionToken={actionToken}/>}
      {useSpine&&spineAsset&&<React.Suspense fallback={null}><SpinePetSprite key={`${elf.battleId||elf.id}:${spineAsset}`} assetId={spineAsset} meta={SPINE_PET_ASSETS[spineAsset]} elf={elf} side={side} action={action as PetAction} actionToken={actionToken}
        width={stageW} height={Math.max(1,visible)} viewport={canvasW?{width:canvasW,height:stageH,anchorX:displayAnchor,targetX,targetBox}:undefined} sink={sink}
        onReady={setSpineReady} onLoadError={()=>setSpineReady(false)}/></React.Suspense>}
      {useActions&&<React.Suspense fallback={null}>{form.assets.map(asset=><PetActionSprite
        key={form.slotKey(asset)} assetId={asset} active={asset===form.active}
        enterTransform={asset===form.transition?.from} onTransitionEnd={asset===form.transition?.from?form.transition.finish:undefined}
        elf={elf} side={side} action={asset===form.active?routeFifth(action as PetAction,actionToken,asset):'standby'}
        actionToken={asset===form.active?actionToken:undefined}
        width={stageW*(colossal?3:1)} height={Math.max(1,visible)}
        viewport={canvasW?{width:canvasW,height:colossal?Math.max(layoutH,visible):stageH,anchorX:displayAnchor,targetX,targetBox}:undefined}
        onReady={ready=>form.report(asset,ready?'ready':undefined)}
        onLoadError={()=>form.report(asset,'failed')} sink={sink}/>)}</React.Suspense>}
      <div className="absolute left-1/2 -translate-x-1/2 w-40 h-4 rounded-[50%] bg-black/35 blur-md -z-10" style={{ bottom: -6 }} />
      {useActions&&!showActions&&<span role="status" className="absolute bottom-4 left-0 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-2 py-1 text-xs text-cyan-200">動作載入中，仍可選擇技能</span>}
      {useActions&&showActions&&form.preparing&&<span role="status" className="absolute bottom-10 left-0 -translate-x-1/2 whitespace-nowrap rounded bg-slate-950/80 px-2 py-1 text-xs text-cyan-200">型態素材準備中</span>}
      {overlay(visible)}
    </div>
  );
};
