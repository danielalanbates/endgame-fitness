// game-rules.mjs — web port of GameRules.swift (pure, deterministic).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
export { applySessionDay, effectiveStreak, MAX_STREAK_FREEZES, localDayKey, daysBetween } from "./streaks.mjs";
export { TALENT_TREE, validateSpend, applyTalentEffects, streakShieldDays, bonusTalentPoints, pointsSpent, pointsSpentInBranch, nodeById } from "./talents.mjs";
export { seasonAt, seasonNumberAt, seasonDefinition, xpRequiredForTier, tierForXp, rewardFor, tiersFor, SEASON_ONE_START, TIER_COUNT } from "./seasons.mjs";

const DAY = 86400;
export const dayKey = t => new Date(t * 1000).toISOString().slice(0, 10);
export function weekKey(t) {
  const d = new Date(Math.floor(t / DAY) * DAY * 1000);
  const wd = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - wd + 3);
  const year = d.getUTCFullYear();
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const week = 1 + Math.round(((d - jan4) / 86400000 - 3 + ((jan4.getUTCDay() + 6) % 7)) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}
export const dayEnd = t => (Math.floor(t / DAY) + 1) * DAY;
export const WEEK_SECS = 7 * DAY, MONDAY_EPOCH = 345600;
export const weekStart = t => MONDAY_EPOCH + Math.floor((t - MONDAY_EPOCH) / WEEK_SECS) * WEEK_SECS;
export const weekEnd = t => weekStart(t) + WEEK_SECS;
export const weekIndex = t => (weekStart(t) - MONDAY_EPOCH) / WEEK_SECS;

export function xpForLevel(level) {
  if (level <= 1) return 0;
  const n = level - 1;
  return Math.round(100 * n + 15 * n * n + 0.9 * n * n * n);
}
export function levelForXP(xp) { let l = 1; while (l < 200 && xp >= xpForLevel(l + 1)) l++; return l; }

const RANKS = [[100, "Endgame"], [80, "Ascendant"], [60, "Champion"], [45, "Warbringer"], [30, "Vanguard"], [20, "Ironbound"], [10, "Iron Disciple"], [5, "Apprentice"], [1, "Initiate"]];
export const rankBand = level => RANKS.find(([l]) => level >= l)[1];
export const RANK_TITLE_LEVELS = [1, 5, 10, 20, 30, 45, 60, 80, 100];

/** GameRules.xpForWorkout */
export function xpForWorkout(volume, reps, durationSecs) {
  if (reps <= 0 && durationSecs < 300) return 0;
  const raw = Math.round(Math.pow(Math.max(0, volume), 0.8) * 0.35 + reps * 0.5 + Math.min(durationSecs / 60, 120) * 1.5);
  return Math.max(10, raw);
}
/** Marginal set XP for pop-ups. */
export function setXPEstimate(volBefore, repsBefore, weight, reps) {
  const f = (v, r) => Math.pow(Math.max(0, v), 0.8) * 0.35 + r * 0.5;
  return Math.max(1, Math.round(f(volBefore + weight * reps, repsBefore + reps) - f(volBefore, repsBefore)));
}

/** GameRules.evaluate — plausibility. session: {performedAt, durationSecs, exercises:[{key,name,category,sets:[{reps,weight}]}]} */
export function evaluate(s, now) {
  const reasons = new Set();
  const performedAt = s.performedAt > 0 ? s.performedAt : now;
  if (performedAt > now + 600) reasons.add("performed_at_future");
  if (performedAt < 1577836800) reasons.add("performed_at_too_old");
  const duration = Math.max(0, s.durationSecs || 0);
  if (duration > 6 * 3600) reasons.add("duration_cap");
  const raw = s.exercises || [];
  if (raw.length > 60) reasons.add("exercise_cap");
  let volume = 0, reps = 0;
  // Mac: first 120 exercises, first 80 sets each; exercises with no counted sets are kept (they still vote for hero class).
  const exercises = raw.slice(0, 120).filter(e => e.key || e.name).map(e => {
    if ((e.sets || []).length > 40) reasons.add("set_cap");
    const sets = (e.sets || []).slice(0, 80).filter(x => x.reps >= 1).map(x => {
      if (x.reps > 100) reasons.add("reps_cap");
      if (x.weight < 0 || x.weight > 1500) reasons.add("weight_cap");
      volume += x.reps * Math.max(0, x.weight); reps += x.reps;
      return { reps: x.reps, weight: x.weight };
    });
    return { ...e, sets };
  });
  volume = Math.round(volume * 100) / 100;
  if (volume > 250000) reasons.add("volume_cap");
  if (reps > 5000) reasons.add("reps_total_cap");
  return { performedAt, durationSecs: duration, exercises, volume, reps, flagged: reasons.size > 0, reasons: [...reasons] };
}

