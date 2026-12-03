// The tile homes (SB15A, D54): what the child's home and the grown-up's home say, as plain data. Pure: the date, the doc and the
// player come in; nothing here draws, saves or changes a rule. The rules stay in study-doc.js, words-doc.js and grownups-doc.js.
import * as W from './words-doc.js';
import * as St from './study-doc.js';
import * as P from './grownups-doc.js';
import { switchUrl } from './account/config.js';

/* ------------------------------------------------------------------ Today --- */
/** SB15B builds the My stars page at #/stars; until it does, the tile goes to the existing Progress page. */
export const STARS_HREF = '#/progress';
/** SB15B builds the grown-up Progress page at #/grownups/progress; until it does, the tile goes to the first child's page (or the home). */
export const progressHref = (children) => (children && children.length ? '#/grownups/child/' + encodeURIComponent(children[0].id) : '#/grownups');

/**
 * The Today tile's two lines: the title (the job) and the detail under it. The generic button text "Do today's job" is not a title:
 * the job's own name is. Every other state keeps its own big text ("Do your test", "Game day", "Play Wordbright") with its second line as the detail.
 * `t` is todayText().
 */
export function todayHead(t) {
  if (t.ask) return { title: t.sub, detail: '' };
  if (t.big === 'Do today’s job') return { title: t.bigSub, detail: '' };
  return { title: t.big, detail: t.bigSub || '' };
}
/** The pill's word: "Start" for a job, else "Go". */
export const startWord = (to) => (to === 'job' || to === 'next' ? 'Start' : 'Go');

/** The week's jobs before the test, and how many are done: { done, of } or null with no week. `st` is a study state (steps carry id and state). */
export function jobsProgress(st) {
  if (!st || !st.steps) return null;
  const jobs = st.steps.filter((s) => St.BEFORE_TEST.includes(s.id));
  if (!jobs.length) return null;
  return { done: jobs.filter((s) => s.state === 'done').length, of: jobs.length };
}
/** "2 of 5 jobs". */
export const progressText = (p) => p.done + ' of ' + p.of + (p.of === 1 ? ' job' : ' jobs');
/** The progress bar's width class: a whole number of tenths of the bar (0..10), so no inline style is needed. */
export const progressTenths = (p) => (p && p.of ? Math.round((p.done / p.of) * 10) : 0);

/* ------------------------------------------------------------------ streak --- */
/** Every day with at least one spelling try, from the stored tries and the folded days only. */
export function practisedDays(d) {
  const out = new Set();
  if (!d) return out;
  for (const r of d.results || []) if (r && typeof r.d === 'string') out.add(r.d);
  for (const f of Object.values(d.folded || {})) for (const day of Object.keys((f && f.days) || {})) out.add(day);
  return out;
}
/** Days in a row with a try, ending today (or yesterday, until today's first try: the streak is not lost at breakfast). */
export function streakDays(d, today) {
  const days = practisedDays(d);
  let at = days.has(today) ? today : W.addDays(today, -1);
  let n = 0;
  while (days.has(at)) { n += 1; at = W.addDays(at, -1); }
  return n;
}
/** "5 days in a row!", or '' for 0 or 1 day (no streak line yet). */
export const streakLine = (n) => (n >= 2 ? n + ' days in a row!' : '');

/* ------------------------------------------------------------------- tiles --- */
/**
 * The six round tiles of a child's home, in order. `gid` is the week shown (or ''), `wordsGid` the week My words opens (the chosen one), `locked` a test is due
 * (the chapters and the week's games stay shut until it is done, as the old Practice tile and Menu Games row did).
 * -> [{ id, title, href, tone, icon, lock, why }]: `lock` draws it shut with its reason in `why`.
 */
export function childTiles({ gid = '', wordsGid = '', locked = false } = {}) {
  const SHUT = 'Opens after your test';
  const tiles = [
    { id: 'spellbright', title: 'Spellbright', href: '#/chapters', tone: 'spell', icon: 'star', lock: locked && !!gid, why: SHUT },
    { id: 'wordbright', title: 'Wordbright', href: '../wordbright/', tone: 'word', icon: 'tiles', lock: false, why: '' },
    { id: 'composition', title: 'Composition', href: '../compose/', tone: 'comp', icon: 'pencil', lock: false, why: '' },
    { id: 'meanings', title: 'Meanings', href: gid ? '#/words/g/' + encodeURIComponent(gid) + '/games' : '', tone: 'mean', icon: 'bulb', lock: !gid || locked, why: gid ? SHUT : 'Needs a week' },
    { id: 'words', title: 'My words', href: wordsGid ? '#/words/g/' + encodeURIComponent(wordsGid) : '#/words', tone: 'words', icon: 'list', lock: false, why: '' },
    { id: 'stars', title: 'My stars', href: STARS_HREF, tone: 'stars', icon: 'bars', lock: false, why: '' },
  ];
  return tiles.map((t) => ({ ...t, tour: t.id === 'stars' ? 'stars' : 'games' })); // the first-time guide lifts the five games together, then My stars
}
/** The six tiles of a grown-up's home. `origin` is the account's; `first` is true when there is a child to plan for. */
export function adultTiles({ origin = '', children = [], here = '' } = {}) {
  return [
    { id: 'plan', title: 'Plan a week', href: '#/grownups/set', tone: 'comp', icon: 'cal', tour: 'plan' },
    { id: 'lists', title: 'Word lists', href: '#/grownups/own', tone: 'words', icon: 'list' },
    { id: 'progress', title: 'Progress', href: progressHref(children), tone: 'stars', icon: 'bars', tour: 'progress' },
    { id: 'play', title: 'Play as a child', href: changeUserHref(origin, here), tone: 'spell', icon: 'play' },
    { id: 'children', title: 'Children', href: P.accountHomeHref(origin), tone: 'mean', icon: 'kids' },
    { id: 'help', title: 'Help', href: '#/about', tone: 'help', icon: 'help' },
  ];
}
/** The three game buttons of a grown-up's home. */
export const GAME_BUTTONS = [
  { id: 'spellbright', title: 'Spellbright', href: '#/chapters', tone: 'spell' },
  { id: 'wordbright', title: 'Wordbright', href: '../wordbright/', tone: 'word' },
  { id: 'composition', title: 'Composition', href: '../compose/', tone: 'comp' },
];

