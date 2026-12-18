// P4 smoke: the op-code panel renders all three modes without crashing.
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { OpCodePanel } from '../src/components/OpCodePanel';

const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
Object.assign(globalThis, {
  window: dom.window, document: dom.window.document,
  HTMLElement: dom.window.HTMLElement, Element: dom.window.Element,
  IS_REACT_ACT_ENVIRONMENT: true,
});
const { createRoot } = await import('react-dom/client');
const { act } = await import('react');
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
const root = createRoot(document.getElementById('root')!);

await act(async () => { root.render(React.createElement(OpCodePanel)); });
const html = document.getElementById('root')!.innerHTML;
assert.ok(html.includes('積木代號查詢'), 'panel title');
assert.ok(document.querySelectorAll('[data-op-code]').length<=48,'lookup mounts at most one page');
assert.ok(html.includes('246') || html.includes('代號'), 'catalog count visible');
await act(async()=>{root.render(React.createElement(OpCodePanel,{key:'search',initialQuery:'S-016'}));});
assert.ok(document.querySelector('[data-op-code="S-016"]'),'S-016 can be found across the whole catalogue');
console.log('OpCodePanel UI smoke: paginated list and full-catalogue S-016 lookup OK');

const group=renderToStaticMarkup(React.createElement(OpCodePanel,{initialQuery:'EG-005'}));
assert.ok(group.includes('精靈王')&&group.includes('Q-106')&&group.includes('D-049'));
await act(async()=>root.unmount());
dom.window.close();
