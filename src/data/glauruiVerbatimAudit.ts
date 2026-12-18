/**
 * 3994 暴亂·格勞瑞：Kit 詞條與 177 行原文的逐字對照（純函式，供 CLI 與測試共用）。
 *
 * 背景（2026-12-11 使用者要求）：多次移交時「翻譯式改寫」會讓詞條意思漂移甚至整句消失，
 * 對本專案（機制必須嚴格對齊原文）是致命問題。因此每一條 Kit 的 raw／customText 必須是原文
 * 的直接引用，不得自行濃縮、換詞或補主語；真的必須改寫的（例如實作旗標、把一句拆成兩條）
 * 要列進 docs/sources/3994-verbatim-paraphrase.json 並寫明理由與依據行。
 *
 * 「逐字」的判定方式（刻意寬鬆到只放行格式差異、嚴格到抓得到換詞）：
 * - 兩側都去掉原文階層記號（行首 `>`）、所有空白，以及 ，。；、： 這類斷句標點；
 *   括號與括號內容保留（「（結算倍率n=m!，m=當前層數）」漏掉就會被抓到）。
 * - 詞條以 ，。；、 切成短句，每個短句都必須在正規化後的原文裡連續出現。
 *   這樣「一句拆成兩條」「兩句併成一條」都算通過，但任何換詞／漏字都會失敗。
 */
export interface VerbatimEntry {
  /** 來源標籤，例如「魂印｜self_attack」或「技能｜斥空奔雷｜after_hit」。 */
  label: string;
  /** 要檢查的文字（clause.raw 或 skill_property 的 customText）。 */
  text: string;
}

export interface VerbatimWhitelistItem {
  /** 未逐字的詞條全文（正規化前，便於搜尋）。 */
  text: string;
  /** 為什麼不能逐字（必填，不接受空字串）。 */
  reason: string;
  /** 對應的原文行號（可空：例如純實作旗標沒有原文）。 */
  sourceLines?: number[];
}

export interface VerbatimReport {
  checked: number;
  verbatim: number;
  whitelisted: number;
  /** 未逐字且未列白：必須修正。 */
  issues: { label: string; text: string }[];
  /** 白名單有、但現在已經逐字或已不存在：需清理，避免白名單變成永久豁免。 */
  stale: { text: string; why: string }[];
}

const MARKERS = /^[ \t]*>+[ \t]*/gm;
const DROP = /[\s，。；、：]/g;

/** 只去掉階層記號、空白與斷句標點；括號與文字內容原樣保留。 */
export function normalizeVerbatim(text: string): string {
  return String(text ?? '').replace(MARKERS, '').replace(DROP, '');
}

/** 以斷句標點切出短句（保留括號內容），用來逐句比對。 */
export function verbatimSegments(raw: string): string[] {
  return String(raw ?? '')
    .replace(MARKERS, '')
    .split(/[，。；、]/)
    .map((s) => normalizeVerbatim(s))
    .filter((s) => s.length >= 2);
}

function isVerbatim(sourceNormalized: string, raw: string): boolean {
  const whole = normalizeVerbatim(raw);
  if (whole && sourceNormalized.includes(whole)) return true;
  const segments = verbatimSegments(raw);
  return segments.length > 0 && segments.every((s) => sourceNormalized.includes(s));
}

export function auditGlauruiVerbatim(source: string, entries: VerbatimEntry[], whitelist: VerbatimWhitelistItem[]): VerbatimReport {
  const sourceNormalized = normalizeVerbatim(source);
  const whitelistByText = new Map(whitelist.map((w) => [normalizeVerbatim(w.text), w]));
  const issues: { label: string; text: string }[] = [];
  let verbatim = 0;
  let whitelisted = 0;
  const usedWhitelist = new Set<string>();
  for (const entry of entries) {
    const text = String(entry.text ?? '');
    if (!normalizeVerbatim(text)) continue;
    if (isVerbatim(sourceNormalized, text)) {
      verbatim++;
      continue;
    }
    const key = normalizeVerbatim(text);
    const white = whitelistByText.get(key);
    if (white) {
      usedWhitelist.add(key);
      whitelisted++;
      continue;
    }
    issues.push({ label: entry.label, text });
  }
  const stale: { text: string; why: string }[] = [];
  for (const [key, item] of whitelistByText) {
    if (usedWhitelist.has(key)) continue;
    const stillPresent = entries.some((e) => normalizeVerbatim(e.text) === key);
    stale.push({ text: item.text, why: stillPresent ? '現在已逐字，應從白名單移除' : '詞條已不存在，應從白名單移除' });
  }
  return { checked: entries.length, verbatim, whitelisted, issues, stale };
}

/** 白名單每一筆都必須寫理由；空理由等於無限豁免。 */
export function whitelistIssue(whitelist: VerbatimWhitelistItem[]): string | null {
  for (const [i, item] of whitelist.entries()) {
    if (typeof item.text !== 'string' || !item.text.trim()) return `白名單第 ${i + 1} 筆缺少 text`;
    if (typeof item.reason !== 'string' || item.reason.trim().length < 8) return `白名單「${item.text.slice(0, 24)}」的理由太短，需寫明依據`;
    if (item.sourceLines !== undefined && (!Array.isArray(item.sourceLines) || item.sourceLines.some((n) => !Number.isInteger(n) || n < 1))) return `白名單「${item.text.slice(0, 24)}」的 sourceLines 需為正整數行號`;
  }
  return null;
}
