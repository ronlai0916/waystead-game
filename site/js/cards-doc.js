// SB10 (D44, D46): the meaning card of a word, for "Learn the meaning" before the match game and for Peek in it. Pure apart from `loadCards`, which
// is given the function that fetches a JSON file (never a global), so Node can test it.
//
// A card is the curriculum's own meaning (definition, example, the jpg it has) merged with an OPTIONAL file `data/cards/<lower-word>.json`
//   { "v": 1, "word", "colour": sky|leaf|sun|berry|sea|plum, "means", "say", "tip", "alt", "pic": "<word>.svg" }
// The file is fetched lazily and kept in memory. A missing file (404), a network failure or bad JSON means "no file": the card is built from the
// curriculum alone. Every field of a file is checked and length-capped here, whatever the file says, and the colour is one of the fixed six (else derived
// from the word, always the same). The test guard applies to the sentence exactly as it does on the study cards: a sentence that holds a word whose test
// is due is never shown (`hidden` is hiddenWords(...)).
import { mentionsHidden } from './test-guard.js';

export const COLOURS = Object.freeze(['sky', 'leaf', 'sun', 'berry', 'sea', 'plum']);
/** The most words and characters a field may hold (D46): `means` 16 words, `say` 14, `tip` 12, `alt` 10. */
export const CAPS = Object.freeze({ means: { words: 16, chars: 140 }, say: { words: 14, chars: 120 }, tip: { words: 12, chars: 100 }, alt: { words: 10, chars: 90 } });
export const CARD_DIR = 'data/cards/';
export const PIC_DIR = 'assets/cards/';
const WORD = /^[a-z]{1,30}$/;
const PIC = /^[a-z]{1,30}\.svg$/;

const lc = (w) => String(w == null ? '' : w).toLowerCase();
/** The file name part of a word ('guard'), or '' when the word cannot have a file (a hyphen, an apostrophe, a capital-only oddity). */
export const cardKey = (word) => (WORD.test(lc(word)) ? lc(word) : '');
export const cardUrl = (word) => (cardKey(word) ? CARD_DIR + cardKey(word) + '.json' : '');

/** The same colour for the same word, every time: a small fixed hash of its letters. */
export function derivedColour(word) {
  let h = 7;
  for (const ch of lc(word)) h = (h * 31 + ch.charCodeAt(0)) % 9973;
  return COLOURS[h % COLOURS.length];
}
export const colourOf = (word, wanted) => (COLOURS.includes(wanted) ? wanted : derivedColour(word));

