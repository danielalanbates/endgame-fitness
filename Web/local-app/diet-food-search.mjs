// Copyright (c) 2026 Daniel Bates / Bates LLC. All rights reserved.
// Endgame Fitness nutrition (from Portion Daily) — food search on the device. Three sources live here:
//   • the table of basics (foods-simple.mjs: everyday basics plus a junk-food restaurant / store twin of every
//     basic, and pantry items), built in memory — no download, so the common foods are found at once and offline;
//   • the big table (foods-usda.json: 12,881 foods from USDA FoodData Central — SR Legacy, Foundation Foods and
//     the survey foods, public domain), loaded on first search and kept by the service worker;
//   • the user's own foods (custom foods, favorites, recipes, recents).
// A basic leads when the query names it; the big table answers everything else. The pure functions
// (tokenize, scoreName, toFood, toBigFood, datasetTier, consolidateFoods, searchRows) are unit-tested under Node.
import { simpleTable, foodPhrases, phraseScore, partHit, plainNameOf, sameWord } from './foods-simple.mjs';
import { isJunkByRule } from './food-junk.mjs';

const TABLE_URL = typeof import.meta?.url === 'string' && /^https?:/.test(import.meta.url)
  ? new URL('./foods-usda.json', import.meta.url).href
  : './foods-usda.json';

let table = null;      // the basics: { fields, foods: [...rows], words, phrases, common }
let big = null;        // the big table: { fields, foods: [...rows], words: [name words], at: {field: index} }
let loading = null;
let bigFailed = false; // the last try to load the big table failed (offline before it was ever saved)

