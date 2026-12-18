/**
 * 逐字描述的呈現投影（2026-12-03，幻世·海瑟薇）。
 *
 * verbatim 技能要求「原文逐字保留」，所以不能像一般描述那樣重寫句子；
 * 但仍需要和其他技能一樣的呈現：層級（> 縮排）、角色標記（■固有／🎯附加／◇攜帶）、
 * 以及無條件先制補行（■ 先制+3）。
 *
 * 這裡只做「呈現」：每個節點的 text 就是原文切开後的子串，重組起來等於原文（換行由 White-space 保留），
 * 角色標記放在獨立的 marker 欄位，由 UI 決定是否顯示，不混進文字本身。
 */
import { descriptionStructure, type DescriptionNode } from './descriptionStructure';
import type { Skill } from '../types';

export type EffectRole = 'innate' | 'attached' | 'carried';
export const ROLE_MARKER: Record<EffectRole, string> = { innate: '■', attached: '🎯', carried: '◇' };
export const ROLE_LABEL: Record<EffectRole, string> = { innate: '固有', attached: '附加', carried: '攜帶' };

export interface VerbatimLine {
  id: string;
  text: string;
  role?: EffectRole;
  depth: number;
  kind: DescriptionNode['kind'];
}

/** 先制寫在欄位而描述沒寫時要補一行（只看無條件基礎先制）。 */
export function verbatimPriorityLine(skill: Pick<Skill, 'priority'>): string | null {
  const prio = Number(skill.priority) || 0;
  return prio === 0 ? null : `先制${prio > 0 ? '+' : ''}${prio}`;
}

/**
 * 角色判定（2026-12-04）：技能 verbatim 仍要標註角色（使用者要求「技能還是要標註」）。
 * - 明確 ■／◇／🎯 前綴 → 對應角色
 * - 「必中」整行 → 固有
 * - 其他 → 附加（技能效果）
 * 魂印不走 verbatim 角色標記（由 EffectDescription 依是否有 skill prop 決定），只呈現階層。
 */
function lineRole(text: string): EffectRole {
  const marker = text.match(/^\s*([■◇🎯])\s*/u);
  if (marker) return ({ '■': 'innate', '◇': 'carried', '🎯': 'attached' } as Record<string, EffectRole>)[marker[1]];
  if (/^(?:必中|先制\s*[:：]?\s*[+＋-]\s*\d+)\s*[；;。]?\s*$/.test(text.trim())) return 'innate';
  return 'attached';
}

/**
 * 把逐字描述轉成可渲染的行（含層級、角色、先制補行）。
 * 關鍵：每一行文字都直接取自原文 split('\n')（保留空行、全形空格等），
 * descriptionStructure 只拿來補 role／depth 等呈現欄位，不用它的清理後文字取代原文。
 */
export function verbatimDescriptionLines(raw: string, skill?: Pick<Skill, 'priority'|'descriptionRoleRanges'>): VerbatimLine[] {
  const source = String(raw || '').replace(/\r/g, '');
  const tree = descriptionStructure(source);
  const meta = new Map<number, { role?: EffectRole; depth: number; kind: DescriptionNode['kind'] }>();
  const walk = (node: DescriptionNode, depth: number) => {
    meta.set(node.sourceLine, { role: lineRole(node.raw ?? node.text), depth, kind: node.kind });
    node.children.forEach(child => walk(child, depth + 1));
  };
  tree.nodes.forEach(node => walk(node, 0));
  const lines: VerbatimLine[] = source.split('\n').map((text, i) => {
    const info = meta.get(i + 1);
    // descriptionRoleRanges 只覆蓋「原文明確帶角色符號或落在明確範圍」的行；
    // 無前綴的子階層行不推定角色，避免 figure2 的每行標記復發。
    const override=skill?.descriptionRoleRanges?.find(r=>i+1>=r.startLine&&i+1<=r.endLine&&lineRole(text));
    return { id: `line-${i + 1}`, text, role: override?.role ?? info?.role, depth: info?.depth ?? 0, kind: info?.kind ?? 'effect' };
  });
  const priority = skill ? verbatimPriorityLine(skill) : null;
  if (priority && !lines.some(l => /^\s*先制\s*[:：]?\s*[+＋-]\s*\d+\s*[；;。]?\s*$/.test(l.text))) {
    lines.unshift({ id: 'priority', text: priority, role: 'innate', depth: 0, kind: 'effect' });
  }
  return lines;
}

/**  verification 用：去掉補行與角色標記後，還原出逐字原文（空行由 render 保留）。 */
export function verbatimPlainText(lines: readonly VerbatimLine[]): string {
  return lines.filter(l => l.id !== 'priority').map(l => l.text).join('\n');
}
