// SB15: the home page's signed-in tiles.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { myHomeHtml, HOME_GAMES, MY_HOME_HREF } from '../site/home-assets/js/myhome.js';

test('My home goes to Spellbright and the three games are tiles', () => {
  const html = myHomeHtml();
  assert.equal(MY_HOME_HREF, 'spellbright/#/');
  assert.ok(html.includes('href="' + MY_HOME_HREF + '"'));
  assert.equal(HOME_GAMES.length, 3);
  for (const g of HOME_GAMES) assert.ok(html.includes(g.href), g.href);
});

test('no inline style attribute (strict CSP)', () => {
  assert.ok(!/style\s*=/.test(myHomeHtml()));
});