export const e1rm = (w, r) => Math.round(w * (1 + r / 30));
/** GameRules.detectPRs — best weight per rep count per exercise, then compared with records
 *  {key:{reps:best}} (mutated). First log of an exercise is the baseline. Returns PR count. */
export function detectPRs(exercises, records) {
  const order = [], bestByKey = new Map();
  for (const e of exercises) for (const s of e.sets) {
    if (!(s.weight > 0 && s.reps >= 1 && s.reps <= 100)) continue;
    if (!bestByKey.has(e.key)) { bestByKey.set(e.key, new Map()); order.push(e.key); }
    const m = bestByKey.get(e.key);
    if ((m.get(s.reps) ?? -1) < s.weight) m.set(s.reps, s.weight);
  }
  let prs = 0;
  for (const key of order) {
    const best = bestByKey.get(key);
    const known = records[key] || {};
    if (!Object.keys(known).length) { for (const [r, w] of best) known[r] = w; records[key] = known; continue; }
    let bestE = 0;
    for (const [r, w] of Object.entries(known)) bestE = Math.max(bestE, e1rm(w, Number(r) || 0));
    for (const [r, w] of [...best].sort((a, b) => a[0] - b[0])) {
      const old = known[r];
      if (old != null) { if (w > old) { prs++; known[r] = w; } }
      else { known[r] = w; if (e1rm(w, r) > bestE) prs++; }
    }
    records[key] = known;
  }
  return prs;
}

