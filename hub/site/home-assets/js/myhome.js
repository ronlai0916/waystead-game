// The signed-in home page (SB15, D54): a big "My home" tile, three round game tiles and Change user beside the player chip and the look menu.
// Signed out, nothing here shows and the page is as it was. Change user is the account's own "Who is playing?" page, which comes back here.
import { WORDBRIGHT_LIVE } from './config.js';
import { switchUrl } from './account/config.js';

const svg = (inner) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + inner + '</svg>';
const ICO = {
  star: svg('<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>'),
  tiles: svg('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
  pencil: svg('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>'),
};
/** The three games, in the order of the home page's cards. A game that is not out yet is not a link. */
export const HOME_GAMES = [
  { id: 'spellbright', title: 'Spellbright', href: 'spellbright/', tone: 'spell', icon: 'star', live: true },
  { id: 'wordbright', title: 'Wordbright', href: 'wordbright/', tone: 'word', icon: 'tiles', live: WORDBRIGHT_LIVE },
  { id: 'composition', title: 'Composition', href: 'compose/', tone: 'comp', icon: 'pencil', live: true },
];
export const MY_HOME_HREF = 'spellbright/#/';

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** The section's markup for a signed-in player. */
export function myHomeHtml() {
  return '<a class="myhome__tile" href="' + MY_HOME_HREF + '" data-myhome-tile><span class="myhome__label">My home</span><span class="myhome__title">Your Spellbright home</span><span class="myhome__go" aria-hidden="true">Open</span></a>'
    + '<ul class="myhome__games" aria-label="Games">' + HOME_GAMES.map((g) => {
      const body = '<span class="myhome__ico">' + ICO[g.icon] + '</span><span class="myhome__name">' + esc(g.title) + '</span>';
      return '<li>' + (g.live ? '<a class="myhome__game myhome__game--' + g.tone + '" href="' + g.href + '" data-game="' + g.id + '">' + body + '</a>'
        : '<div class="myhome__game myhome__game--' + g.tone + ' is-soon" data-game="' + g.id + '">' + body + '<span class="myhome__soon">Coming soon</span></div>') + '</li>';
    }).join('') + '</ul>';
}

/** Show or hide the signed-in block and Change user for the session's player; again whenever the player or the address changes. */
export function mountMyHome({ session, origin, win = window }) {
  const box = document.getElementById('myhome');
  const sw = document.getElementById('hub-switch');
  const draw = () => {
    const on = !!session.player;
    if (box) { box.hidden = !on; if (on && !box.firstChild) box.innerHTML = myHomeHtml(); }
    if (sw) { sw.hidden = !on; if (on) sw.setAttribute('href', switchUrl(origin, win.location.href)); }
  };
  session.on(draw);
  win.addEventListener('hashchange', draw);
  draw();
  return { draw };
}