/* ------------------------------------------------------------- Change user --- */
/** "Change user" is the account's "Who is playing?" page, which comes back to this page. The game builds no switcher of its own. */
export const changeUserHref = (origin, here) => switchUrl(origin, here);
export const CHANGE_USER = 'Change user';

/** The Sign out row: what the account's /signout really does (it asks, then ends this browser's one session in every Waystead game). */
export const SIGN_OUT_LINE = 'Signs out of every Waystead game on this device';

/** "Playing in Sam's family" only when the account gives that name; the account does not today, so this is ''. */
export const familyLine = (name) => (typeof name === 'string' && name.trim() ? 'Playing in ' + P.possessive(name.trim()) + ' family' : '');

/* --------------------------------------------------------------- the picture --- */
/** The first letter of a name, for the neutral circle when there is no picture. '' for no name. */
export const initialOf = (name) => String(name || '').trim().slice(0, 1).toUpperCase();

/* -------------------------------------------------------------- the first-time guide --- */
/** The guide is shown once per player per device (D54b): `sb.tour:<playerId>` = '1'. Forgotten at sign-out (shared/account/forget.js). */
export const TOUR_KEY = 'sb.tour:';
export const tourKey = (id) => TOUR_KEY + (id || '');
export function toured(storage, id) { try { return !!id && storage.getItem(tourKey(id)) === '1'; } catch (e) { return false; } }
export function setToured(storage, id) { try { if (id) storage.setItem(tourKey(id), '1'); return !!id; } catch (e) { return false; } }
/** Show the guide: a signed-in child or grown-up on their home, with no note on this device that they have had it. */
export const tourNeeded = ({ kind, seen, id }) => (kind === 'child' || kind === 'adult') && !!id && !seen;
/** Who speaks: the account's own picture of a guide animal (child Ottie, grown-up Bramble). */
export const GUIDES = { child: { id: 'ottie', name: 'Ottie' }, adult: { id: 'bramble', name: 'Bramble' } };
/**
 * The four steps (n of 4). `target` names what is lifted: the home marks each with data-tour="<name>"; `games` is the five game tiles together.
 * `last` is the final button; a grown-up with no children gets "Add my first child" (the account's add-child page, set by the view).
 */
export function tourSteps(kind, { children = 1 } = {}) {
  if (kind === 'child') {
    return [
      { target: 'today', text: 'This is your job for today. Tap Start when you are ready.' },
      { target: 'games', text: 'These are your games. Tap one to play any time.' },
      { target: 'stars', text: 'My stars shows your stars and your word garden.' },
      { target: 'switch', text: 'All done? Tap Change user so someone else can have a go.', last: 'Let’s go!' },
    ];
  }
  return [
    { target: 'week', text: 'Each child is here, with how their week is going. Tap a child to see more.' },
    { target: 'plan', text: 'Start here: Plan a week. Type the school list, take a photo, or pick a chapter.' },
    { target: 'progress', text: 'Progress shows charts of how each child is doing.' },
    { target: 'switch', text: 'Handing over? Tap Change user, then your child taps their picture.', last: children > 0 ? 'Got it' : 'Add my first child', addChild: children === 0 },
  ];
}

/**
 * Where the guide's bubble goes: beside the target, never over it, always on screen. `t` = the target's rectangle {left, top, width, height}
 * (the ring's padding is added here), `b` = the bubble's {w, h}, `vp` = {w, h}. Tries below, above, right, left; the first that fits whole wins;
 * if none does, the one that covers the target least (then it sits against the nearest edge). -> { left, top, side }.
 */
