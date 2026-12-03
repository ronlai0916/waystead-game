// The tile homes' markup (SB15A, D54): the round tiles, the picture, the Menu panel's head and four small tiles, the grown-up's "This week" card
// and the three welcome steps. Strings only (no inline style: classes and the stylesheet css/home.css do the sizing), so the child's
// home (child-views.js), the grown-up's home (grownups-views.js) and the adult Menu (adult-chrome.js) share one look.
import { esc } from './ui.js';
import * as H from './home-doc.js';

const svg = (inner, cls = '') => '<svg viewBox="0 0 24 24" aria-hidden="true"' + (cls ? ' class="' + cls + '"' : '') + '>' + inner + '</svg>';
/** The stroke icons of the design boards (24 x 24). Colour and weight come from css/home.css. */
export const ICO = {
  star: svg('<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>'),
  starfill: svg('<path d="M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5z"/>', 'hm-fill'),
  tiles: svg('<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>'),
  pencil: svg('<path d="M4 20l4-1 11-11-3-3L5 16z"/><path d="M14 7l3 3"/>'),
  bulb: svg('<path d="M9 18h6"/><path d="M10 21h4"/><path d="M12 3a6 6 0 0 0-4 10.5V16h8v-2.5A6 6 0 0 0 12 3z"/>'),
  list: svg('<path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="M4 6h.01"/><path d="M4 12h.01"/><path d="M4 18h.01"/>'),
  bars: svg('<path d="M5 20V11"/><path d="M12 20V5"/><path d="M19 20v-6"/>'),
  cal: svg('<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16"/><path d="M9 3v4"/><path d="M15 3v4"/>'),
  play: svg('<path d="M8 5l11 7-11 7z"/>', 'hm-fill'),
  kids: svg('<circle cx="9" cy="8" r="3"/><path d="M3 20v-1a6 6 0 0 1 12 0v1"/><path d="M17 8v6"/><path d="M14 11h6"/>'),
  help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14"/><path d="M12 17.5h.01"/>'),
  swap: svg('<path d="M7 7h12l-3-3"/><path d="M17 17H5l3 3"/>'),
  menu: svg('<path d="M4 7h16"/><path d="M4 12h16"/><path d="M4 17h16"/>'),
  sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="M4.9 4.9l1.4 1.4"/><path d="M17.7 17.7l1.4 1.4"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="M4.9 19.1l1.4-1.4"/><path d="M17.7 6.3l1.4-1.4"/>'),
  moon: svg('<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>'),
  voice: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9a4 4 0 0 1 0 6"/>'),
  home: svg('<path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/>'),
  chev: svg('<path d="M9 5l7 7-7 7"/>'),
  close: svg('<path d="M6 6l12 12"/><path d="M18 6L6 18"/>'),
  out: svg('<path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3"/><path d="M10 17l5-5-5-5"/><path d="M15 12H4"/>'),
  plus: svg('<path d="M12 5v14"/><path d="M5 12h14"/>'),
  person: svg('<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7"/>'),
  settings: svg('<circle cx="12" cy="12" r="3"/><path d="M12 2v3"/><path d="M12 19v3"/><path d="M2 12h3"/><path d="M19 12h3"/><path d="M4.9 4.9l2.1 2.1"/><path d="M17 17l2.1 2.1"/><path d="M4.9 19.1L7 17"/><path d="M17 7l2.1-2.1"/>'),
  lock: svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  back: svg('<path d="M15 18l-6-6 6-6"/>'),
};

/** A round picture: the account's drawn character, or a neutral circle with the first letter (a person when there is no name). Alt is "" (the name is beside it). */
export function faceHtml({ avatar = '', name = '', size = 'md' } = {}) {
  const cls = 'hm-face hm-face--' + size;
  if (avatar) return '<img class="' + cls + '" src="' + esc(avatar) + '" alt="" width="40" height="40" referrerpolicy="no-referrer">';
  const letter = H.initialOf(name);
  return '<span class="' + cls + ' hm-face--plain" aria-hidden="true">' + (letter ? esc(letter) : ICO.person) + '</span>';
}

/** The "Change user" link: the account's Who is playing? page, which brings the person back here. */
export const changeUserLink = (href, cls, id = '') => '<a class="' + cls + '"' + (id ? ' id="' + id + '"' : '') + ' href="' + esc(href) + '" data-changeuser>' + ICO.swap + '<span>' + H.CHANGE_USER + '</span></a>';

