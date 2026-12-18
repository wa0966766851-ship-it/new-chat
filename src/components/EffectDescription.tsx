import { Fragment, useMemo, type ReactNode } from 'react';
import { descriptionStructure, type DescriptionNode } from '../utils/descriptionStructure';
import { RichInline } from './RichDescription';
import type {Skill} from '../types';
import {skillDescriptionText} from '../utils/skillDescription';
import {verbatimDescriptionLines,ROLE_MARKER,ROLE_LABEL} from '../utils/verbatimDescription';

/** 各詳情共用的純呈現元件；不載入戰鬥登記表、不修改描述或執行模式。 */
export function EffectDescription({ description, skill, definition, className = '', renderText }: {
  description?: string; skill?:Skill; definition?:{descriptionPolicy?:'verbatim';displayHints?:string[]}; className?: string; renderText?: (text: string) => ReactNode;
}) {
  const tree = useMemo(() => descriptionStructure(skill?skillDescriptionText({...skill,description:description??skill.description}):description), [description,skill]);
  const policy=skill||definition,hints=policy?.displayHints;
  if(policy?.descriptionPolicy==='verbatim'){
    // 2026-12-04：verbatim 的呈現分兩類（使用者確認）：
    //  - 技能（有 skill prop）：保留角色標記（■固有／🎯附加／◇攜帶），用 CSS ::before 顯示，不進 textContent。
    //    原文明確寫了 ■/◇/🎯 的行不重複加標記；其餘行才按 role 推定加標記。
    //  - 魂印（只有 definition）：只用 > 階層豎線，不顯示角色標記（對齊圖1「山」）。
    // 兩者文字都逐字取自原文，容器 textContent 等於原始描述；階層靠 depth 做 border-l + 縮排。
    const raw=String(description??skill?.description??'');
    const lines=verbatimDescriptionLines(raw,skill);
    const priorityLine=lines.find(l=>l.id==='priority');
    const bodyLines=lines.filter(l=>l.id!=='priority');
    const showRoles=!!skill; // 技能才標角色；魂印不標。
    const hasExplicit=(text:string)=>/^\s*[■◇🎯]/u.test(text);
    return <div data-testid="effect-description" className={`min-w-0 break-words text-sm leading-7 ${className}`}>
      {priorityLine&&<div data-effect-role={ROLE_LABEL[priorityLine.role]} data-verbatim-priority
        className="mb-1 inline-flex items-center gap-1.5 rounded border border-sky-400/25 bg-sky-400/5 px-1.5 text-sky-200">
        <span aria-hidden="true">{ROLE_MARKER[priorityLine.role]}</span>{priorityLine.text}
      </div>}
      <div data-description-policy="verbatim" className="whitespace-pre-wrap">
        {bodyLines.map((line,i)=>{
          const marker=showRoles&&line.text.trim()&&!hasExplicit(line.text)?ROLE_MARKER[line.role]:undefined;
          const body=<Fragment key={line.id}>
            {i>0&&'\n'}
            {line.depth>0
              ? <span data-verbatim-line={line.id} data-description-depth={line.depth}
                  {...(marker?{'data-marker':marker,'data-effect-role':ROLE_LABEL[line.role]}:{})}
                  className="inline-block border-l-2 border-white/20 pl-3" style={{ marginLeft: `${(line.depth-1)*0.75}rem` }}>{line.text}</span>
              : (marker
                ? <span data-verbatim-line={line.id} data-marker={marker} data-effect-role={ROLE_LABEL[line.role]}>{line.text}</span>
                : line.text)}
          </Fragment>;
          return body;
        })}
      </div>
      {hints?.map(hint=><aside key={hint} className="mt-3 rounded-lg border border-sky-400/20 bg-sky-400/5 p-2 text-xs text-sky-200">{hint}</aside>)}
    </div>;
  }
  // 標題與正文都走同一套行內解析：`**粗體**` 真的加粗、殘留符號不外露。
  const inline = (node: DescriptionNode) => {
    const marker=skill&&(node.raw??node.text).match(/^([■◇🎯])\s*/u);
    const text=marker?(node.raw??node.text).slice(marker[0].length):(node.raw??node.text);
    const role=marker&&({'■':'固有','◇':'攜帶','🎯':'附加'} as Record<string,string>)[marker[1]];
    return <>{role&&<span data-effect-role={role} title={`${role}效果`} aria-label={`${role}效果`} className="mr-2 rounded border border-white/15 bg-white/5 px-1.5 py-0.5 text-[0.85em] text-slate-300">{marker![1]}</span>}{renderText?renderText(marker?node.text.slice(marker[0].length):node.text):<RichInline text={text}/>}</>;
  };
  const render = (node: DescriptionNode): ReactNode => <div key={node.id} data-description-kind={node.kind}
    data-source-line={node.sourceLine} data-parent-id={node.parentId}>
    {node.kind === 'section' ? <section className="rounded-xl border border-white/10 bg-white/[0.025] p-3 space-y-2" aria-label={node.text}>
      <h5 className="font-semibold text-[1em] text-slate-100 leading-normal">{inline(node)}</h5>
      <div className="space-y-2">{node.children.map(render)}</div>
    </section> : <>
      <div className={node.kind === 'note' ? 'text-slate-400 text-[0.95em] leading-relaxed' : 'whitespace-pre-wrap'}>
        {node.kind === 'note' && <span className="mr-2 rounded bg-white/5 px-1.5 py-0.5 text-[0.85em]">說明</span>}
        {inline(node)}
      </div>
      {node.children.length > 0 && <div className="ml-2 mt-2 border-l-2 border-white/15 pl-3 space-y-2">{node.children.map(render)}</div>}
    </>}
  </div>;
  return <div data-testid="effect-description" className={`min-w-0 space-y-2 break-words text-sm leading-7 ${className}`}>
    {tree.nodes.length ? tree.nodes.map(render) : <span className="text-slate-500">尚無描述</span>}
  </div>;
}
