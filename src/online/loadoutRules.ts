/**
 * 連線對戰的隊伍資料整理（2026-11-28）。
 *
 * 目的是「對手送來的資料不能變成本機的程式或外部連線」，不是限制培養強度（測試用的極端數值照樣可以帶）：
 * - 只保留培養欄位；種族值、魂印、特性、積木、圖片網址等一律以本機內建資料為準
 *   （對手無法塞入自訂積木，也無法讓本機去載入外部網址）。
 * - 技能只交換「名稱與順序」，定義（威力、效果、PP）一律取本機技能資料；名稱必須是本機有的技能。
 * - 數值只檢查型別：必須是有限數字、在溢位保護範圍內；字串限制長度且不含控制字元。
 * 雙方用同一套規則整理自己的隊伍，摘要仍然一致。
 */
import type { Elf, Skill } from '../types';
import { GEM_BY_ID } from '../training/gems';

const STATS = ['hp', 'atk', 'def', 'spatk', 'spdef', 'speed'] as const;
/** 溢位保護（不是培養上限）：避免極大值在傷害公式裡變成 Infinity／NaN。 */
export const NUMBER_GUARD = 1e9;
const MAX_SKILLS = 16, MAX_INSCRIPTIONS = 16, MAX_STATUS_SLOTS = 16;

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === 'object' && !Array.isArray(v);
const num = (v: unknown, min = 0) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= NUMBER_GUARD;
const str = (v: unknown, max: number) => typeof v === 'string' && v.length <= max && !/[\p{C}]/u.test(v);

/** 本機所有內建精靈的技能（目前技能＋技能庫，同名取第一個定義）。 */
const books = new WeakMap<Elf[], Map<string, Skill>>();
export function catalogSkills(catalog: Elf[]): Map<string, Skill> {
  let book = books.get(catalog);
  if (!book) {
    book = new Map();
    for (const e of catalog) for (const s of [...(e.skills || []), ...(e.skillPool || [])]) if (s?.name && !book.has(s.name)) book.set(s.name, s);
    books.set(catalog, book);
  }
  return book;
}
const ownBook = (base: Elf) => new Map([...(base.skills || []), ...(base.skillPool || [])].filter(s => s?.name).reverse().map(s => [s.name, s] as const));

/** 整理一隻精靈的差異資料；格式不符時回傳錯誤訊息（不默默修改，以免自己看到的與實際開戰的不同）。 */
export function sanitizeOnlinePatch(patch: Partial<Elf>, base: Elf, skills: Map<string, Skill>): { patch: Partial<Elf>; errors: string[] } {
  const errors: string[] = [];
  const bad = (what: string) => errors.push(`【${base.name}】${what}`);
  const p = patch as Record<string, any>;
  const out: Record<string, any> = { id: base.id, name: base.name };
  const statBlock = (key: string, label: string, min = 0) => {
    const v = p[key];
    if (v === undefined) return;
    if (!isObj(v) || !STATS.every(k => v[k] === undefined || num(v[k], min))) { bad(`${label}格式不符`); return; }
    out[key] = Object.fromEntries(STATS.filter(k => v[k] !== undefined).map(k => [k, v[k]]));
  };
  const flag = (key: string, label: string) => { if (p[key] !== undefined) { if (typeof p[key] === 'boolean') out[key] = p[key]; else bad(`${label}格式不符`); } };

  if (p.level !== undefined) { if (num(p.level, 1)) out.level = p.level; else bad('等級格式不符'); }
  statBlock('evs', '學習力'); statBlock('ivs', '個體值'); statBlock('guildBonuses', '戰隊加成'); statBlock('natureModifiers', '性格修正');
  if (p.critValue !== undefined) { if (num(p.critValue)) out.critValue = p.critValue; else bad('致命值格式不符'); }
  flag('hasAnnualBonus', '年費加成'); flag('resistanceHighestOnly', '抗性規則');
  if (p.startingHp !== undefined) {
    const v = p.startingHp;
    if (isObj(v) && (v.mode === 'percent' || v.mode === 'absolute') && num(v.value)) out.startingHp = { mode: v.mode, value: v.value };
    else bad('開場體力格式不符');
  }
  if (p.resistances !== undefined) {
    const v = p.resistances, d = v?.damageResist, s = v?.statusResist;
    const slots = s?.slots === undefined ? [] : s.slots;
    const ok = isObj(d) && ['crit', 'fixed', 'percent'].every(k => num(d[k]))
      && isObj(s) && typeof s.allImmune === 'boolean' && Array.isArray(s.selectedStatuses) && s.selectedStatuses.length <= MAX_STATUS_SLOTS && s.selectedStatuses.every((x: unknown) => str(x, 24))
      && Array.isArray(slots) && slots.length <= MAX_STATUS_SLOTS && slots.every((x: any) => isObj(x) && str(x.id, 32) && (x.category === 'control' || x.category === 'weakening') && (x.status === undefined || str(x.status, 24)) && num(x.rate));
    if (ok) out.resistances = {
      damageResist: { crit: d.crit, fixed: d.fixed, percent: d.percent },
      statusResist: { allImmune: s.allImmune, selectedStatuses: [...s.selectedStatuses], ...(s.slots === undefined ? {} : { slots: slots.map((x: any) => ({ id: x.id, category: x.category, status: x.status, rate: x.rate })) }) },
    };
    else bad('抗性格式不符');
  }
  if (p.inscriptions !== undefined) {
    const v = p.inscriptions;
    // 寶石必須是本機有的寶石（不存在的編號在戰鬥中查不到定義）。
    const ok = Array.isArray(v) && v.length <= MAX_INSCRIPTIONS && v.every((i: any) => isObj(i) && (i.id === undefined || str(i.id, 64)) && str(i.name ?? '', 40)
      && isObj(i.stats) && STATS.every(k => i.stats[k] === undefined || num(i.stats[k]))
      && (i.gem === undefined || (isObj(i.gem) && typeof i.gem.id === 'string' && GEM_BY_ID[i.gem.id] && str(i.gem.skillName, 40)))
      && (i.skinId === undefined || (typeof i.skinId === 'string' && /^\d{1,9}$/.test(i.skinId))));
    if (ok) out.inscriptions = v.map((i: any) => ({ ...(i.id === undefined ? {} : { id: i.id }), name: i.name ?? '', stats: Object.fromEntries(STATS.map(k => [k, i.stats[k] ?? 0])),
      ...(i.gem ? { gem: { id: i.gem.id, skillName: i.gem.skillName } } : {}),
      // 刻印外觀：只交換編號，圖片路徑由本機依編號產生（與存檔載入規則相同），不接受對手給的網址。
      ...(i.skinId === undefined ? {} : { skinId: i.skinId, skinIcon: `/seer/countermark/${i.skinId}.png` }) }));
    else bad('刻印格式不符');
  }
  if (p.skills !== undefined) {
    const v = p.skills, names = Array.isArray(v) ? v.map((s: any) => s?.name) : [], own = ownBook(base);
    if (!Array.isArray(v) || v.length < 1 || v.length > MAX_SKILLS || names.some((n: unknown) => typeof n !== 'string' || !(own.has(n as string) || skills.has(n as string))))
      bad('技能不是本機有的技能');
    // 只交換名稱與順序；定義優先取這隻精靈自己的，其次取本機其他精靈的同名技能。
    else out.skills = names.map((n: string) => structuredClone(own.get(n) ?? skills.get(n)!));
  }
  if (p.skinId !== undefined) { if (str(p.skinId, 64)) out.skinId = p.skinId; else bad('皮膚編號格式不符'); }
  return { patch: out as Partial<Elf>, errors };
}
