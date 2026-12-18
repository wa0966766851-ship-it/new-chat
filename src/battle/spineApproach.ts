// 新時代 Spine 動作的出招位移（無其他依賴，供播放元件與測試共用；說明見 battle/spinePetAssets）。
/**
 * 出招位移（px，正值＝往對手方向）：讓官方佈局中 reach 處的落點對準對手中心。
 * progress 0→1：前 15% 走近、後 15% 退回；對手已在 reach 內則不動。
 */
export function spineApproachOffset(gapPx:number,reach:number,pxPerUnit:number,progress:number):number{
 const full=Math.max(0,gapPx-reach*pxPerUnit);
 if(!(full>0))return 0;
 const p=Math.max(0,Math.min(1,progress)),ease=(t:number)=>t*t*(3-2*t);
 const k=p<.15?ease(p/.15):p>.85?ease((1-p)/.15):1;
 return full*k;
}
