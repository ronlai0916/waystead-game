// A hardware keyboard on a letter-tile screen (SB7, D31). One place decides what a key means, so every tile page treats keys the same:
//   a letter key = a tap on the next matching unused tile; Backspace = Back; Enter = Check (only when Check can be pressed).
// Ignored: a key with Ctrl, Meta or Alt, a key while a dialog is open, a key while focus is in a real text field, and Enter while focus is on
// a button or link other than a tile (the browser presses that one itself, so Check never fires twice; on a tile, Enter is Check). Pure apart from reading the page it is given.

const FIELD = /^(input|textarea|select)$/i;

/** True when focus is in something the person types into. */
export function inTextField(el) {
  if (!el) return false;
  if (el.isContentEditable) return true;
  return FIELD.test(String(el.tagName || ''));
}
/** True when a button or link has focus (Enter would press it). */
export function onControl(el) {
  return !!(el && el.tagName && /^(button|a)$/i.test(String(el.tagName)));
}
/** True for a letter tile or a gap button: Enter there means Check (not "press this tile"), and Space still presses it. */
export function isTileControl(el) {
  if (!el) return false;
  const c = el.classList;
  return !!((c && typeof c.contains === 'function' && (c.contains('ltile') || c.contains('lgap') || c.contains('key'))) || (el.dataset && (el.dataset.tile !== undefined || el.dataset.gap !== undefined || el.dataset.letter !== undefined)));
}
/** True while a modal dialog is open on the page (a sheet, a panel, a `<dialog>`). */
export function dialogOpen(doc = typeof document !== 'undefined' ? document : null) {
  if (!doc || typeof doc.querySelector !== 'function') return false;
  return !!doc.querySelector('dialog[open], [role="dialog"][aria-modal="true"]:not([hidden])');
}