/** Lower-case words of a query or a name, accents folded. */
export function tokenize(text) {
  return String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    // "Jerry’s" (an iPhone's curly apostrophe) and "Jerry's" are both "jerry".
    .replace(/[\u2018\u2019\u02bc`´]/g, "'").replace(/'s\b/g, '').replace(/'/g, '')
    .split(/[^a-z0-9%]+/).filter(Boolean);
}

// Words a person types that name no food ("bagel with cream cheese"), and
// alternate spellings. Used for queries only.
const STOP_WORDS = new Set(['a', 'an', 'and', 'the', 'with', 'of', 'on', 'in', 'my', 'some', 'plus', 'w', 'or', 'for', 'from', 'at', 'to', 'cup', 'cups', 'slice', 'slices', 'piece', 'pieces', 'bowl', 'serving', 'homemade']);
const SPELLINGS = { omelette: 'omelet', omelettes: 'omelet', yoghurt: 'yogurt', yoghurts: 'yogurt', donut: 'doughnut', donuts: 'doughnut', porridge: 'oatmeal', oats: 'oat', expresso: 'espresso', hashbrown: 'hash', hashbrowns: 'hash', grey: 'gray', flavour: 'flavor', colour: 'color' };

/** The words of a search query: stop words dropped (unless nothing else is left), spellings folded. */
export function queryTokens(query) {
  const all = tokenize(query).map((w) => SPELLINGS[w] || w);
  const kept = all.filter((w) => !STOP_WORDS.has(w));
  return kept.length ? kept : all;
}

/**
 * A looser match for when the strict one finds little: the name matches some
 * of the query words, and each missing word costs a lot. Returns
 * { score, key } (key = which words matched) or null. One-word queries stay strict.
 */
export function looseMatch(nameWords, queryWords) {
  if (queryWords.length < 2) return null;
  let score = 0;
  const key = [];
  for (const q of queryWords) {
    const s = scoreName(nameWords, [q]);
    if (s > 0) { key.push(q); score += s + Math.min(12, nameWords.length) * 0.6; }
  }
  if (!key.length) return null;
  return { score: score - (queryWords.length - key.length) * 15 - Math.min(12, nameWords.length) * 0.6, key: key.join(' ') };
}

/** Loose score only (0 = no match). */
export function scoreLoose(nameWords, queryWords) {
  const m = looseMatch(nameWords, queryWords);
  return m ? m.score : 0;
}

/**
 * Order loose hits so each part of a mixed dish shows up near the top:
 * "bagel with cream cheese" gives the best cream cheese AND the best bagel
 * before a second cream cheese. hits: [score, payload, key].
 */
function spreadLoose(hits) {
  hits.sort((a, b) => b[0] - a[0]);
  const seen = new Set();
  const first = [];
  const rest = [];
  for (const hit of hits) {
    if (seen.has(hit[2])) rest.push(hit);
    else { seen.add(hit[2]); first.push(hit); }
  }
  return [...first, ...rest];
}

/**
 * How well a food name matches the query words (higher is better; 0 = no match).
 * Every query word must start some word of the name ("chick br" matches
 * "Chicken, broilers or fryers, breast…"). Earlier matches, whole-word
 * matches and shorter names rank higher.
 */
export function scoreName(nameWords, queryWords) {
  if (!queryWords.length) return 0;
  let score = 0;
  for (const q of queryWords) {
    let best = 0;
    for (let i = 0; i < nameWords.length; i++) {
      const w = nameWords[i];
      // A one-letter word ("m" of "M&M's") must be a whole word: "m" is not "mango".
      if (q.length === 1 && w !== q) continue;
      // A word answers when the typed word starts it, or is its singular or plural: "eggs" finds "egg", "berry" finds
      // "berries"; "peas" does not find "peach".
      const whole = sameWord(w, q);
      if (!whole && !w.startsWith(q)) continue;
      const exact = whole ? 4 : 0;
      const position = Math.max(0, 6 - i * 2);
      best = Math.max(best, 10 + exact + position);
    }
    if (!best) return 0;
    score += best;
  }
  return score - Math.min(12, nameWords.length) * 0.6;
}

/** Dataset quality tier for a food object or id. Higher rank wins duplicate consolidation:
 *  Custom/Recipe (4) > the basics (3.5) > USDA SR Legacy (3) > Foundation Foods (2) > survey foods and the rest (1).
 *  A basic keeps its own name, numbers and junk-food mark when the big table has the same food; it gains that food's portions. */
export function datasetTier(foodOrId) {
  const isObj = foodOrId && typeof foodOrId === 'object';
  const id = String(isObj ? foodOrId.id || '' : foodOrId || '');
  const src = isObj ? String(foodOrId.source || '') : '';
  if (src === 'custom' || /^custom[:-]/.test(id)) return { id: 'custom', label: 'Custom', rank: 4 };
  if (src === 'recipe' || /^recipe[:-]/.test(id)) return { id: 'recipe', label: 'Recipe', rank: 4 };
  const usda = /^(?:usda:)?(\d+)$/.exec(id);
  if (usda && (src === 'usda' || id.startsWith('usda:') || !src)) {
    const n = Number(usda[1]);
    if (n < 200000) return { id: 'sr', label: 'SR Legacy', rank: 3 };
    if (n < 2700000) return { id: 'foundation', label: 'Foundation', rank: 2 };
    return { id: 'survey', label: 'Survey', rank: 1 };
  }
  if (src === 'starter' || (id && !/^(?:usda|fdc|menu|recent):/.test(id) && src !== 'recent' && src !== 'fdc' && src !== 'menu')) {
    return { id: 'curated', label: 'Curated', rank: 3.5 };
  }
  return { id: 'other', label: src === 'fdc' ? 'FDC' : src === 'menu' ? 'Menu' : 'Saved', rank: 1 };
}

const SINGULARS = { eggs: 'egg', apples: 'apple', carrots: 'carrot', blueberries: 'blueberry', strawberries: 'strawberry', raspberries: 'raspberry', blackberries: 'blackberry' };
/** Canonical order-independent key for grouping duplicate entries of the same food.
 *  Strips parenthetical notes and generic raw/fresh/plain/unprepared qualifiers only;
 *  preparation terms that change macros (cooked, fried, canned, dried, syrup, water) stay in the key. */
export function foodGroupKey(name) {
  const stripped = String(name || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\([^)]*\)/g, ' ')
    .replace(/,\s*(raw|fresh|plain|unprepared|nfs)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  if (!stripped) return '';
  const tokens = stripped
    .split(/\s+/)
    .filter((w) => w && !['raw', 'fresh', 'plain', 'unprepared', 'nfs'].includes(w))
    .map((w) => SINGULARS[w] || w);
  return [...new Set(tokens)].sort().join(' ');
}

const kcalOf = (f) => {
  const v = Number(f?.per100?.kcal ?? f?.kcal);
  return Number.isFinite(v) && v >= 0 ? v : 0;
};
const fiberOf = (f) => (f?.per100?.fiber ?? f?.fiber);
const kcalWithin = (a, b, tol) => {
  const ka = kcalOf(a);
  const kb = kcalOf(b);
  if (ka === 0 && kb === 0) return true;
  return Math.abs(ka - kb) / Math.max(ka, kb, 1) <= tol;
};
const foodRankScore = (f) => {
  const tier = datasetTier(f);
  const pLen = Array.isArray(f?.portions) ? f.portions.length : 0;
  return [
    tier.rank,
    f?.common ? 1 : 0,
    pLen > 0 ? 1 : 0,
    fiberOf(f) != null && fiberOf(f) !== 0 ? 1 : 0,
    pLen,
    Number(f?.common) || 0,
  ];
};
const cmpRank = (a, b) => {
  const ra = foodRankScore(a);
  const rb = foodRankScore(b);
  for (let i = 0; i < ra.length; i++) if (rb[i] !== ra[i]) return rb[i] - ra[i];
  return 0;
};
const normPortionLabel = (label) => String(label || '').toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9/.]+/g, ' ').trim();
const normPortionObj = (p) => {
  const label = p?.label ?? (Array.isArray(p) ? p[0] : '');
  const grams = Number(p?.grams ?? (Array.isArray(p) ? p[1] : NaN));
  return label && grams > 0 ? { label: String(label), grams } : null;
};

/**
 * Consolidate duplicate food results into one entry per food using dataset quality ranking.
 * Never alters or averages the winner's nutrients; merges only unique valid portions from
 * siblings whose kcal/100g is within `portionTolerance` of the winner.
 * Pure: returns shallow copies and preserves earliest input position per group.
 */
export function consolidateFoods(foods, { groupTolerance = 0.18, portionTolerance = 0.25 } = {}) {
  const list = Array.isArray(foods) ? foods.filter(Boolean) : [];
  if (!list.length) return [];
  const buckets = new Map();
  list.forEach((food, idx) => {
    const key = foodGroupKey(food.name) || `id:${food.id || idx}`;
    const brand = String(food.brand || '').toLowerCase().trim();
    const gKey = brand ? `${key}|b:${brand}` : key;
    if (!buckets.has(gKey)) buckets.set(gKey, []);
    buckets.get(gKey).push({ food, idx });
  });
  const merged = [];
  for (const entries of buckets.values()) {
    const sorted = [...entries].sort((a, b) => cmpRank(a.food, b.food) || a.idx - b.idx);
    const clusters = [];
    for (const item of sorted) {
      const target = clusters.find((c) => kcalWithin(c.winner, item.food, groupTolerance));
      if (target) {
        target.members.push(item.food);
        if (item.idx < target.firstIdx) target.firstIdx = item.idx;
      } else {
        clusters.push({ winner: item.food, members: [item.food], firstIdx: item.idx });
      }
    }
    for (const c of clusters) {
      const winner = c.winner;
      const tier = datasetTier(winner);
      const portions = [];
      const seenLabels = new Set();
      for (const raw of winner.portions || []) {
        const p = normPortionObj(raw);
        if (!p) continue;
        const lk = normPortionLabel(p.label);
        if (lk && !seenLabels.has(lk)) { seenLabels.add(lk); portions.push(p); }
      }
      for (const sib of c.members.slice(1)) {
        if (!kcalWithin(winner, sib, portionTolerance)) continue;
        for (const raw of sib.portions || []) {
          const p = normPortionObj(raw);
          if (!p) continue;
          const lk = normPortionLabel(p.label);
          if (!lk || seenLabels.has(lk)) continue;
          seenLabels.add(lk);
          portions.push(p);
        }
      }
      const mergedSources = [...new Set(c.members.map((m) => datasetTier(m).label))];
      merged.push({
        firstIdx: c.firstIdx,
        food: {
          ...winner,
          portions,
          dataset: tier.id,
          datasetLabel: tier.label,
          mergedCount: c.members.length,
          mergedSources,
        },
      });
    }
  }
  merged.sort((a, b) => a.firstIdx - b.firstIdx);
  return merged.map((x) => x.food);
}

/** A row of the generic table -> Food. Row layout is given by `fields`. */
export function toFood(row, fields) {
  const get = (k) => row[fields.indexOf(k)];
  const per100 = { kcal: get('kcal') ?? 0, protein: get('protein') ?? 0, fat: get('fat') ?? 0, carbs: get('carbs') ?? 0 };
  for (const k of ['fiber', 'sugar', 'satFat', 'sodiumMg', 'alcohol']) {
    const v = get(k);
    if (v !== null && v !== undefined) per100[k] = v;
  }
  const portions = (get('portions') || []).map(([label, grams]) => ({ label, grams }));
  const rawId = String(get('id') ?? '');
  const id = rawId;
  const tier = datasetTier({ id, source: 'simple' });
  return {
    id, name: get('name'), brand: '', source: 'simple', per100, portions,
    liquid: false, ingredients: '', categories: '', common: !!get('common'),
    dataset: tier.id, datasetLabel: tier.label,
    junk: fields.includes('junk') ? !!get('junk') : rawId.endsWith('-junk'),
    basicId: fields.includes('basicId') ? get('basicId') || null : rawId.endsWith('-junk') ? rawId.slice(0, -5) : null,
    ...(fields.includes('pureFiber') && get('pureFiber') ? { pureFiber: true } : {}),
  };
}

// Unit measures the big table lists as portions ("1 fl oz", "1 oz"): never the serving a food opens on.
const UNIT_PORTION = /^1 (fl\.? ?oz|oz|g|gram|ml|ounce|fluid ounce)\b(?! (bar|bag|package|can|bottle|serving|slice|piece))/i;
/** The big table's portions with a real serving first: "1 can (12 fl oz)" before "1 fl oz". */
export function servingFirst(portions) {
  const list = (portions || []).filter((p) => p && p.label && p.grams > 0);
  const at = list.findIndex((p) => !UNIT_PORTION.test(p.label));
  return at > 0 ? [list[at], ...list.slice(0, at), ...list.slice(at + 1)] : list;
}

/** A row of the big table (foods-usda.json) -> Food. Its junk-food mark comes from the rules in food-junk.mjs. */
export function toBigFood(row, fields) {
  const get = (k) => row[fields.indexOf(k)];
  const per100 = { kcal: get('kcal') ?? 0, protein: get('protein') ?? 0, fat: get('fat') ?? 0, carbs: get('carbs') ?? 0 };
  for (const k of ['fiber', 'sugar', 'satFat', 'sodiumMg', 'alcohol']) {
    const v = get(k);
    if (v !== null && v !== undefined) per100[k] = v;
  }
  const portions = servingFirst((get('portions') || []).map(([label, grams]) => ({ label, grams })));
  const id = `usda:${get('id')}`;
  const tier = datasetTier({ id, source: 'usda' });
  const name = get('name');
  return {
    id, name, brand: '', source: 'usda', per100, portions,
    liquid: false, ingredients: '', categories: '', common: !!get('common'),
    dataset: tier.id, datasetLabel: tier.label,
    junk: isJunkByRule({ name, ...per100 }), basicId: null,
  };
}

/**
 * Search any list of [name, payload, boost, ownName] rows. Returns payloads,
 * best first. When a row gives ownName (the food's name without its brand), a
 * loose match must match that name too, so "Ben & Jerry's cherry garcia" does
 * not bring up the user's Ben & Jerry's Phish Food on the brand words alone.
 */
export function searchRows(rows, query, limit = 25) {
  const q = queryTokens(query);
  if (!q.length) return [];
  const hits = [];
  const loose = [];
  for (const [name, payload, boost = 0, ownName = null] of rows) {
    const words = tokenize(name);
    const s = scoreName(words, q);
    if (s > 0) hits.push([s + boost, payload]);
    else if (q.length > 1) {
      const m = looseMatch(words, q);
      if (m && (ownName === null || looseMatch(tokenize(ownName), q))) loose.push([m.score + boost, payload, m.key]);
    }
  }
  hits.sort((a, b) => b[0] - a[0]);
  // Strict matches first; looser ones fill in when there are few.
  const out = hits.length >= 3 ? hits : [...hits, ...spreadLoose(loose)];
  return out.slice(0, limit).map((x) => x[1]);
}

/** Build the table of basics once, in memory: each food with its names and common phrases, kept one phrase at a time. */
function buildTable() {
  const data = simpleTable();
  const nameAt = data.fields.indexOf('name'), phrasesAt = data.fields.indexOf('phrases');
  const phrasesOf = (row) => String(row[phrasesAt] || '').split('|').filter(Boolean);
  table = {
    fields: data.fields, foods: data.foods,
    words: data.foods.map((row) => tokenize(`${row[nameAt]} ${phrasesOf(row).join(' ')}`)),
    phrases: data.foods.map((row) => foodPhrases({ name: row[nameAt], phrases: phrasesOf(row) })),
    common: data.fields.indexOf('common'),
  };
  vocabCache = null;
  return true;
}
const basics = () => table || (buildTable(), table);

/**
 * Put the big table in place from its parsed file ({ fields, foods }). Returns false when the data is not a food table.
 * The page gets it from loadGeneric; a script or test that has the file's text calls this itself.
 */
export function useFoodTable(data) {
  if (!data || !Array.isArray(data.foods) || !Array.isArray(data.fields) || data.fields.indexOf('name') < 0) return false;
  const nameAt = data.fields.indexOf('name');
  big = { fields: data.fields, foods: data.foods, words: data.foods.map((row) => tokenize(row[nameAt])), common: data.fields.indexOf('common'), idAt: data.fields.indexOf('id'), nameAt };
  bigFailed = false;
  vocabCache = null;
  return true;
}
/** Drop the big table again (tests). */
export function dropFoodTable() { big = null; bigFailed = false; vocabCache = null; }

/**
 * Load the big table once. The basics need no loading, so a search always answers; this resolves true once the
 * 12,881 foods are in as well, and false when they could not be fetched (offline before they were ever saved).
 */
export async function loadGeneric() {
  basics();
  if (big) return true;
  if (!loading) {
    loading = Promise.resolve()
      .then(() => fetch(TABLE_URL))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => useFoodTable(data))
      .catch(() => false)
      .then((ok) => { bigFailed = !ok; return ok; })
      .finally(() => { loading = null; });
  }
  return loading;
}

/** Edit distance between two words (letters added, dropped, changed or swapped), or max + 1 once it passes max. */
export function editDistance(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev2 = null;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let low = i;
    for (let j = 1; j <= b.length; j++) {
      let d = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, prev2[j - 2] + 1);
      cur.push(d);
      low = Math.min(low, d);
    }
    if (low > max) return max + 1;
    prev2 = prev;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Typo fixes for the query words: a word of four letters or more that starts
 * no word in `vocab` (Map word -> how often it appears) becomes the closest
 * known word with the same first letter, one edit away (two for words of seven
 * letters or more); on a tie the more common word wins. "bananna" -> "banana",
 * "brocoli" -> "broccoli".
 * Returns the fixed words, or null when nothing changed.
 */
export function fixSpelling(queryWords, vocab) {
  let changed = false;
  const letters = (x) => [...x].sort().join('');
  const out = queryWords.map((w) => {
    if (w.length < 4 || /\d/.test(w) || vocab.has(w)) return w;
    for (const v of vocab.keys()) if (v.startsWith(w)) return w;
    const max = w.length >= 7 ? 2 : 1;
    let best = null;
    let bestD = max + 1;
    let bestN = -1;
    for (const [v, n] of vocab) {
      // A slip keeps the first letter ("larabar" is not "malabar"), and in a four-letter word it is two letters
      // swapped ("mlik"): a short unknown word is more often a brand than a typo ("huel" is not "heel").
      if (v.length < 3 || v[0] !== w[0]) continue;
      if (w.length === 4 && (v.length !== 4 || letters(v) !== letters(w))) continue;
      const d = editDistance(w, v, max);
      if (d < bestD || (d === bestD && n > bestN)) { best = v; bestD = d; bestN = n; }
    }
    if (best && bestD <= max) { changed = true; return best; }
    return w;
  });
  return changed ? out : null;
}

// Words people type that the common-foods table lacks (drinks, big brands).
// They count as known, so "latte" is never "fixed" to "late", and a typo of
// one of them ("starbuks") is fixed to it, not to "starburst".
const EXTRA_WORDS = ['latte', 'lattes', 'macchiato', 'cappuccino', 'frappuccino', 'americano', 'cortado', 'mocha', 'chai', 'matcha',
  'boba', 'kombucha', 'smoothie', 'acai', 'poke', 'burrito', 'quesadilla', 'starbucks', 'dunkin', 'chipotle', 'mcdonalds', 'subway',
  'chickfila', 'panera', 'costco', 'kirkland', 'trader', 'chobani', 'fairlife', 'clif', 'kind', 'quest', 'premier', 'oreo', 'oreos',
  'cheerios', 'doritos', 'cheetos', 'pringles', 'gatorade', 'celsius', 'monster', 'redbull', 'liquid', 'protein', 'shake', 'bowl',
  'wings', 'wing', 'nuggets', 'nugget', 'fries', 'shakes', 'sub', 'subs', 'muffin', 'muffins', 'frosty', 'tots', 'tender', 'tenders', 'strips', 'sammich', 'sando',
  'jello', 'crisco', 'swerve', 'nigiri', 'sashimi', 'barbacoa', 'baileys', 'spaghettios', 'soylent', 'isopure', 'oatly', 'banza', 'barebells', 'truvia', 'talenti',
  'morningstar', 'benefiber', 'allulose', 'erythritol', 'xylitol', 'seitan', 'shawarma', 'preworkout', 'multivitamin', 'larabar', 'zoodles', 'stevia', 'splenda',
  'kodiak', 'chomps', 'siggi', 'siggis', 'fage', 'oikos', 'activia', 'yoplait', 'dannon', 'halo', 'enlightened', 'rebel', 'nespresso', 'keurig', 'prime', 'bodyarmor',
  'powerade', 'pedialyte', 'liquid', 'ghost', 'alani', 'reign', 'rockstar', 'michelob', 'modelo', 'corona', 'truly', 'seltzer', 'soju', 'sake', 'kahlua', 'aperol',
  'popeyes', 'wendys', 'arbys', 'chilis', 'culvers', 'zaxbys', 'wingstop', 'jollibee', 'qdoba', 'sweetgreen', 'cava', 'shake', 'shack', 'whataburger', 'raising', 'canes',
  'birria', 'tikka', 'masala', 'vindaloo', 'korma', 'biryani', 'paneer', 'naan', 'gyro', 'tzatziki', 'kimchi', 'bulgogi', 'bibimbap', 'pho', 'banh', 'ramen', 'udon',
  'soba', 'tempeh', 'edamame', 'miso', 'tahini', 'harissa', 'chimichurri', 'elote', 'pozole', 'tamale', 'tamales', 'empanada', 'empanadas', 'arepa', 'pupusa', 'churro'];

let vocabCache = null;
function tableVocab() {
  if (!vocabCache) {
    vocabCache = new Map(EXTRA_WORDS.map((w) => [w, 50]));
    for (const ws of basics().words) for (const w of ws) vocabCache.set(w, (vocabCache.get(w) || 0) + 1);
    if (big) for (const ws of big.words) for (const w of ws) vocabCache.set(w, (vocabCache.get(w) || 0) + 1);
  }
  return vocabCache;
}

/**
 * The query with typos fixed against the common-foods table, or null when
 * every typed word is known there or nothing close was found.
 * Only used when the words as typed match no food in full.
 */
export function correctedQuery(query) {
  const q = queryTokens(query);
  if (!q.length || genericCore(q, 1, true).length) return null;
  const fixed = fixSpelling(q, tableVocab());
  return fixed ? fixed.join(' ') : null;
}

/**
 * Generic foods matching the query (empty until the table has loaded). When
 * the words as typed match no food in full, a typo is fixed first
 * ("bananna" -> banana); add.js shows the fixed words.
 */
// Whole-query shortcuts: what people type when the table names the food another way ("polenta" is cornmeal,
// "scallions" are spring onions). The table's name is searched first, then the words as typed.
export const STAPLE_NAMES = {
  'yoghurt': 'yogurt', 'porridge': 'oatmeal', 'oat meal': 'oatmeal',
  'turkey mince': 'turkey', 'beef mince': 'ground beef',
  'crisps': 'chips',
  'carob powder': 'carob flour', 'cacao powder': 'cocoa powder', 'raw cacao powder': 'cocoa powder',
  'almond meal': 'flour almond', 'polenta': 'cornmeal',
  'garbanzo beans': 'chickpeas', 'garbanzos': 'chickpeas',
  'confectioners sugar': 'sugars powdered', 'icing sugar': 'sugars powdered', 'powdered sugar': 'sugars powdered',
  'corn starch': 'cornstarch', 'baking powder': 'leavening agents baking powder',
  'scallions': 'onions spring', 'green onions': 'onions spring',
  'courgette': 'zucchini', 'aubergine': 'eggplant', 'coriander leaves': 'cilantro',
  'alani': 'energy drink', 'bang': 'energy drink', 'celsius': 'energy drink', 'reign': 'energy drink',
  'ghost': 'energy drink', 'gfuel': 'energy drink', 'g fuel': 'energy drink', 'c4': 'energy drink',
  'redbull': 'energy drink', 'prime': 'energy drink', 'prime energy': 'energy drink',
  'michelob': 'beer', 'modelo': 'beer', 'mikes': 'hard lemonade', "mike's": 'hard lemonade',
  'oatly': 'oat milk', 'fage': 'greek yogurt', 'oikos': 'greek yogurt', 'siggi': 'greek yogurt',
  'siggis': 'greek yogurt', 'chobani': 'greek yogurt', 'yoplait': 'greek yogurt',
  'babybel': 'cheese', 'laughing cow': 'cheese', 'laughing': 'cheese',
  'havarti': 'cheese', 'pepperjack': 'cheese', 'pepper jack': 'cheese',
  'halo': 'ice cream', 'halo top': 'ice cream', 'magnum': 'ice cream', 'talenti': 'ice cream',
  'yasso': 'greek yogurt', 'dijon': 'mustard', 'dijon mustard': 'mustard',
  'zoodles': 'zucchini', 'jasmine': 'rice', 'jasmine rice': 'rice',
  'mct': 'coconut oil', 'mct oil': 'coconut oil',
  'nuun': 'electrolyte solution', 'lmnt': 'electrolyte solution', 'liquid iv': 'electrolyte solution',
  'truvia': 'zero calorie sweetener', 'erythritol': 'zero calorie sweetener', 'splenda': 'zero calorie sweetener',
  'stevia': 'zero calorie sweetener', 'monk fruit': 'zero calorie sweetener', 'sugar substitute': 'zero calorie sweetener',
  'pastor': 'tacos', 'asada': 'tacos', 'barbacoa': 'tacos', 'birria': 'tacos',
  'tacos al pastor': 'tacos', 'tikka': 'chicken tikka masala', 'masala': 'chicken tikka masala',
  'nigiri': 'sashimi', 'mignon': 'filet mignon', 'filet': 'filet mignon',
  'orzo': 'pasta cooked', 'linguine': 'pasta cooked', 'baguette': 'bread', 'ciabatta': 'bread',
  'lavash': 'pita bread', 'pita': 'pita bread',
  'eyed': 'black eyed peas', 'eyed peas': 'black eyed peas',
  'built': 'protein bar', 'built bar': 'protein bar', 'killer': 'bread whole wheat',
  'smartfood': 'popcorn', 'pirates booty': 'popcorn', 'pirate booty': 'popcorn', 'skinnypop': 'popcorn',
  'spaghettios': 'canned pasta', 'spaghetti os': 'canned pasta',
  'soylent': 'protein shake', 'orgain': 'protein shake', 'owyn': 'protein shake',
  'footlong': 'turkey sandwich', 'everything': 'bagel', 'everything bagel': 'bagel',
  'lactaid': 'milk', 'mio': 'water', 'croix': 'water', 'la croix': 'water',
  'ghost pepper': 'chili', 'nutter': 'peanut butter cookies', 'nutter butter': 'peanut butter cookies',
  'benefiber': 'psyllium husk', 'beyond': 'veggie burger', 'beyond meat': 'veggie burger',
  'morningstar': 'veggie burger', 'biltong': 'beef jerky', 'dole': 'pineapple',
  'jello': 'gelatin dessert', 'pirates': 'popcorn', 'booty': 'popcorn',
  'twinkie': 'snack cake', 'mass gainer': 'protein shake',
};

export function stapleName(query) {
  return STAPLE_NAMES[tokenize(query).join(' ')] || null;
}

/** The user's own spelling outranks the spell-checker: exact-token hits come first, corrected-query hits fill
 *  after them (Daniel, 2026-12-21: "husk" was rewritten to "hush" and buried the real food). When nothing was
 *  corrected, or the typed words hit nothing, this reads exactly as before. */
export function preferTyped(typed, corrected, limit = 25) {
  const seen = new Set(typed.map((f) => f.id));
  return [...typed, ...corrected.filter((f) => !seen.has(f.id))].slice(0, limit);
}
/** Junk twins read first: when a query matches both a basic and its junk twin
 *  ("chicken wing", "oreos"), the twin leads so the picker sees the restaurant
 *  version beside the plain one and picks whichever applies. An exact name
 *  ("whey protein") keeps the plain food first — the user already knows it. */
export function junkFirst(foods, qwords = []) {
  const q = qwords || [];
  // The query is the food's plain name, singular or plural: "egg" names "Eggs, whole".
  const named = (f) => { const w = plainNameOf(f).split(" ").filter(Boolean); return w.length === q.length && w.every((x, k) => sameWord(x, q[k])); };
  const out = [...(foods || [])];
  const pos = () => { const m = new Map(); out.forEach((f, i) => { if (f?.id && !m.has(f.id)) m.set(f.id, i); }); return m; };
  let at = pos(), moved = true;
  while (moved) {
    moved = false;
    for (let i = 0; i < out.length; i++) {
      const f = out[i];
      if (!f?.junk || !f.basicId) continue;
      const b = at.get(f.basicId);
      if (b != null && b < i && (!named(out[b]) || named(f))) {
        out.splice(i, 1);
        out.splice(b, 0, f);
        at = pos();
        moved = true;
        break;
      }
    }
  }
  return out;
}
/** A twin never travels alone: when only the junk version matched ("oreos"),
 *  its plain basic rides along right behind it, so the picker always sees both. */
export function completePairs(foods) {
  const t = basics();
  const idAt = t.fields.indexOf('id');
  const out = [...(foods || [])];
  const have = new Set(out.map(f => f.id));
  for (let i = 0; i < out.length; i++) {
    const f = out[i];
    if (!f?.junk || !f.basicId || have.has(f.basicId)) continue;
    const row = t.foods.find(r => r[idAt] === f.basicId);
    if (!row) continue;
    out.splice(i + 1, 0, { ...toFood(row, t.fields), ...(f.partial ? { partial: true } : {}) });
    have.add(f.basicId);
    i++;
  }
  return out;
}

/**
 * The foods for a query, best first, with what the search had to do to find them:
 *   { foods, corrected, partial }
 * `corrected` is the query with a typo fixed ("bananna" -> "banana") when the words as typed named no food; `partial`
 * is true when no food holds every word, and the foods offered each answer part of it ("bagel with cream cheese").
 * The basics answer at once; the big table joins in once loadGeneric has brought it in.
 */
export function searchFull(query, limit = 25) {
  basics();
  const q = queryTokens(query);
  if (!q.length) return { foods: [], corrected: null, partial: false };
  const pool = Math.min(Math.max(limit * 3, 40), 100);
  const staple = stapleName(query);
  const fixed = correctedQuery(query);
  const found = fixed ? preferTyped(genericCore(q, pool, true), genericCore(queryTokens(fixed), pool), pool) : genericCore(q, pool);
  const qw = fixed ? queryTokens(fixed) : q; // the twin rule compares against the corrected words, not the typo
  const first = staple ? genericCore(queryTokens(staple), 6, true) : [];
  const seen = new Set(first.map((f) => f.id));
  const paired = completePairs(consolidateFoods([...first, ...found.filter((f) => !seen.has(f.id))]));
  // A list of part matches keeps its own order: no food there is the one the words name, so no twin leads it.
  const foods = (paired.length && paired.every((f) => f.partial) ? paired : junkFirst(paired, qw)).slice(0, limit);
  const partial = foods.length > 0 && foods.every((f) => f.partial);
  return { foods, corrected: fixed && foods.some((f) => !f.partial) ? fixed : null, partial };
}
/** The foods for a query, best first (see searchFull). */
export function searchGeneric(query, limit = 25) {
  return searchFull(query, limit).foods;
}

// A food's first two phrases are its own names (foods-simple.mjs foodPhrases); the rest are what people call it.
const NAME_PHRASES = 2;
// How many foods of the big table that lead with the query go ahead of a basic only an alias named: "quinoa" finds
// quinoa before the rice it was filed under, and "kfc" still shows plain fried chicken right after the first KFC rows.
const BIG_LEAD = 3;
const PARTIAL_LIMIT = 12;
/** The query is one of the food's aliases, word for word in any order: "kfc" and "apple juice" are; "banana" is not
 *  "banana split", and "ham" is not "hamburger". */
const aliasWhole = (aliases, q) => aliases.some((p) => {
  const words = p.filter((x) => !STOP_WORDS.has(x));
  return words.length === q.length && q.every((w) => words.some((x) => sameWord(x, w)));
});
/** How squarely a big-table name is the query: its lead segment ("Quinoa" of "Quinoa, cooked"), or the whole name. */
function bigNameBonus(name, words, q) {
  const whole = (list) => list.length === q.length && q.every((w) => list.some((x) => sameWord(x, w)));
  if (whole(words)) return 8;
  return whole(tokenize(String(name).split(',')[0])) ? 4 : 0;
}

/** Foods of the big table that hold some of the query's words, each word weighted by how few foods have it. */
function bigPartials(q) {
  if (!big || q.length < 2) return [];
  const words = q.slice(0, 12), df = words.map(() => 0), held = [];
  for (let j = 0; j < big.words.length; j++) {
    const ws = big.words[j];
    let mask = 0;
    words.forEach((w, k) => { if (ws.some((x) => sameWord(x, w))) { mask |= 1 << k; df[k] += 1; } });
    if (mask) held.push([j, mask]);
  }
  const n = big.foods.length, out = [];
  for (const [j, mask] of held) {
    let s = 0;
    const key = [];
    words.forEach((w, k) => { if (mask & (1 << k)) { key.push(w); s += 10 + 6 * Math.log10(n / Math.max(1, df[k])); } });
    s -= (words.length - key.length) * 15 + Math.min(12, big.words[j].length) * 0.6;
    if (big.common >= 0 && big.foods[j][big.common]) s += 8;
    out.push([s, toBigFood(big.foods[j], big.fields), key.join(' ')]);
  }
  return out;
}

/**
 * How a basic answers the query:
 *   exact  the query is its name ("eggs" for "Eggs, whole", "whole milk" for "Milk, whole")
 *   lead   its name holds every word, at least one of them in the plain name ("chicken" for "Chicken breast, cooked")
 *   alias  the query is one of the other things people call it, whole ("oreos", "kfc")
 *   qual   the words sit only in the name's qualifier ("nacho" of "Cheese, processed (American, nacho)")
 *   inner  the words sit inside a longer phrase ("fettuccine" of "fettuccine alfredo")
 */
function basicTier(food, phrases, q) {
  const [plain = [], full = []] = phrases;
  if (plain.length === q.length && plain.every((x, k) => sameWord(x, q[k]))) return 'exact';
  const fullWords = full.filter((x) => !STOP_WORDS.has(x));
  if (full.length > plain.length && fullWords.length === q.length && q.every((w) => fullWords.some((x) => sameWord(x, w)))) return 'exact';
  const named = phraseScore(food, q, phrases.slice(0, NAME_PHRASES)) > 0;
  if (named && q.some((w) => plain.some((x) => sameWord(x, w) || x.startsWith(w)))) return 'lead';
  if (aliasWhole(phrases.slice(NAME_PHRASES), q)) return 'alias';
  return named ? 'qual' : 'inner';
}
// Words that mark a dry or undiluted form. A row with one of them the query did not ask for ranks under the food as
// eaten: "lemonade" is the drink before its frozen concentrate, "sweet tea" before the instant powder.
const DRY_FORM = new Set(['powder', 'powdered', 'dry', 'mix', 'concentrate', 'concentrated', 'undiluted', 'dehydrated', 'unprepared', 'condensed', 'instant']);
const DRY_COST = 6;

/**
 * Foods for the query words, best first:
 *   1. the basics the query names outright;
 *   2. foods of the big table whose whole name is the query, and its everyday foods that hold every word;
 *   3. the basics whose name holds the words;
 *   4. the first few foods of the big table that lead with the words;
 *   5. the basics the query is another name for, then those with the words in a qualifier;
 *   6. the rest of the big table.
 * A basic that holds the words only inside a longer phrase answers when nothing else does. When nothing holds every
 * word and `strictOnly` is off, the foods that answer part of the query come back instead, each marked `partial`.
 */
function genericCore(q, limit, strictOnly = false) {
  const t = basics();
  const tiers = { exact: [], lead: [], alias: [], qual: [], inner: [] }, all = [], loose = [];
  const nameAt = t.fields.indexOf('name');
  for (let i = 0; i < t.foods.length; i++) {
    const food = { name: t.foods[i][nameAt] }, phrases = t.phrases[i];
    // A basic answers when one of its names or phrases holds every query word (foods-simple.mjs phraseScore).
    let s = phraseScore(food, q, phrases);
    if (s > 0) {
      // Between two foods the query names equally, the plain one leads; junkFirst then places a twin beside its basic.
      const rank = t.common >= 0 ? t.foods[i][t.common] : 0;
      if (rank) s += 8 + Math.min(rank, 1000) / 1000;
      all.push([s, i]);
      tiers[basicTier(food, phrases, q)].push([s, i]);
      continue;
    }
    if (strictOnly) continue;
    const m = partHit(food, q, phrases);
    if (m) loose.push([m.score, i, m.key]);
  }
  const byScore = (a, b) => b[0] - a[0];
  const basic = ([, i]) => toFood(t.foods[i], t.fields);
  if (!big) {
    // The basics alone (the big table has not arrived): best phrase first, as one list.
    all.sort(byScore);
    if (all.length || strictOnly) return all.slice(0, limit).map(basic);
    return spreadLoose(loose).slice(0, PARTIAL_LIMIT).map((x) => ({ ...toFood(t.foods[x[1]], t.fields), partial: true }));
  }
  const wide = [];
  const asked = q.some((w) => DRY_FORM.has(w));
  for (let j = 0; j < big.foods.length; j++) {
    let s = scoreName(big.words[j], q);
    if (!(s > 0)) continue;
    // Everyday foods first; among them, the more basic form (a higher rank in the curation list) wins a tie.
    const rank = big.common >= 0 ? big.foods[j][big.common] : 0;
    if (rank) s += 8 + Math.min(rank, 1000) / 1000;
    // A slight preference for the better-measured datasets (SR Legacy > Foundation > survey).
    if (big.idAt >= 0) s += datasetTier(`usda:${big.foods[j][big.idAt]}`).rank * 0.4;
    const bonus = bigNameBonus(big.foods[j][big.nameAt], big.words[j], q);
    s += bonus;
    if (!asked && big.words[j].some((w) => DRY_FORM.has(w))) s -= DRY_COST;
    // 3: its whole name is the query; 2: an everyday food that holds every word whole ("peas" for "Green peas,
    // cooked"); 1: its name leads with the query ("Quinoa, puffed"); 0: the rest.
    const everyday = rank && q.every((w) => big.words[j].some((x) => sameWord(x, w)));
    wide.push([s, j, bonus === 8 ? 3 : everyday ? 2 : bonus > 0 ? 1 : 0]);
  }
  for (const list of Object.values(tiers)) list.sort(byScore);
  wide.sort(byScore);
  const { exact, lead, alias, qual, inner } = tiers;
  const whole = exact.length + lead.length + alias.length + qual.length;
  if (whole || wide.length) {
    const wideFood = ([, j]) => toBigFood(big.foods[j], big.fields);
    const squarely = [...wide.filter((x) => x[2] === 3), ...wide.filter((x) => x[2] === 2)].slice(0, BIG_LEAD);
    const led = wide.filter((x) => x[2] === 1).slice(0, BIG_LEAD);
    const placed = new Set([...squarely, ...led].map((x) => x[1]));
    const rest = wide.filter((x) => !placed.has(x[1])).slice(0, Math.max(0, limit - whole - placed.size));
    return [...exact.map(basic), ...squarely.map(wideFood), ...lead.map(basic), ...led.map(wideFood), ...alias.map(basic), ...qual.map(basic), ...rest.map(wideFood)].slice(0, limit);
  }
  if (inner.length || strictOnly) return inner.slice(0, limit).map(basic);
  const parts = [...loose.map(([s, i, key]) => [s, toFood(t.foods[i], t.fields), key]), ...bigPartials(q)];
  return spreadLoose(parts).slice(0, PARTIAL_LIMIT).map((x) => ({ ...x[1], partial: true }));
}

/** Generic foods by their exact names, basics first (for the planner's everyday fallbacks). */
export function genericByNames(names) {
  const t = basics();
  const nameAt = t.fields.indexOf('name');
  const want = new Set(names);
  const out = [];
  for (const row of t.foods) if (want.has(row[nameAt])) out.push(toFood(row, t.fields));
  if (big) for (const row of big.foods) if (want.has(row[big.nameAt])) out.push(toBigFood(row, big.fields));
  return out.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name));
}

/** True once the big table is in: until then a search covers the basics only. */
export function genericLoaded() {
  return !!big;
}
/** True when the last try to load the big table failed. */
export function genericFailed() {
  return bigFailed && !big;
}
/** How many foods a search covers right now. */
export function foodCount() {
  return basics().foods.length + (big ? big.foods.length : 0);
}

/** The user's own foods matching the query: custom foods and recipes first, then recently logged. */
export function searchMine(state, recents, query, limit = 20) {
  const favorites = new Set(state.foods.favorites);
  const rows = [];
  for (const f of state.foods.custom) rows.push([`${f.name} ${f.brand}`, f, favorites.has(f.id) ? 6 : 3, f.name]);
  for (const f of state.foods.recipes) rows.push([f.name, f, 4]);
  const have = new Set(rows.map((r) => r[1].id));
  for (const r of recents) {
    if (r.foodId && have.has(r.foodId)) continue;
    rows.push([`${r.name} ${r.brand}`, recentToFood(r), 2, r.name]);
  }
  return searchRows(rows, query, limit);
}

/** A recently logged entry as a Food, remembering the amount last used. */
export function recentToFood(r) {
  return {
    id: r.foodId || null, name: r.name, brand: r.brand || '', source: r.source || (/^usda:/.test(r.foodId || '') ? 'usda' : /^fdc:/.test(r.foodId || '') ? 'fdc' : /^menu:/.test(r.foodId || '') ? 'menu' : 'recent'), per100: r.per100,
    portions: r.portionLabel && r.qty ? [{ label: r.portionLabel, grams: Math.round((r.grams / r.qty) * 10) / 10 }] : [],
    liquid: false, ingredients: '', categories: '', lastGrams: r.grams, lastQty: r.qty || null, lastPortion: r.portionLabel || null, lastMeal: r.meal,
  };
}

/** How often and how recently each food was logged: Map of "id:<foodId>" or "name:<name>" to { last, count }, where
 *  `last` is the latest date (YYYY-MM-DD) and `count` the number of log rows. Entries without a foodId count by name. */
export function usageOf(log) {
  const use = new Map();
  const add = (key, date) => {
    const u = use.get(key) || { last: '', count: 0 };
    u.count += 1;
    if (date > u.last) u.last = date;
    use.set(key, u);
  };
  for (const [date, rows] of Object.entries(log || {})) {
    for (const e of rows || []) {
      if (!e) continue;
      if (e.foodId != null && e.foodId !== '') add(`id:${e.foodId}`, date);
      else if (e.name) add(`name:${String(e.name).trim().toLowerCase()}`, date);
    }
  }
  return use;
}

/** Foods the player has logged before move to the top of a search: most recently used first, then most used. Every
 *  other food keeps its place. Part matches (`partial`) never move, since they answer only some of the query's words. */
export function usedFirst(foods, log) {
  const use = usageOf(log);
  if (!use.size) return foods;
  const usageFor = f => (f.id != null ? use.get(`id:${f.id}`) : null) || use.get(`name:${String(f.name || '').trim().toLowerCase()}`) || null;
  const used = [], rest = [];
  foods.forEach((f, i) => {
    const u = f.partial ? null : usageFor(f);
    if (u) used.push({ f, i, u }); else rest.push(f);
  });
  used.sort((a, b) => (b.u.last > a.u.last ? 1 : b.u.last < a.u.last ? -1 : (b.u.count - a.u.count) || (a.i - b.i)));
  return [...used.map(x => x.f), ...rest];
}

/** Merge result lists, dropping repeats of the same food (by id, else by name + brand + kcal). */
export function mergeResults(...lists) {
  const seen = new Set();
  const out = [];
  for (const list of lists) {
    for (const f of list || []) {
      const key = f.id || `${f.name.toLowerCase()}|${(f.brand || '').toLowerCase()}|${f.per100.kcal}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(f);
    }
  }
  return out;
}
