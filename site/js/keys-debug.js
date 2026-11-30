// SB10 FIX-1 (D41): a small box that shows what has focus and the last key seen, only when the address has `?keys=1` (before the #, so the hash router
// is untouched: `.../spellbright/?keys=1#/words`). Off otherwise. Text only; the look is the class `keysdbg` in sbs.css.
let mounted = false;
export const keysOn = (loc = typeof location !== 'undefined' ? location : null) => !!loc && /(^|[?&])keys=1(&|$)/.test(String(loc.search || ''));
/** "tag.class" of an element ('body' when none). */
export function describeEl(el) {
  if (!el || !el.tagName) return 'none';
  const cls = String(typeof el.className === 'string' ? el.className : '').trim().split(/\s+/).filter(Boolean)[0];
  return String(el.tagName).toLowerCase() + (cls ? '.' + cls : '');
}
export function mountKeysDebug(doc = typeof document !== 'undefined' ? document : null, loc) {
  if (mounted || !doc || !keysOn(loc)) return false;
  mounted = true;
  const box = doc.createElement('div');
  box.className = 'keysdbg';
  box.setAttribute('data-keysdbg', '');
  box.setAttribute('aria-hidden', 'true');
  doc.body.append(box);
  let last = '-';
  const draw = () => { box.textContent = 'focus: ' + describeEl(doc.activeElement) + ' | key: ' + last; };
  doc.addEventListener('keydown', (e) => { last = String(e.key); draw(); }, true);
  doc.addEventListener('focusin', draw, true);
  doc.addEventListener('focusout', () => setTimeout(draw, 0), true);
  draw();
  return true;
}