export function placeBubble(t, b, vp, { gap = 14, pad = 8, edge = 12 } = {}) {
  const box = { l: t.left - pad, t: t.top - pad, r: t.left + t.width + pad, b: t.top + t.height + pad };
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, Math.max(lo, hi)));
  const cx = clamp(t.left + t.width / 2 - b.w / 2, edge, vp.w - edge - b.w);
  const cy = clamp(t.top + t.height / 2 - b.h / 2, edge, vp.h - edge - b.h);
  const cands = [
    { side: 'below', left: cx, top: box.b + gap },
    { side: 'above', left: cx, top: box.t - gap - b.h },
    { side: 'right', left: box.r + gap, top: cy },
    { side: 'left', left: box.l - gap - b.w, top: cy },
  ];
  const inside = (c) => c.left >= edge && c.top >= edge && c.left + b.w <= vp.w - edge && c.top + b.h <= vp.h - edge;
  const overlap = (c) => Math.max(0, Math.min(c.left + b.w, box.r) - Math.max(c.left, box.l)) * Math.max(0, Math.min(c.top + b.h, box.b) - Math.max(c.top, box.t));
  const fit = cands.find((c) => inside(c) && overlap(c) === 0);
  if (fit) return fit;
  const moved = cands.map((c) => ({ ...c, left: clamp(c.left, edge, vp.w - edge - b.w), top: clamp(c.top, edge, vp.h - edge - b.h) }));
  return moved.reduce((best, c) => (overlap(c) < overlap(best) ? c : best), moved[0]);
}

/* -------------------------------------------------------------- Add to Home Screen --- */
/** "Not now" hides the card for 30 days; `sb.a2hs.until` = the time it may come back (device only, never synced, never forgotten at sign-out). */
export const A2HS_KEY = 'sb.a2hs.until';
export const A2HS_SNOOZE_DAYS = 30;
export const A2HS_TITLE = 'Put Waystead on your Home Screen';
export const A2HS_LINE = 'One tap to open, full screen, like any other app.';
export const A2HS_BUTTON = 'Add to Home Screen';
export const A2HS_STEPS = [
  { n: 1, text: 'Tap the Share button in Safari’s bar.' },
  { n: 2, text: 'Scroll down and tap Add to Home Screen.' },
  { n: 3, text: 'Tap Add. The Waystead icon appears on your Home Screen.' },
];
export const A2HS_NOTE = 'On Android or a computer, the button opens your browser’s own Install box instead.';
/**
 * How this device can add the app: 'prompt' (the browser's own install box, once `beforeinstallprompt` has fired), 'ios' (the Share sheet steps,
 * iPhone and iPad, any browser but an in-app one), or '' (nothing to offer: hide the card and the Menu row). `os`, `browser` come from device.js.
 */
export function a2hsMode({ os = '', browser = '', promptReady = false } = {}) {
  if (os === 'ios' || os === 'ipados') return browser === 'webview' ? '' : 'ios'; // iOS fires no install event: always the Share steps
  return promptReady ? 'prompt' : '';
}
/** The Menu row: whenever the device can add it and it is not running as an app. */
export const a2hsRow = ({ mode, standalone }) => !!mode && !standalone;
/** The home's card: the row's rule, and not snoozed (`until` is a time in ms, or 0). */
export const a2hsCard = ({ mode, standalone, until = 0, now = 0 }) => a2hsRow({ mode, standalone }) && !(until && now < until);
export const a2hsSnoozeUntil = (now) => now + A2HS_SNOOZE_DAYS * 86400000;
export function a2hsUntil(storage) { try { const n = Number(storage.getItem(A2HS_KEY)); return Number.isFinite(n) && n > 0 ? n : 0; } catch (e) { return 0; } }
export function a2hsSnooze(storage, now) { try { storage.setItem(A2HS_KEY, String(a2hsSnoozeUntil(now))); return true; } catch (e) { return false; } }

/* ----------------------------------------------------- the grown-up's "This week" --- */
/**
 * One line for a child's card, from the week card and its glance key (grownups-doc `glanceKey`).
 * -> { line, more, plan }: `plan` is true when the grown-up needs to plan (no week, or the week has ended).
 */
export function kidStatus(card, key) {
  const jobs = card ? card.steps.filter((s) => St.BEFORE_TEST.includes(s.id)) : [];
  const count = jobs.length ? jobs.filter((s) => s.kind === 'done').length + ' of ' + jobs.length + (jobs.length === 1 ? ' job' : ' jobs') : '';
  if (key === 'problem') return { line: 'Did not load', more: '', plan: false };
  if (key === 'noweek' || !card) return { line: 'No week planned yet', more: '', plan: true };
  const test = 'test ' + W.dayLabel(card.test);
  if (key === 'ended') return { line: 'Week finished', more: card.name + ' · ' + test, plan: true };
  const next = P.nextJobs(card).next;
  const more = [next ? 'Next: ' + next.title : '', test].filter(Boolean).join(' · ');
  if (key === 'waiting') return { line: card.chip.label + (count ? ' · ' + count : ''), more, plan: false };
  return { line: count, more, plan: false };
}
/** The children in the order the card lists them: those who need the grown-up first (the account's order inside each group). Never mutates. */
export function orderKids(items) {
  const need = items.filter((x) => P.needsYou(x.key));
  return [...need, ...items.filter((x) => !P.needsYou(x.key))];
}
export const planLabel = (name, key) => 'Plan ' + P.possessive(name) + (key === 'ended' ? ' next week' : ' week');