/* -------------------------------------------------------------- the tiles --- */
/** The round tiles (a child's six, a grown-up's six): an icon in a rounded square, the name under it. A shut tile is not a link and says why. */
export function homeTilesHtml(tiles, label) {
  return '<ul class="hm-tiles" aria-label="' + esc(label) + '">' + tiles.map((t) => {
    const body = '<span class="hm-tile__ico">' + (ICO[t.icon] || '') + '</span><span class="hm-tile__name">' + esc(t.title) + '</span>';
    if (t.lock) return '<li><div class="hm-tile hm-tile--lock hm-tile--' + t.tone + '" aria-disabled="true" data-tile="' + esc(t.id) + '"' + (t.tour ? ' data-tour="' + t.tour + '"' : '') + '>' + body + '<span class="hm-tile__why">' + esc(t.why) + '</span></div></li>';
    return '<li><a class="hm-tile hm-tile--' + t.tone + '" href="' + esc(t.href) + '" data-tile="' + esc(t.id) + '"' + (t.tour ? ' data-tour="' + t.tour + '"' : '') + '>' + body + '</a></li>';
  }).join('') + '</ul>';
}

/** The streak card at the foot of a child's home, or '' (0 or 1 day). `testLine` is "Test day is Friday." or ''. */
export const streakHtml = (n, testLine = '') => (n >= 2
  ? '<div class="hm-streak" data-streak>' + ICO.starfill + '<p><b>' + esc(H.streakLine(n)) + '</b>' + (testLine ? ' ' + esc(testLine) : '') + '</p></div>' : '');

/** The progress bar in the Today tile: a link to My week. The fill is a whole number of tenths (a class, never a style). */
export function progressHtml(p, href) {
  const text = H.progressText(p);
  return '<a class="hm-prog" href="' + esc(href) + '" data-pathcard aria-label="See my week: ' + esc(text) + '">'
    + '<span class="hm-prog__bar" aria-hidden="true"><span class="hm-prog__fill hm-prog__fill--' + H.progressTenths(p) + '"></span></span><span class="hm-prog__text">' + esc(text) + '</span></a>';
}

/* ------------------------------------------------------------------ the Menu --- */
/** The head of the Menu: the picture, the name, a line under it (or none) and Close. */
export function menuHeadHtml({ name, avatar = '', sub = '', titleId = 'sheet-title', closeAttr = 'data-close' }) {
  return '<div class="hm-mhead">' + faceHtml({ avatar, name, size: 'lg' }) + '<div class="hm-mhead__who"><h2 id="' + esc(titleId) + '">' + esc(name || 'Menu') + '</h2>' + (sub ? '<p>' + esc(sub) + '</p>' : '') + '</div>'
    + '<button type="button" class="hm-mclose" ' + closeAttr + ' aria-label="Close menu">' + ICO.close + '</button></div>';
}
/**
 * Day, Night, Voice and Help, four small tiles. Day and Night set the look (pressed shows the one in use; Day is the saved day style);
 * Voice and Help are links (or `voice.button`: a button that opens the account panel). `day` is 'day' | 'night' | '' (Match device: neither pressed).
 */
export function menuTilesHtml({ day = '', voiceHref = '', voiceButton = false, helpHref = '#/about' } = {}) {
  const tile = (attr, ico, text, pressed) => '<button type="button" class="hm-mtile" ' + attr + ' aria-pressed="' + pressed + '">' + ico + '<span>' + text + '</span></button>';
  return '<div class="hm-mtiles" role="group" aria-label="Look, voice and help">'
    + tile('data-look="day"', ICO.sun, 'Day', day === 'day') + tile('data-look="night"', ICO.moon, 'Night', day === 'night')
    + (voiceButton ? '<button type="button" class="hm-mtile" data-voice-tile data-open-account>' + ICO.voice + '<span>Voice</span></button>'
      : '<a class="hm-mtile" href="' + esc(voiceHref) + '" data-voice-tile>' + ICO.voice + '<span>Voice</span></a>')
    + '<a class="hm-mtile" href="' + esc(helpHref) + '" data-help-tile>' + ICO.help + '<span>Help</span></a></div>';
}
/** One row of the Menu list: an icon, a name, a chevron. */
export const menuRowHtml = ({ href, title, ico, attr = '', sub = '', closed = false }) => (closed
  ? '<div class="hm-mrow hm-mrow--shut" aria-disabled="true"' + attr + '>'
  : '<a class="hm-mrow" href="' + esc(href) + '"' + attr + '>') + '<span class="hm-mrow__ico">' + ico + '</span>'
  + '<span class="hm-mrow__text"><b>' + esc(title) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</span>' + (closed ? '' : '<span class="hm-mrow__go" aria-hidden="true">' + ICO.chev + '</span>') + (closed ? '</div>' : '</a>');
/** The Sign out row: the person's picture, the name of the action, what it does, an exit icon. */
export const signOutHtml = ({ href, name, avatar = '' }) => '<a class="hm-signout" href="' + esc(href) + '" data-signout>' + faceHtml({ avatar, name, size: 'md' })
  + '<span class="hm-signout__text"><b>Sign out</b><span>' + esc(H.SIGN_OUT_LINE) + '</span></span><span class="hm-signout__ico" aria-hidden="true">' + ICO.out + '</span></a>';

