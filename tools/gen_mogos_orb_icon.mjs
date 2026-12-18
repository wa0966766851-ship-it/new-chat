// 產生 5034 摩哥斯魂珠標記：128×128 透明底、深灰內圓、嫩綠→深翠綠粗圓框、中央四角星寶石切面。
// 結構參考 public/seer/signbuff/8.png（粗圓框＋深底＋四角星浮雕＋中心高光）。
// 以 3×3 超取樣算幾何覆蓋率，edge／切面線為乾淨銳利。
import { PNG } from 'pngjs';
import fs from 'node:fs';

const W = 128, H = 128, C = 64, SS = 3;
const OUTER = 59, RING_IN = 48, INNER = 47;
const png = new PNG({ width: W, height: H });
const data = png.data;
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
const lerp = (a, b, t) => a + (b - a) * t;
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const ringStops = [[0, hex('#a8f08a')], [0.35, hex('#54c96b')], [0.7, hex('#1f8f4a')], [1, hex('#0d5230')]];
const gemStops = [[0, hex('#e8ffd0')], [0.32, hex('#8be89a')], [0.62, hex('#2fae5c')], [1, hex('#0f6636')]];
const grad = (stops, t) => {
  t = Math.max(0, Math.min(1, t));
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) {
    const [p0, c0] = stops[i - 1], [p1, c1] = stops[i], k = (t - p0) / (p1 - p0);
    return [lerp(c0[0], c1[0], k), lerp(c0[1], c1[1], k), lerp(c0[2], c1[2], k)];
  }
  return stops[stops.length - 1][1];
};
const put = (x, y, rgb, a) => {
  const i = (y * W + x) * 4;
  data[i] = clamp(rgb[0]); data[i + 1] = clamp(rgb[1]); data[i + 2] = clamp(rgb[2]); data[i + 3] = clamp(a);
};
// 四角星：尖端 (±36,0)/(0,±36)、凹口 (±12,±12)；用射線與邊多邊形求交點半徑（精確尖角）。
const STAR_TIP = 34, STAR_NOTCH = 12;
const starR = (ang) => {
  // 以主軸為中心做 4 象限；相對於最靠近的 90° 主軸角度 θ∈[0,45°]。
  const base = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
  const t = Math.abs(ang - base);
  if (t > Math.PI / 4) return STAR_NOTCH / Math.cos(Math.PI / 2 - t);
  // 凹口(12,12)→尖端(34,0) 線段：r(θ) = 34 / (cosθ + (34/12-? )sinθ) 由端點求得。
  // 端點 A=(12,12) → r=12√2, θ=45°；B=(34,0) → r=34, θ=0。
  // 直角座標直線 x + ky = 34，k=(34-12)/12=22/12；r(θ)=34/(cosθ + k sinθ)。
  const k = (STAR_TIP - STAR_NOTCH) / STAR_NOTCH;
  return STAR_TIP / (Math.cos(t) + k * Math.sin(t));
};
const inStar = (dx, dy) => {
  const r = Math.hypot(dx, dy);
  if (r < 0.001) return true;
  return r <= starR(Math.atan2(dy, dx));
};

for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  // 超取樣覆蓋率。
  let covOuter = 0, covInner = 0, covStar = 0, covCore = 0, covCoreEdge = 0, covRingEdge = 0, covCut = 0;
  for (let sy = 0; sy < SS; sy++) for (let sx = 0; sx < SS; sx++) {
    const px = x + (sx + 0.5) / SS - C, py = y + (sy + 0.5) / SS - C;
    const r = Math.hypot(px, py);
    if (r <= OUTER) covOuter++;
    if (r <= INNER) covInner++;
    if (r >= RING_IN && r <= RING_IN + 1.3) covRingEdge++;
    if (inStar(px, py)) covStar++;
    // 切面分割線：主對角線（星面 8 塊）。
    if (Math.abs(px) < 0.45 || Math.abs(py) < 0.45 || Math.abs(Math.abs(px) - Math.abs(py)) < 0.45) covCut++;
    if (r <= 9) covCore++;
    if (r >= 8.2 && r <= 9) covCoreEdge++;
  }
  const n = SS * SS;
  const aOuter = covOuter / n, aInner = covInner / n, aStar = covStar / n, aCore = covCore / n;
  if (aOuter <= 0) continue;

  const dx = x - C + 0.5, dy = y - C + 0.5;
  const r = Math.hypot(dx, dy);

  // 1) 外框（嫩綠→深翠綠），保留 4px 透明邊距。
  if (aOuter > 0) put(x, y, grad(ringStops, (dx + dy + 2 * OUTER) / (4 * OUTER)), 255 * aOuter);

  // 2) 深灰內圓（中性深灰，微暗角）。
  if (aInner > 0) {
    const t = r / INNER;
    put(x, y, [lerp(54, 28, t), lerp(57, 31, t), lerp(56, 30, t)], 255 * aInner);
    if (covRingEdge > 0) put(x, y, hex('#0a2b1c'), 255 * (covRingEdge / n));
  }

  // 3) 四角星寶石：8 切面（以主對角線分光暗）。
  if (aStar > 0) {
    const t = (dx + dy + 2 * STAR_TIP) / (4 * STAR_TIP);
    let rgb = grad(gemStops, t);
    const adj = dx * dy > 0 ? -0.09 : 0.11;
    rgb = [rgb[0] * (1 + adj), rgb[1] * (1 + adj), rgb[2] * (1 + adj)];
    put(x, y, rgb, 255 * aStar);
    // 切面銳利稜線（僅在星內部）。
    if (covCut > 0 && aStar > 0.5) put(x, y, hex('#0e5a33'), 180 * (covCut / n));
  }

  // 4) 中心圓形寶石高光＋深綠描邊。
  if (aCore > 0) {
    const t = Math.hypot(dx, dy) / 9;
    put(x, y, [lerp(255, 111, t), lerp(255, 220, t), lerp(255, 124, t)], 255 * aCore);
    if (covCoreEdge > 0) put(x, y, hex('#0c4a2a'), 255 * (covCoreEdge / n));
  }
}
fs.writeFileSync('public/seer/signbuff/custom/印記_魂珠.png', PNG.sync.write(png));
console.log('已產生 public/seer/signbuff/custom/印記_魂珠.png (128×128)');
