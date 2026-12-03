// Add to Home Screen (SB15, D54b): one app for the whole site (the root manifest in the home page's assets). A card on a home, a row in the Menu.
// Chrome, Edge and Android fire `beforeinstallprompt`: the button calls the browser's own prompt. iPhone and iPad have no such event: the button shows
// the three Share steps. Anywhere else, and when the page is already running as an app, there is no card and no row. Rules are in home-doc.js (pure).
import * as H from './home-doc.js';
import * as HV from './home-views.js';

/** The install event of one window: kept until used, dropped when the app is installed. `win` is a window (or a fake with addEventListener). */
export function createInstall(win) {
  let ev = null;
  const subs = new Set();
  const tell = () => subs.forEach((fn) => { try { fn(); } catch (e) { /* a listener must not stop the others */ } });
  if (win && win.addEventListener) {
    win.addEventListener('beforeinstallprompt', (e) => { if (e && e.preventDefault) e.preventDefault(); ev = e; tell(); });
    win.addEventListener('appinstalled', () => { ev = null; tell(); });
  }
  return {
    ready: () => !!ev,
    /** Opens the browser's own box. -> 'accepted' | 'dismissed' | 'none' (no event, or the box failed). The event is used once. */
    async prompt() {
      const e = ev;
      if (!e || typeof e.prompt !== 'function') return 'none';
      ev = null;
      try {
        await e.prompt();
        const c = e.userChoice ? await e.userChoice : null;
        tell();
        return c && c.outcome === 'accepted' ? 'accepted' : 'dismissed';
      } catch (err) { tell(); return 'none'; }
    },
    onChange(fn) { subs.add(fn); return () => subs.delete(fn); },
  };
}
export const install = createInstall(typeof window !== 'undefined' ? window : null);

const storage = () => { try { return localStorage; } catch (e) { return null; } };
/** Running as an installed app: display-mode standalone, or iOS's navigator.standalone. */
export function isStandalone(win = window) {
  try {
    if (win.navigator && win.navigator.standalone === true) return true;
    return !!(win.matchMedia && win.matchMedia('(display-mode: standalone)').matches);
  } catch (e) { return false; }
}
const info = () => { const d = document.documentElement.dataset; return { os: d.os || '', browser: d.browser || '' }; };
export const a2hsModeNow = () => H.a2hsMode({ ...info(), promptReady: install.ready() });
export const a2hsRowWanted = () => H.a2hsRow({ mode: a2hsModeNow(), standalone: isStandalone() });
export function a2hsCardWanted(now = Date.now()) {
  const st = storage();
  return H.a2hsCard({ mode: a2hsModeNow(), standalone: isStandalone(), until: st ? H.a2hsUntil(st) : 0, now });
}

let sheetEl = null;
function closeSheet(opener) {
  if (!sheetEl) return;
  const { root, undo, onKey } = sheetEl;
  sheetEl = null;
  document.removeEventListener('keydown', onKey, true);
  undo();
  root.remove();
  if (opener && opener.isConnected) opener.focus();
}
/** The iPhone and iPad sheet: the three steps, a Done button; Escape or a tap outside closes; the page behind cannot be reached. */
function openSheet(opener) {
  if (sheetEl) return;
  const root = document.createElement('div');
  root.className = 'hm-a2hs-layer';
  root.innerHTML = HV.a2hsSheetHtml();
  document.body.append(root);
  const behind = [...document.body.children].filter((el) => el !== root && !el.matches('script, #toast'));
  behind.forEach((el) => el.setAttribute('inert', ''));
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeSheet(opener); return; }
    if (e.key === 'Tab') { e.preventDefault(); root.querySelector('[data-a2hs-done]').focus(); } // the one button is the only stop
  };
  sheetEl = { root, undo: () => behind.forEach((el) => el.removeAttribute('inert')), onKey };
  document.addEventListener('keydown', onKey, true);
  root.querySelector('[data-a2hs-done]').addEventListener('click', () => closeSheet(opener));
  root.querySelector('[data-a2hs-back]').addEventListener('click', () => closeSheet(opener));
  root.querySelector('[data-a2hs-done]').focus();
}
/** The button's action: the browser's own box where it fired the event, else the Share steps on iPhone and iPad. */
export async function openA2hs(opener) {
  const mode = a2hsModeNow();
  if (mode === 'prompt') return install.prompt();
  if (mode === 'ios') { openSheet(opener); return 'sheet'; }
  return 'none';
}
/**
 * Wire the card inside `root`: Not now snoozes it for 30 days; the button installs; it goes away when the app is installed.
 * `place(root)` -> the element to draw the card into, or null: when the browser's install event arrives after the home was drawn
 * (Chrome often sends it a moment later) and there is no card yet, the card is drawn then, no reload needed. Returns a function that stops listening.
 */
export function wireA2hs(root, place) {
  let card = null;
  let off = () => {};
  const wire = (el) => {
    card = el;
    const no = el.querySelector('[data-a2hs-no]');
    const yes = el.querySelector('[data-a2hs-yes]');
    no.addEventListener('click', () => {
      const st = storage();
      if (st) H.a2hsSnooze(st, Date.now());
      el.remove();
      const next = root.querySelector('[data-job], [data-wordbright], [data-startnext], a[href]');
      if (next) next.focus();
    });
    yes.addEventListener('click', () => { openA2hs(yes); });
  };
  const first = root.querySelector('[data-a2hs]');
  if (first) wire(first);
  off = install.onChange(() => {
    if (!root.isConnected) { off(); return; }
    if (card && card.isConnected) { if (!a2hsCardWanted() && !a2hsRowWanted()) card.remove(); return; }
    if (!place || !a2hsCardWanted() || root.querySelector('[data-a2hs]')) return;
    const into = place(root);
    if (!into) return;
    into.insertAdjacentHTML('beforeend', HV.a2hsCardHtml());
    const el = into.querySelector('[data-a2hs]');
    if (el) wire(el);
  });
  return () => off();
}