/** What a key press means on a tile screen: { kind: 'letter', ch } | { kind: 'back' } | { kind: 'check' } | { kind: 'space' } | null. */
export function intentOf(e, doc, { space = false } = {}) {
  if (!e || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return null;
  if (inTextField(e.target) || dialogOpen(doc)) return null;
  const k = e.key;
  if (typeof k === 'string' && /^[a-z]$/i.test(k)) return { kind: 'letter', ch: k.toLowerCase() };
  if (k === 'Backspace') return { kind: 'back' };
  if (space && (k === ' ' || k === 'Spacebar') && !e.repeat && !onControl(e.target)) return { kind: 'space' }; // SB10 (D44): Space on a page with no control focused (Learn: Next)
  if (k === 'Enter' && !e.repeat && (!onControl(e.target) || isTileControl(e.target))) return { kind: 'check' };
  return null;
}

/**
 * Runs a key press: calls onLetter(ch), onBack() or onCheck() as the key means, and stops the browser acting on a key it used.
 * Returns true when the key was used. Each handler may return false for "nothing to do" (the key is still used).
 */
export function handleKey(e, { onLetter, onBack, onCheck, onSpace, doc } = {}) {
  const it = intentOf(e, doc, { space: !!onSpace });
  if (!it) return false;
  if (it.kind === 'letter' && onLetter) { e.preventDefault(); onLetter(it.ch); return true; }
  if (it.kind === 'back' && onBack) { e.preventDefault(); onBack(); return true; }
  if (it.kind === 'check' && onCheck) { e.preventDefault(); onCheck(); return true; }
  if (it.kind === 'space' && onSpace) { e.preventDefault(); onSpace(); return true; }
  return false;
}

/**
 * Listens on the page for keys for as long as a screen lives. Returns { destroy } (safe to call twice): call it when the screen goes,
 * so a key after Next is never handled by the old screen as well.
 */
export function mountTileKeys({ onLetter, onBack, onCheck, onSpace, doc = typeof document !== 'undefined' ? document : null } = {}) {
  if (!doc || typeof doc.addEventListener !== 'function') return { destroy() {} };
  let on = true;
  const fn = (e) => { if (on) handleKey(e, { onLetter, onBack, onCheck, onSpace, doc }); };
  doc.addEventListener('keydown', fn);
  return { destroy() { if (!on) return; on = false; doc.removeEventListener('keydown', fn); } };
}

/** The next unused tile for a letter (the first, in tray order), or null when none is left. `used` is a Set of tile ids. */
export function tileForLetter(tiles, used, ch) {
  const L = String(ch).toLowerCase();
  return (tiles || []).find((t) => String(t.ch).toLowerCase() === L && !(used && used.has(t.id))) || null;
}

/** The Check button of a page, pressed only when it is there and can be pressed. */
export function pressCheck(root, sel = '[data-check]') {
  const b = root && root.querySelector ? root.querySelector(sel) : null;
  if (!b || b.disabled) return false;
  b.click();
  return true;
}

/**
 * SB10 (D41): a hardware keyboard works on the first key, with no tap first. iPad Safari sends key events to the page only once page content has
 * focus, and a button that is pressed and then disabled (Peek) or taken away (a sheet, a break) leaves focus on the body. A screen calls this when it
 * is drawn and after a Peek, a Hear, a break or a sheet closing: focus goes to the screen's own root (tabindex -1, no scrolling).
 * It never takes focus from a text field, never focuses a text field, and leaves focus alone when it is already on a live control inside the root
 * (the Tab position is kept). Returns true when the root now has focus.
 */
export function focusScreen(root, doc = typeof document !== 'undefined' ? document : null) {
  if (!root || typeof root.focus !== 'function') return false;
  const a = doc ? doc.activeElement : null;
  if (a && inTextField(a)) return false;
  if (a && a !== root && a !== doc.body && a !== doc.documentElement && !a.disabled && a.isConnected !== false && typeof root.contains === 'function' && root.contains(a)) return false;
  if (inTextField(root)) return false;
  if (typeof root.hasAttribute === 'function' && !root.hasAttribute('tabindex') && typeof root.setAttribute === 'function') root.setAttribute('tabindex', '-1');
  try { root.focus({ preventScroll: true }); } catch (e) { return false; }
  return !doc || doc.activeElement === root;
}

// SB10 FIX-1 (D41): focus on a REAL button the child would tap, not on a heading or a root. The first free tile (letter rungs, chunk steps, rows, Parts),
// the first choice (Match), the typing board's first key, else Next. Those are the controls a tap would have focused, so a hardware keyboard works from the first key.
export const TAP_TARGETS = Object.freeze(['.ltile[data-tile]', '[data-opt]', '.keyboard .key[data-letter]', '[data-next]', '[data-card="0"]']);
const usable = (b) => !!b && !b.disabled && !b.hidden && b.getAttribute('aria-hidden') !== 'true' && b.isConnected !== false;
/** The button a child would tap first on a screen, or null. */
export function tapTarget(root) {
  if (!root || typeof root.querySelectorAll !== 'function') return null;
  for (const sel of TAP_TARGETS) {
    const b = [...root.querySelectorAll(sel)].find(usable);
    if (b) return b;
  }
  return null;
}
/** Puts focus on the tap target of a screen (no scrolling). `force` moves it even when a control of the screen has it (after a Peek or a Hear); otherwise a live control keeps it. Never a text field. */
export function focusTap(root, { force = false, doc = typeof document !== 'undefined' ? document : null } = {}) {
  if (!root) return false;
  const a = doc ? doc.activeElement : null;
  if (a && inTextField(a)) return false;
  const live = !!(a && a !== doc.body && a !== doc.documentElement && !a.disabled && a.isConnected !== false && typeof root.contains === 'function' && root.contains(a) && !(a.hasAttribute && a.hasAttribute('data-h1')));
  if (live && !force) return false;
  const t = tapTarget(root);
  if (!t || inTextField(t)) return false;
  const ids = ['sbs-h1', 'sbs-line'].filter((id) => root.querySelector && root.querySelector('#' + id));
  if (ids.length && t.setAttribute) t.setAttribute('aria-describedby', ids.join(' ')); // a screen reader hears the heading and the instruction with the button
  try { t.focus({ preventScroll: true }); } catch (e) { return false; }
  return !doc || doc.activeElement === t;
}
/** After a tile is used (it goes disabled and focus falls to the page): focus moves on to the next free one. */
export function keepFocus(root, doc = typeof document !== 'undefined' ? document : null) {
  const a = doc ? doc.activeElement : null;
  const lost = !a || a === doc.body || a === doc.documentElement || (root && root.contains && root.contains(a) && a.disabled);
  return lost ? focusTap(root, { doc, force: true }) : false; // focus on a sheet, a field or a live control is never taken
}