/** Plain text, one line: no tags, no control characters, no runs of spaces, at most `words` words and `chars` characters. Anything else gives ''. */
export function cleanText(v, { words, chars }) {
  if (typeof v !== 'string') return '';
  const t = v.replace(/[\u0000-\u001f\u007f<>`]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return '';
  let list = t.split(' ').slice(0, words);
  let out = list.join(' ');
  while (out.length > chars && list.length > 1) { list = list.slice(0, -1); out = list.join(' '); }
  return out.length > chars ? out.slice(0, chars).trim() : out;
}

/** A curriculum meaning of more than 16 words shows its first sentence (never cut mid-sentence: with no full stop it stays whole and the card grows to hold it). */
export function shortMeaning(text) {
  const t = String(text || '');
  if (t.split(' ').filter(Boolean).length <= CAPS.means.words) return t;
  const m = t.match(/^.*?[.!?](?=\s|$)/);
  return m ? m[0].trim() : t;
}

/** A file's fields, checked: { colour, means, say, tip, alt, pic } or null when it is not a card for this word. */
export function normaliseCard(raw, word) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const key = cardKey(word);
  if (!key || raw.v !== 1 || lc(raw.word) !== key) return null;
  return {
    colour: COLOURS.includes(raw.colour) ? raw.colour : '',
    means: cleanText(raw.means, CAPS.means), say: cleanText(raw.say, CAPS.say), tip: cleanText(raw.tip, CAPS.tip), alt: cleanText(raw.alt, CAPS.alt),
    pic: typeof raw.pic === 'string' && PIC.test(raw.pic) && raw.pic === key + '.svg' ? raw.pic : '',
  };
}

// ---- SB12 (D50, contract v3): Traditional Chinese (Hong Kong) on the card ------------------------------------------------------
/** The most characters (code points, Array.from) of the Chinese meaning and of the Chinese sentence: the account's own limits. */
export const ZH_MEANS_MAX = 30;
export const ZH_SAY_MAX = 40;
/** Common Simplified-only characters: a Chinese field holding one is not shown (the same list the account refuses). */
const SIMPLIFIED = new Set(Array.from('这们说时个来对过还发会为学习爱东车门见长开关应问间闻节万与专业丛两严丧乐书买乱争亏产亲仅从仓优传伤伦儿党兰农冲况净凉击创办动务劳势区医华协单卖卢卫却压厌县变叹吗员听启呐响哑园围国图圣场坏块坚坛坝垄备头夹夺奋妇娱孙宁宝实审将尔尘层属岁岛币师带帮广庆庙库废异弃张弹强归当录彦彻总恋恳恶悬惊惨惯愿戏战扑执扩扫扬扰报担拟拥择挂挤挥捡换损摇摆摄敌数断无旧显晓暂术机杀杂权条杨极构枪柜标栏树样档桥梦检楼欢欧歼残殴毁毕气汇汉汤沟没泪泽洁洒浅测济浏浑浓涂涛涨渐渔湾溃满滞滤灭灯灵灾炉点烁烂热爷牵犹状独狭狮猎猪献环现玛琐电画疗疮痒盖盘矿码础确礼祸离秃积称窃窍竞笔笼筑签简类粮紧红纪约级纯纱纲纳纵纷纸纹纺线练组细织终绍经结绕绘给络绝统继绩绪续维综缆缓编缘缩网罗罚职联聪肠肤肿胀胜脉脑脚脏腊艰艺芦苏苹茎荐药莱获莲萝营萧蓝虏虑虫虽蚀补装裤规视览觉誉计订认讨让训议讯记讲许论设访证评识诉词译试诗话该详语误请诸读课谁调谈谊谋谢谨谱贝负贡财责贤败账货质贩贪贫购贯贱贴贵贷贸费贺资赏赔赖赚赛赞赵趋跃踪轨轮软轻载轿较辅辆辈辉输辑辞边辽达迁迈运进远违连迟迹选逊递逻遗邮邻郑酿释针钉钓钟钢钥钱钻铁铃铜银链销锁锅锐错键锻镇镜闪闭闯闲闷闹阀阅队阳阴阵阶际陆陈险随隐难雏雾静页顶项顺须预频题颜额风飞饥饭饮饰饱饼馆马驱驶驻驾骂验骑骗骤鱼鲜鸟鸡鸣鸭鸿麦黄齐齿龄龙龟猫绿脸妈么兽凤鹅鹰鲸蚂蚁绵圆袜冻'));
/** CJK ideographs, CJK and full-width punctuation, full-width digits, ASCII digits, a dot, spaces: never a Latin letter (the account's own rule). */
const ZH_ALLOWED = /^[\u4E00-\u9FFF\u3400-\u4DBF\u3000-\u303F\uFF01-\uFF20\uFF3B-\uFF40\uFF5B-\uFF5E0-9.\u00B7\u2027\u2014\u2026 ]+$/;
const ZH_HAS_IDEOGRAPH = /[\u4E00-\u9FFF\u3400-\u4DBF]/;
/** One Chinese field as the account sends it, checked again here: code points within the limit, the allowed characters, an ideograph, nothing Simplified-only. '' when it fails. */
export function zhField(v, max) {
  if (typeof v !== 'string') return '';
  const s = v.trim();
  const n = Array.from(s).length;
  if (!n || n > max || !ZH_ALLOWED.test(s) || !ZH_HAS_IDEOGRAPH.test(s)) return '';
  return Array.from(s).some((c) => SIMPLIFIED.has(c)) ? '' : s;
}
/** The Chinese of a card: { means, say } only when BOTH pass; else null (the card then shows English only). */
export function normaliseZh(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const means = zhField(raw.means, ZH_MEANS_MAX);
  const say = zhField(raw.say, ZH_SAY_MAX);
  return means && say ? { means, say } : null;
}
const CARD_V = /^[0-9a-f]{8}$/;

/**
 * SB11 (contract v2, v3): the card text the account made on demand (P1 `card`), checked with the same rules as a file: the colour is one of the six,
 * every field is plain text under its cap, `means` must be there (else there is no card) and `say` must hold the word as a whole word. Anything else gives null.
 * SB12: also `zh` ({ means, say } or null: see normaliseZh), `v` (the card version, 8 hex or ''), and `zhAudio` ({ means, say } booleans: which Cantonese
 * recordings are saved).
 */
export function normaliseAccountCard(raw, word) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const key = cardKey(word);
  if (!key) return null;
  const means = cleanText(raw.means, CAPS.means);
  if (!means) return null;
  const say = cleanText(raw.say, CAPS.say);
  const holds = say && new RegExp('(^|[^a-z])' + key + '([^a-z]|$)', 'i').test(say);
  const a = raw.zhAudio && typeof raw.zhAudio === 'object' ? raw.zhAudio : {};
  return {
    colour: COLOURS.includes(raw.colour) ? raw.colour : '', means, say: holds ? say : '', tip: cleanText(raw.tip, CAPS.tip), alt: cleanText(raw.alt, CAPS.alt),
    zh: normaliseZh(raw.zh), v: typeof raw.v === 'string' && CARD_V.test(raw.v) ? raw.v : '', zhAudio: { means: a.means === true, say: a.say === true },
  };
}

// ---- the files, kept in memory --------------------------------------------------------------------------------------------
const kept = new Map(); // word key -> normalised card | null (looked for, none)
const retried = new Set(); // words whose fetch failed once (not a 404): asked once more, then kept as none
/** Forget everything (tests). */
export const forgetCards = () => { kept.clear(); retried.clear(); };
/** Put a loaded file in memory by hand (tests): the same checks as a fetch. */
export function rememberCard(word, raw) { const k = cardKey(word); if (k) kept.set(k, normaliseCard(raw, word)); }
/** The file of a word as kept, or null. */
export const keptCard = (word) => kept.get(cardKey(word)) || null;

/**
 * Fetches the files of these words once each (getJson(url) -> parsed JSON; it may reject or give anything). A word that has been looked for is not asked
 * again. Never rejects: a 404, a failure or bad JSON leaves that word with no file.
 */
export async function loadCards(words, getJson) {
  await Promise.all([...new Set((words || []).map(cardKey).filter(Boolean))].filter((k) => !kept.has(k)).map(async (k) => {
    let card = null;
    let failed = false;
    try { card = normaliseCard(await getJson(CARD_DIR + k + '.json'), k); } catch (e) { card = null; failed = !(e && e.message === 'none'); } // a 404 is "none" for good; a network failure is tried once more on the next show
    if (failed && !retried.has(k)) { retried.add(k); return; }
    kept.set(k, card);
  }));
}

// ---- the card --------------------------------------------------------------------------------------------------------------
/**
 * The card for a word: { word, chunks, tricky, colour, means, say, tip, alt, pic, jpg, picKind: 'svg' | 'jpg' | 'acct' | 'wait' | 'none', fromFile }.
 *   entry   the curriculum entry (its chunks, tricky letters, meaning { definition, example } and image)
 *   opts    { raw (a loaded file; default the one kept in memory), hidden (Set of words whose test is due), hasImage (the jpg exists; default: the entry names one),
 *           account (SB11: the account's card text, normaliseAccountCard), wp (SB11: { url } an account picture that is ready, or { wait: true } one expected),
 *           canMake (SB12: this session's family may have a Cantonese recording made) }
 * Text, field by field: the file (D46), then the account's card, then the curriculum. The picture: the card's own svg, else the entry's jpg, else the
 * account's picture when ready ('acct'), else a reserved box when one is expected ('wait'), else none.
 * SB12: `zh` { means, say } (Traditional Chinese, from the account's card only; `say` is '' unless the English sentence shown IS the account's, so a sentence the
 * test guard hid, or one from a file or the curriculum, never has a translation that does not belong to it), `v` the card version, and `cantonese`: the parts the
 * Cantonese key plays, in order ('means', then 'say'), or [] when the key is not shown (no zh, no version, and neither a maker nor a saved recording).
 */
export function cardOf(word, entry, opts = {}) {
  const e = entry || {};
  const w = String(word);
  const file = opts.raw !== undefined ? normaliseCard(opts.raw, w) : keptCard(w);
  const m = e.meaning || {};
  const hidden = opts.hidden;
  // the account's text is made, not curated: its means and alt are held to the test guard as well (a card whose means or alt names a word whose test is due is not used at all)
  const acct0 = opts.account ? normaliseAccountCard(opts.account, w) : null;
  const acct = acct0 && !mentionsHidden(acct0.means, hidden) && !mentionsHidden(acct0.alt, hidden) ? acct0 : null;
  const sentence = [file && file.say, acct && acct.say, m.example].find((x) => x && !mentionsHidden(x, hidden)) || '';
  const tipOf = [file && file.tip, acct && acct.tip].find((x) => x && !mentionsHidden(x, hidden));
  const tip = tipOf || '';
  const zh = acct && acct.zh ? { means: acct.zh.means, say: sentence && sentence === acct.say ? acct.zh.say : '' } : null;
  const heard = (acct && acct.zhAudio) || {};
  const can = (part) => !!opts.canMake || heard[part] === true;
  const cantonese = zh && acct.v && can('means') ? ['means', ...(zh.say && can('say') ? ['say'] : [])] : [];
  const wp = opts.wp || null;
  const acctPic = wp && typeof wp.url === 'string' ? wp.url : '';
  const jpgOk = opts.hasImage === undefined ? !!e.image : !!opts.hasImage;
  const jpg = jpgOk && typeof e.image === 'string' && /^[A-Za-z0-9._-]{1,80}$/.test(e.image) ? 'assets/images/' + e.image : '';
  const svg = file && file.pic ? PIC_DIR + file.pic : '';
  const chunks = Array.isArray(e.chunks) && e.chunks.join('') === w ? e.chunks : [w];
  return {
    word: w, chunks, tricky: e.tricky || '', colour: colourOf(w, (file && file.colour) || (acct && acct.colour)),
    means: (file && file.means) || (acct && acct.means) || shortMeaning(cleanText(m.definition, { words: 40, chars: 240 })), say: sentence, tip,
    alt: (file && file.alt) || (acct && acct.alt) || 'Picture for ' + w,
    zh, v: zh ? acct.v : '', cantonese,
    pic: svg, jpg, acctPic, picKind: svg ? 'svg' : jpg ? 'jpg' : acctPic ? 'acct' : wp && wp.wait ? 'wait' : 'none', fromFile: !!file, fromAccount: !file && !!acct,
  };
}

/** What Hear says for a card: the word, what it means, the sentence, the tip. */
export function cardLines(card, { means = 'What it means', say = 'In a sentence', tip = 'Remember' } = {}) {
  return [card.word + '.', card.means ? means + ': ' + card.means : '', card.say ? say + ': ' + card.say : '', card.tip ? tip + ': ' + card.tip : ''].filter(Boolean).join(' ');
}
