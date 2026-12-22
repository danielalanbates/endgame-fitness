// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// The hero's progress that workouts alone cannot rebuild: quest XP, talents, season rewards, titles. It travels in the account save
// (`players[0].port.progress`) and merges by "the most anyone has", so two devices settle on the same hero and nothing is paid twice.
import * as G from "./game-rules.mjs";

const isObj = v => !!v && typeof v === "object" && !Array.isArray(v);
const count = (v, max) => (Number.isSafeInteger(v) && v >= 0 ? Math.min(v, max) : 0);
const MAX_XP = 1e8;
/** { key: whole number } with safe keys only. */
const numbers = (o, max, keep = 200) => Object.fromEntries(Object.entries(isObj(o) ? o : {}).filter(([k, v]) => /^[\w.:-]{1,60}$/.test(k) && Number.isFinite(v) && v >= 0).slice(0, keep).map(([k, v]) => [k, Math.min(v, max)]));
const words = (list, keep) => [...new Set((Array.isArray(list) ? list : []).filter(x => typeof x === "string" && x.length > 0 && x.length <= 60 && !/[<>"&]/.test(x)))].slice(0, keep);
const day = d => (typeof d === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : null);

/** Any object into a safe progress block, or null. Everything is bounded: it can come from another device or an edited file. */
export function cleanProgress(raw) {
  if (!isObj(raw)) return null;
  const ranks = Object.fromEntries(Object.entries(isObj(raw.talentRanks) ? raw.talentRanks : {}).map(([id, n]) => [id, Math.min(count(n, 50), G.nodeById(id)?.max_rank || 0)]).filter(([, n]) => n > 0));
  const claims = Object.fromEntries(Object.entries(isObj(raw.seasonClaims) ? raw.seasonClaims : {}).filter(([k, v]) => /^s[1-9]\d{0,3}$/.test(k) && Array.isArray(v))
    .map(([k, v]) => [k, [...new Set(v.filter(n => Number.isInteger(n) && n >= 1 && n <= G.TIER_COUNT))].sort((a, b) => a - b)]));
  const st = isObj(raw.streak) ? raw.streak : {};
  return {
    xp: count(raw.xp, MAX_XP), talentPoints: count(raw.talentPoints, 5000), talentRanks: ranks, talentsAt: count(raw.talentsAt, 1e14), seasonXP: numbers(raw.seasonXP, MAX_XP), seasonClaims: claims,
    dailiesDone: count(raw.dailiesDone, 100000), cosmetics: words(raw.cosmetics, 200), titles: words(raw.titles, 300), achievements: numbers(raw.achievements, 1e14, 400), lifetimeRanks: numbers(raw.lifetimeRanks, 10),
    goalBests: numbers(raw.goalBests, 1e6), socialXpCredited: count(raw.socialXpCredited, MAX_XP), weeklyPaid: words(raw.weeklyPaid, 60),
    streak: { lastDate: day(st.lastDate), current: count(st.current, 20000), longest: count(st.longest, 20000), freezes: count(st.freezes, G.MAX_STREAK_FREEZES) },
  };
}
export const progressOf = g => cleanProgress(g);
const earned = p => p.talentPoints + G.pointsSpent(p.talentRanks);
const most = (a = {}, b = {}) => Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(k => [k, Math.max(a[k] || 0, b[k] || 0)]));

/** Folds a saved progress block into game `g`. Returns true when something on this device changed. */
export function mergeProgress(g, raw) {
  const p = cleanProgress(raw);
  if (!p) return false;
  const here = progressOf(g), before = JSON.stringify(here);
  const points = Math.max(earned(here), earned(p));
  if (p.xp > here.xp) { g.xp = p.xp; g.socialXpCredited = p.socialXpCredited; }
  g.level = G.levelForXP(g.xp || 0);
  // Talents: the newest set of choices wins, and the points are whatever is left of the most points earned on any device.
  const ranks = p.talentsAt > here.talentsAt || (p.talentsAt === here.talentsAt && G.pointsSpent(p.talentRanks) > G.pointsSpent(here.talentRanks)) ? p : here;
  if (G.pointsSpent(ranks.talentRanks) <= points) { g.talentRanks = { ...ranks.talentRanks }; g.talentsAt = ranks.talentsAt || undefined; }
  g.talentPoints = Math.max(0, points - G.pointsSpent(g.talentRanks));
  g.seasonXP = most(here.seasonXP, p.seasonXP);
  g.seasonClaims = Object.fromEntries([...new Set([...Object.keys(here.seasonClaims), ...Object.keys(p.seasonClaims)])].map(k => [k, [...new Set([...(here.seasonClaims[k] || []), ...(p.seasonClaims[k] || [])])].sort((a, b) => a - b)]));
  g.dailiesDone = Math.max(here.dailiesDone, p.dailiesDone);
  g.cosmetics = [...new Set([...(g.cosmetics || []), ...p.cosmetics])]; g.titles = [...new Set([...(g.titles || []), ...p.titles])];
  g.achievements = { ...p.achievements, ...g.achievements }; g.lifetimeRanks = most(here.lifetimeRanks, p.lifetimeRanks); g.goalBests = most(here.goalBests, p.goalBests);
  g.weeklyPaid = [...new Set([...here.weeklyPaid, ...p.weeklyPaid])].slice(-60);
  const a = here.streak, b = p.streak;
  if (b.lastDate && (!a.lastDate || b.lastDate > a.lastDate || (b.lastDate === a.lastDate && b.current > a.current))) g.streak = { ...g.streak, ...b, longest: Math.max(a.longest, b.longest) };
  else g.streak = { ...g.streak, longest: Math.max(a.longest, b.longest) };
  return JSON.stringify(progressOf(g)) !== before;
}
/** Does this device have progress the account copy lacks? (then a save is due) */
export function progressAhead(g, raw) {
  const p = cleanProgress(raw) || cleanProgress({}), h = progressOf(g);
  return h.xp > p.xp || h.talentsAt > p.talentsAt || h.dailiesDone > p.dailiesDone || h.cosmetics.length > p.cosmetics.length || Object.entries(h.seasonClaims).some(([k, v]) => v.length > (p.seasonClaims[k] || []).length);
}
