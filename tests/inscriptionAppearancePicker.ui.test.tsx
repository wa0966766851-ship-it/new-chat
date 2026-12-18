import assert from 'node:assert/strict';
import React, { act } from 'react';
import { JSDOM } from 'jsdom';
import {inscriptionChoiceSelector} from './helpers/trainingSelectors.mjs';
const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/' });
Object.assign(globalThis, { window: dom.window, document: dom.window.document, HTMLElement: dom.window.HTMLElement,
  IS_REACT_ACT_ENVIRONMENT: true });
const { createRoot } = await import('react-dom/client');
const { InscriptionAppearancePicker } = await import('../src/training/InscriptionAppearancePicker');
const rows = (await import('../src/training/inscriptionSkins.json')).default;
const missing = new Set((await import('../src/training/inscriptionSkinsNoIcon.json')).default.ids);
const root = createRoot(document.getElementById('root')!);
let selected: string | undefined;
const render = (expanded: boolean) => act(async () => root.render(<InscriptionAppearancePicker expanded={expanded} onChange={id => { selected = id; }} />));
const click = (el: Element) => act(async () => el.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true })));
const choices = () => [...document.querySelectorAll<HTMLButtonElement>('[data-inscription-id]')];
const button = (text: string) => [...document.querySelectorAll('button')].find(b => b.textContent === text)!;
try {
  await render(false);
  assert.equal(choices().length, 0, '收合不建立選項列表');
  await render(true);
  assert.equal(choices().length, 36);
  assert.equal(document.querySelectorAll('img').length, 0, '未選外觀不發送圖片請求');
  assert.equal(document.querySelector('[aria-label="刻印皮膚"] button[aria-pressed]')?.textContent,'全部','分類也有aria-pressed，舊更新器會誤點這裡');
  const exact=document.querySelector(inscriptionChoiceSelector('40001'))!;assert.ok(exact,'更新器能精確找到40001外觀');await click(exact);assert.equal(selected,'40001','使用更新器同一選取規則，不能把分類當外觀');
  const first = choices()[0].dataset.inscriptionId;
  await click(button('下一頁'));
  assert.notEqual(choices()[0].dataset.inscriptionId, first, '可瀏覽原本被前60筆截斷的列表');
  await click(choices()[0]);
  assert.equal(selected, choices()[0].dataset.inscriptionId);
  await click(button('精靈專屬'));
  assert.ok(choices().every(b => b.textContent?.includes('專屬')));
  await click(button('全部'));
  const target = rows.filter(s => !missing.has(s.id)).at(-1)!;
  const input = document.querySelector('input')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(dom.window.HTMLInputElement.prototype, 'value')!.set!.call(input, `  ${target.id}  `);
    input.dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  });
  assert.deepEqual(choices().map(b => b.dataset.inscriptionId), [target.id], '完整列表可按編號搜尋，忽略頭尾空格');
  await click(choices()[0]);
  assert.equal(selected, target.id);
  await click(button('恢復預設圖樣'));
  assert.equal(selected, undefined);
  await render(false);
  assert.equal(choices().length, 0);
  console.log('刻印外觀：延後掛載、分頁、完整搜尋、分類、選取及恢復預設通過');
} finally { await act(async () => root.unmount()); dom.window.close(); }