/* ------------------------------------------------------------ the grown-up --- */
/** One child on the "This week" card. `k` = { id, name, avatar, key, line, more, plan, planLabel, href, planHref }. */
const kidHtml = (k, i) => '<li class="hm-kid hm-kid--' + (i % 2) + '" data-child="' + esc(k.id) + '" data-state="' + esc(k.key) + '">'
  + '<a class="hm-kid__card" href="' + esc(k.href) + '" data-see>' + faceHtml({ avatar: k.avatar, name: k.name, size: 'md' })
  + '<span class="hm-kid__text"><b>' + esc(k.name) + '</b><span class="hm-kid__line' + (k.plan || k.key === 'waiting' || k.key === 'problem' ? ' hm-kid__line--warn' : '') + '" data-status>' + esc(k.line) + '</span>'
  + (k.more ? '<span class="hm-kid__more">' + esc(k.more) + '</span>' : '') + '</span></a>'
  + (k.plan ? '<a class="hm-kid__plan" href="' + esc(k.planHref) + '" data-plan>' + esc(k.planLabel) + '</a>' : '') + '</li>';

/** The grown-up's tile home: the "This week" card (left), the six tiles and the three game buttons (right). */
export function parentHomeHtml({ kids, tiles, progress, addChildHref = '', role = 'parent' }) {
  const week = '<section class="hm-week" aria-labelledby="hm-week-h" data-week data-tour="week"><div class="hm-week__head"><h1 id="hm-week-h">This week</h1><a class="hm-week__link" href="' + esc(progress) + '" data-progress>See progress</a></div>'
    + (kids.length ? '<ul class="hm-kids">' + kids.map(kidHtml).join('') + '</ul>' : '<p class="hm-week__none">No children yet. <a href="' + esc(addChildHref) + '" data-addchild>Add my first child</a></p>') + '</section>';
  const games = '<div class="hm-games" data-games><p class="hm-games__h">Games</p><div class="hm-games__row">'
    + H.GAME_BUTTONS.map((g) => '<a class="hm-game hm-game--' + g.tone + '" href="' + esc(g.href) + '" data-game="' + g.id + '">' + esc(g.title) + '</a>').join('') + '</div></div>';
  return '<section class="wrap page hm hm--adult" data-parent-home data-role="' + esc(role) + '"><div class="hm__left">' + week + '</div>'
    + '<div class="hm__right">' + homeTilesHtml(tiles, 'Planning and help') + games + '</div></section>';
}

/* ------------------------------------------------------- Add to Home Screen --- */
/** The card on a home: a tile-shaped note with Not now and the install button. */
export const a2hsCardHtml = () => '<section class="hm-a2hs" aria-labelledby="a2hs-h" data-a2hs><span class="hm-a2hs__ico" aria-hidden="true">' + ICO.home + '</span>'
  + '<div class="hm-a2hs__text"><h2 id="a2hs-h">' + esc(H.A2HS_TITLE) + '</h2><p>' + esc(H.A2HS_LINE) + '</p></div>'
  + '<div class="hm-a2hs__btns"><button type="button" class="hm-a2hs__no" data-a2hs-no>Not now</button><button type="button" class="hm-a2hs__yes" data-a2hs-yes>' + esc(H.A2HS_BUTTON) + '</button></div></section>';
/** The Menu row (a button, not a link): opens the browser's box or the Share steps. */
export const a2hsRowHtml = () => '<button type="button" class="hm-mrow hm-mrow--btn" data-a2hs-row><span class="hm-mrow__ico">' + ICO.home + '</span><span class="hm-mrow__text"><b>' + esc(H.A2HS_BUTTON) + '</b><span>Open it like an app</span></span><span class="hm-mrow__go" aria-hidden="true">' + ICO.chev + '</span></button>';
/** The iPhone and iPad sheet: the three Share steps. */
export const a2hsSheetHtml = () => '<div class="hm-a2hs-sheet__back" data-a2hs-back></div><div class="hm-a2hs-sheet" role="dialog" aria-modal="true" aria-labelledby="a2hs-sh" data-a2hs-sheet>'
  + '<span class="hm-grip" aria-hidden="true"></span><h2 id="a2hs-sh">Add to Home Screen on iPhone</h2><ol class="hm-a2hs-steps">'
  + H.A2HS_STEPS.map((x) => '<li><span class="hm-a2hs-n" aria-hidden="true">' + x.n + '</span><span>' + esc(x.text) + '</span></li>').join('') + '</ol>'
  + '<p class="hm-a2hs-note">' + esc(H.A2HS_NOTE) + '</p><button type="button" class="hm-a2hs__yes hm-a2hs-done" data-a2hs-done>Done</button></div>';