// ---- Quests ----
export const DAILY_QUESTS = [
  { key: "log_workout", title: "Show Up", desc: "Log a workout today", metric: "workouts", target: 1, xp: 40 },
  { key: "volume_5k", title: "Move Iron", desc: "Move 5,000 lb of total volume", metric: "volume", target: 5000, xp: 60 },
  { key: "reps_100", title: "Century", desc: "Complete 100 reps", metric: "reps", target: 100, xp: 50 },
  { key: "minutes_30", title: "Half Hour Hero", desc: "Train for 30 minutes", metric: "minutes", target: 30, xp: 45 },
  { key: "react_friend", title: "Hype Squad", desc: "React to a household member's activity", metric: "reactions", target: 1, xp: 20 },
  { key: "volume_10k", title: "Heavy Day", desc: "Move 10,000 lb of total volume", metric: "volume", target: 10000, xp: 90 },
];
export const WEEKLY_QUESTS = [
  { key: "workouts_3", title: "Consistency", desc: "Train 3 times this week", metric: "workouts", target: 3, xp: 150 },
  { key: "workouts_5", title: "Grinder", desc: "Train 5 times this week", metric: "workouts", target: 5, xp: 250 },
  { key: "volume_25k", title: "Ton Lifter", desc: "Move 25,000 lb this week", metric: "volume", target: 25000, xp: 200 },
  { key: "set_pr", title: "New Heights", desc: "Set a personal record", metric: "prs", target: 1, xp: 175 },
  { key: "reps_500", title: "Volume Dealer", desc: "Complete 500 reps this week", metric: "reps", target: 500, xp: 180 },
  { key: "add_friend", title: "Party Up", desc: "Add a player to your household", metric: "friends", target: 1, xp: 100 },
];
export function hash32(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h >>> 0;
}
export function pickDeterministic(catalog, count, seed) {
  const idx = catalog.map((_, i) => i);
  let st = hash32(seed) || 1;
  const next = () => { st ^= st << 13; st >>>= 0; st ^= st >>> 17; st ^= st << 5; st >>>= 0; return st; };
  for (let i = idx.length - 1; i > 0; i--) { const j = next() % (i + 1); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx.slice(0, Math.min(count, catalog.length)).map(i => catalog[i]);
}
export function board(userID, t) {
  const dk = dayKey(t), wk = weekKey(t);
  return [
    ...pickDeterministic(DAILY_QUESTS, 3, `${userID}|daily|${dk}`).map(def => ({ def, kind: "daily", period: dk, id: `${userID}:daily:${dk}:${def.key}`, expiresAt: dayEnd(t) })),
    ...pickDeterministic(WEEKLY_QUESTS, 2, `${userID}|weekly|${wk}`).map(def => ({ def, kind: "weekly", period: wk, id: `${userID}:weekly:${wk}:${def.key}`, expiresAt: weekEnd(t) })),
  ];
}

// ---- Achievements ----
export const ACHIEVEMENTS = [
  ["first_workout", "First Blood", "Complete your first workout", "common", 50, s => s.totalWorkouts >= 1],
  ["workouts_10", "Regular", "Complete 10 workouts", "common", 100, s => s.totalWorkouts >= 10],
  ["workouts_50", "Dedicated", "Complete 50 workouts", "rare", 250, s => s.totalWorkouts >= 50],
  ["workouts_100", "Century Club", "Complete 100 workouts", "epic", 500, s => s.totalWorkouts >= 100],
  ["streak_7", "One Week Strong", "Train 7 days in a row", "rare", 200, s => s.longestStreak >= 7],
  ["streak_30", "Iron Will", "Train 30 days in a row", "legendary", 750, s => s.longestStreak >= 30],
  ["volume_100k", "Volume King", "Move 100,000 lb lifetime", "epic", 400, s => s.totalVolume >= 100000],
  ["level_10", "Iron Disciple", "Reach level 10", "common", 100, s => s.level >= 10],
  ["level_25", "Ironbound", "Reach level 25", "rare", 300, s => s.level >= 25],
  ["level_50", "Legend", "Reach level 50", "legendary", 1000, s => s.level >= 50],
  ["first_friend", "Party of Two", "Share this device with another player", "common", 50, s => s.friendCount >= 1],
  ["guild_join", "Banner Raised", "Join or found a household guild", "common", 75, s => s.inGuild],
  ["raid_slayer", "Raid Slayer", "Help defeat a weekly raid boss", "rare", 150, s => s.raidsWon >= 1],
].map(([id, title, desc, rarity, xp, rule]) => ({ id, title, desc, rarity, xp, rule }));

// ---- Raids ----
export const BOSS_CATALOG = [
  { id: "ironjaw", name: "Ironjaw the Plate Hoarder", flavor: "He has every 45 in the building and he is not re-racking them.", symbol: "🏋️", gradient: ["#8E8E93", "#1C1C1E"], rewardXP: 400, rewardTitle: "Plate Liberator", rewardCosmetic: "aura_iron", hp: 60000 },
  { id: "cardio_wraith", name: "The Cardio Wraith", flavor: "Whispers \"just one more mile\" from inside the treadmill.", symbol: "🏃", gradient: ["#5AC8FA", "#1D3557"], rewardXP: 380, rewardTitle: "Wraith Runner", rewardCosmetic: "aura_mist", hp: 55000 },
  { id: "chalk_golem", name: "Chalk Golem", flavor: "Leaves a handprint on everything. Everything.", symbol: "✋", gradient: ["#F2F2F7", "#8E8E93"], rewardXP: 450, rewardTitle: "Dusted", rewardCosmetic: "aura_chalk", hp: 70000 },
  { id: "squat_rack_curler", name: "The Squat-Rack Curler", flavor: "Twenty-pound curls, forty-minute sets, zero shame.", symbol: "💪", gradient: ["#FF9F0A", "#7A2E00"], rewardXP: 420, rewardTitle: "Rack Reclaimer", rewardCosmetic: "aura_ember", hp: 65000 },
  { id: "doms_dragon", name: "DOMS, the Two-Day Dragon", flavor: "You do not feel its bite today. You will feel it on Thursday.", symbol: "🔥", gradient: ["#FF375F", "#3A0A1A"], rewardXP: 500, rewardTitle: "Dragonsore", rewardCosmetic: "aura_crimson", hp: 80000 },
  { id: "plateau_titan", name: "Plateau Titan", flavor: "Has held the same bench number for six years and calls it consistency.", symbol: "⛰️", gradient: ["#30D158", "#0B3D20"], rewardXP: 550, rewardTitle: "Plateau Breaker", rewardCosmetic: "aura_verdant", hp: 90000 },
  { id: "mirror_lich", name: "The Mirror Lich", flavor: "Feeds on flexing. Weakens with every rep you do not film.", symbol: "✨", gradient: ["#BF5AF2", "#2A0A3D"], rewardXP: 480, rewardTitle: "Unfilmed", rewardCosmetic: "aura_violet", hp: 75000 },
  { id: "rest_day_hydra", name: "Rest-Day Hydra", flavor: "Skip one session and two excuses grow back.", symbol: "⚡", gradient: ["#FFD60A", "#5A4500"], rewardXP: 520, rewardTitle: "Hydra Slayer", rewardCosmetic: "aura_gold", hp: 85000 },
];
export const bossForWeek = t => BOSS_CATALOG[((weekIndex(t) % 8) + 8) % 8];
export const hpForGuild = (boss, members) => boss.hp * Math.min(50, Math.max(1, members));
export const raidDamage = (volume, prs) => Math.round(Math.max(0, volume) + Math.min(20, Math.max(0, prs)) * 250);

// ---- Hero class ----
const CATEGORY_MAP = { strength: "strength", powerlifting: "strength", "olympic weightlifting": "strength", strongman: "strength", cardio: "endurance", stretching: "mobility", plyometrics: "athletic" };
const NAME_RULES = [["strength", /farmer|carry|yoke|sled/], ["mobility", /stretch|yoga|mobility|foam roll|pilates|cat.cow|pigeon|child'?s pose/], ["athletic", /plyo|box jump|jump squat|broad jump|burpee|bound|skater|sprint|agility|tuck jump|depth jump|jump rope|clap push/], ["endurance", /\brun|jog|treadmill|cycl|bike|elliptical|rowing machine|\brower\b|erg\b|swim|walk|hike|stair|cardio|ski erg|assault|airdyne/]];
export function affinityCategory(category, name) {
  const mapped = CATEGORY_MAP[(category || "").trim().toLowerCase()];
  if (mapped) return mapped;
  const lower = String(name).toLowerCase();
  for (const [b, rx] of NAME_RULES) if (rx.test(lower)) return b;
  return "strength";
}
export function heroClass(affinity, totalSessions) {
  if (totalSessions < 3) return "recruit";
  let best = null;
  for (const [cls, key, min] of [["juggernaut", "strength", 0.6], ["ranger", "endurance", 0.5], ["monk", "mobility", 0.4], ["striker", "athletic", 0.4]]) {
    const share = affinity[key] || 0;
    if (share >= min && (!best || share > best.share)) best = { cls, share };
  }
  return best ? best.cls : "paladin";
}
export const HERO_CLASSES = { recruit: ["⭐", "#8E8E93", "Recruit"], juggernaut: ["🏋️", "#FF9966", "Juggernaut"], ranger: ["🏃", "#66DEAB", "Ranger"], monk: ["🧘", "#54ABED", "Monk"], striker: ["⚡", "#DB990D", "Striker"], paladin: ["⚜️", "#9466ED", "Paladin"] };

// ---- Volume landmarks ----
export const VOLUME_LANDMARKS = { Chest: [8, 12, 20, 22], Back: [10, 14, 22, 25], Shoulders: [8, 16, 22, 26], Biceps: [8, 14, 20, 26], Triceps: [6, 10, 14, 18], Quads: [8, 12, 18, 20], Hamstrings: [6, 10, 16, 20], Glutes: [4, 8, 12, 16], Calves: [8, 12, 16, 20], Core: [4, 10, 16, 25] };

// ---- Challenges ----
export function standings(entries) {
  const sorted = [...entries].sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1));
  let rank = 0, last = null;
  return sorted.map((e, i) => { if (e.score !== last) { rank = i + 1; last = e.score; } return { ...e, rank }; });
}
