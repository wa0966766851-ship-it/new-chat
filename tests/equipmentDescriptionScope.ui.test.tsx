import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { TITLE_CATALOG } from '../src/data/titles';
import { SUIT_CATALOG } from '../src/data/suitsAndEyewears';
import { TITLE_PERKS, perkItems } from '../src/modes/interstellar/v2/suitPerks';
import SuitSelect from '../src/components/InterstellarExploration/eclipse/SuitSelect';

for (const item of [...Object.values(TITLE_CATALOG), ...Object.values(SUIT_CATALOG)]) {
  assert.ok(!item.description.includes('星蝕迴廊適應'), `${item.name} 共用說明不可混入回廊特權`);
}
const id = Object.keys(TITLE_PERKS).find(key => TITLE_CATALOG[key]);
assert.ok(id);
for (const perksOff of [false, true]) {
  const html = renderToStaticMarkup(<SuitSelect equipType="title" equipId={id} onChange={() => {}} perksOff={perksOff} />);
  assert.ok(html.includes('title-corridor-perks'));
  for (const perk of perkItems(TITLE_PERKS[id])) assert.ok(html.includes(perk.text));
  assert.equal(html.includes('特權已被 N 等級封印'), perksOff);
}
console.log('普通模式裝備描述隔離、回廊稱號詳情及 N12 封印展示通過');
