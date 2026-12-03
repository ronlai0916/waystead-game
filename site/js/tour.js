// The first-time guide (SB15, D54b): a dimmed walkthrough drawn over the real home, right after a first sign-in on a device. The page dims, the target is
// ringed in amber (a spotlight: the dim is the spotlight's shadow, so a target in the top bar needs no z-index), a speech bubble with the guide animal's
// picture (Ottie for a child, Bramble for a grown-up) says one line, "n of 4", Skip and Next. Once per player per device (`sb.tour:<id>`, forgotten at
// sign-out). A dialog: focus goes to Next, Escape is Skip, Tab stays in, the rest of the page is inert; no motion with reduced motion.
import * as S from './store.js';
import * as H from './home-doc.js';
import { esc } from './ui.js';
import { avatarUrl } from './account/player.js';
import { accountOrigin } from './account/config.js';

const storage = () => { try { return localStorage; } catch (e) { return null; } };
let current = null;

const visible = (el) => !!el && el.getClientRects().length > 0;
const targetsOf = (name) => [...document.querySelectorAll('[data-tour="' + name + '"]')].filter(visible);
const union = (els) => {
  const rs = els.map((e) => e.getBoundingClientRect());
  const left = Math.min(...rs.map((r) => r.left));
  const top = Math.min(...rs.map((r) => r.top));
  return { left, top, width: Math.max(...rs.map((r) => r.right)) - left, height: Math.max(...rs.map((r) => r.bottom)) - top };
};

/**
 * Start the guide on the home inside `main` if this player has not had it. `kind` 'child' | 'adult'; `children` = how many children an adult has
 * (none: the last button is "Add my first child" -> `addChildHref`). Returns { close() } or null (not needed, or no room to show it).
 */
export function startTourFor(main, { kind, children = 1, addChildHref = '', delay = 350 } = {}) {
  const id = S.currentPlayer() || '';
  const st = storage();
  if (!H.tourNeeded({ kind, seen: st ? H.toured(st, id) : true, id })) return null;
  let timer = setTimeout(() => { timer = 0; if (main.isConnected && !current) current = open(main, { kind, id, children, addChildHref }); }, delay);
  return { close() { if (timer) { clearTimeout(timer); timer = 0; } if (current) current.close(); } };
}

function open(main, { kind, id, children, addChildHref }) {
  const steps = H.tourSteps(kind, { children }).filter((s) => targetsOf(s.target).length);
  if (!steps.length) return null;
  const guide = H.GUIDES[kind];
  const pic = avatarUrl(accountOrigin(location), guide.id);
  let n = 0;
  const layer = document.createElement('div');
  layer.className = 'hm-tour';
  layer.innerHTML = '<div class="hm-tour__spot" aria-hidden="true"></div>'
    + '<div class="hm-tour__bubble" role="dialog" aria-modal="true" aria-label="A quick tour with ' + esc(guide.name) + '" tabindex="-1">'
    + (pic ? '<img class="hm-tour__guide" src="' + esc(pic) + '" alt="" width="56" height="56">' : '<span class="hm-tour__guide hm-tour__guide--plain" aria-hidden="true">' + esc(guide.name.slice(0, 1)) + '</span>')
    + '<div class="hm-tour__body"><p class="hm-tour__text" aria-live="polite" data-tour-text></p>'
    + '<div class="hm-tour__row"><span class="hm-tour__n" data-tour-n></span><button type="button" class="hm-tour__skip" data-tour-skip>Skip</button><span data-tour-nextslot></span></div></div></div>';
  document.body.append(layer);
  const spot = layer.querySelector('.hm-tour__spot');
  const bubble = layer.querySelector('.hm-tour__bubble');
  const behind = [...document.body.children].filter((el) => el !== layer && !el.matches('script, #toast'));
  behind.forEach((el) => el.setAttribute('inert', ''));
  const lastStep = () => steps[n];

  const place = () => {
    const els = targetsOf(steps[n].target);
    if (!els.length) return;
    let r = union(els);
    if (r.top < 0 || r.top + r.height > window.innerHeight) { els[0].scrollIntoView({ block: 'center', behavior: 'auto' }); r = union(els); }
    const pad = 6;
    spot.style.left = Math.round(r.left - pad) + 'px';
    spot.style.top = Math.round(r.top - pad) + 'px';
    spot.style.width = Math.round(r.width + pad * 2) + 'px';
    spot.style.height = Math.round(r.height + pad * 2) + 'px';
    spot.style.borderRadius = els.length === 1 ? getComputedStyle(els[0]).borderRadius : '28px';
    const b = bubble.getBoundingClientRect();
    const at = H.placeBubble(r, { w: b.width, h: b.height }, { w: window.innerWidth, h: window.innerHeight }, { pad: pad + 2 });
    bubble.style.left = Math.round(at.left) + 'px';
    bubble.style.top = Math.round(at.top) + 'px';
    bubble.dataset.side = at.side;
  };
  const finish = (mark) => {
    if (mark) { const s = storage(); if (s) H.setToured(s, id); }
    close();
  };
  const close = () => {
    if (current !== api) return;
    current = null;
    window.removeEventListener('resize', place);
    window.removeEventListener('scroll', place, true);
    window.removeEventListener('hashchange', onHash);
    document.removeEventListener('keydown', onKey, true);
    behind.forEach((el) => el.removeAttribute('inert'));
    layer.remove();
    if (main.isConnected) main.focus({ preventScroll: true });
  };
  const onHash = () => close(); // leaving the home: shown again next time unless it was skipped or finished
  const onKey = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); finish(true); return; }
    if (e.key !== 'Tab') return;
    const items = [...bubble.querySelectorAll('button, a[href]')];
    const first = items[0];
    const last = items[items.length - 1];
    if (!bubble.contains(document.activeElement)) { e.preventDefault(); last.focus(); return; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };
  const draw = () => {
    const s = lastStep();
    const isLast = n === steps.length - 1;
    layer.querySelector('[data-tour-text]').textContent = s.text;
    layer.querySelector('[data-tour-n]').textContent = (n + 1) + ' of ' + steps.length;
    const label = isLast ? (s.last || 'Got it') : 'Next';
    const slot = layer.querySelector('[data-tour-nextslot]');
    const hadFocus = layer.contains(document.activeElement) && document.activeElement.hasAttribute('data-tour-next');
    slot.innerHTML = isLast && s.addChild && addChildHref
      ? '<a class="hm-tour__next" href="' + esc(addChildHref) + '" data-tour-next>' + esc(label) + '</a>'
      : '<button type="button" class="hm-tour__next" data-tour-next>' + esc(label) + '</button>';
    const next = slot.firstElementChild;
    next.addEventListener('click', () => { if (isLast) finish(true); else { n += 1; draw(); } });
    place();
    if (hadFocus || n === 0) next.focus({ preventScroll: true });
    else next.focus({ preventScroll: true });
  };
  layer.querySelector('[data-tour-skip]').addEventListener('click', () => finish(true));
  window.addEventListener('resize', place);
  window.addEventListener('scroll', place, true);
  window.addEventListener('hashchange', onHash);
  document.addEventListener('keydown', onKey, true);
  const api = { close };
  current = api;
  draw();
  return api;
}
