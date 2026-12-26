// local-game.mjs — LocalGame.swift / LocalPlayers.swift on the web: household players,
// per-player game state and training log, applied on every finished workout.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as G from "./game-rules.mjs";
import * as LQ from "./lifetime-quests.mjs";
import { seasonAt, tierForXp, rewardFor } from "./seasons.mjs";
import { validatePainEvent, restrictionsByKey } from "./pain-rules.mjs";
import { holdInputs } from "./pain-hold.mjs";

export const STORE_KEY = "endgamefitness.mac-port.v1";
/** Avatar symbols are names of the app's own icons (icons.mjs). Older saves hold emoji; icon() maps those. */
export const SYMBOLS = ["barbell", "run", "zen", "mobility", "dumbbell", "flame", "bolt", "star", "heart", "leaf", "crown", "rocket", "shield", "paw", "sun"];
export const COLORS = ["#9466ED", "#FF9966", "#66DEAB", "#54ABED", "#FFDE66", "#FF6FB5", "#30B0C7", "#FF453A"];
/** Avatar colours pale enough that the symbol on them is drawn dark, not white (peach, mint and yellow). */
export const PALE_COLORS = new Set([1, 2, 4]);
/** GUI idea 32 (8.16.0): the colour picker starts with the warm, ember-side colours and a new player starts on ember (1).
 *  The colours keep their numbers, so every existing player keeps the colour they picked. */
export const COLOR_ORDER = Object.freeze([1, 7, 5, 4, 2, 6, 3, 0]);
export const DEFAULT_COLOR = 1;
const newId = () => crypto.randomUUID();

export function freshGame() {
  return { xp: 0, level: 1, talentPoints: 0, streak: { lastDate: null, current: 0, longest: 0, freezes: 0 }, totalWorkouts: 0, totalVolume: 0,
    totalReps: 0, sessions: {}, records: {}, quests: {}, achievements: {}, talentRanks: {}, seasonXP: {}, seasonClaims: {}, titles: ["Initiate"],
    cosmetics: [], raidsWon: 0, lifetimeRanks: {}, dailiesDone: 0, title: null, cosmetic: null, bio: "", isPublic: true, units: "lb", onboarded: false, affinity: {} };
}
export function freshTraining() {
  return { profile: null, sessions: [], schedule: [], programName: null, programConfig: null, scheduleMode: "weekly", trainingWeekdays: [],
    cycleDaysOn: 3, cycleDaysOff: 1, cycleStartDay: null, rotationIndexed: true, mesoPhases: null, customRanges: {}, active: null,
    settings: { restSeconds: 90, exerciseRestSeconds: 60, weeklyGoal: 5, autoRest: true, xpPopups: true, vibration: true, restSound: true, checkins: true } };
}
export function freshStore() {
  return { version: 1, players: [], currentPlayerId: null, games: {}, training: {}, household: { group: null, raids: {}, feed: [], challenges: [], blocked: [] },
    rivals: [], membershipLinks: {}, accountIds: {}, splashSeen: false };
}
/** Group rename (Daniel, 2026-12-21): "guild" is gone everywhere. Saved talent ranks, achievements,
 *  household groups and synced community flags still carry the old ids, so they are mapped on load. */
function migrateGroupWords(s) {
  for (const g of Object.values(s.games || {})) {
    if (!g || typeof g !== "object") continue;
    if (g.talentRanks && g.talentRanks.group_banner == null && g.talentRanks.guild_banner != null) g.talentRanks.group_banner = g.talentRanks.guild_banner;
    if (g.talentRanks) delete g.talentRanks.guild_banner;
    if (g.achievements && g.achievements.group_join == null && g.achievements.guild_join != null) g.achievements.group_join = g.achievements.guild_join;
    if (g.achievements) delete g.achievements.guild_join;
  }
  for (const p of s.players || []) {
    if (p?.community && p.community.inGroup == null && p.community.inGuild != null) p.community.inGroup = p.community.inGuild;
    if (p?.community) delete p.community.inGuild;
  }
  if (s.household && s.household.group == null && s.household.guild != null) s.household.group = s.household.guild;
  if (s.household) delete s.household.guild;
  return s;
}
export function load(storage) {
  try { const raw = storage?.getItem(STORE_KEY); if (raw) return migrateGroupWords({ ...freshStore(), ...JSON.parse(raw) }); } catch {}
  return freshStore();
}
export function save(storage, store) { try { storage?.setItem(STORE_KEY, JSON.stringify(store)); return true; } catch { return false; } }

export async function pinHash(id, pin) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${id}:${pin}`));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
/** Is `pin` this player's PIN? */
export const pinMatches = async (p, pin) => !p?.pinHash || (await pinHash(p.pinSalt || p.id, pin)) === p.pinHash;
/** Google profile picture (Daniel, 2026-12-17: "integrate the google user's profile pic when they're logged in").
 *  /api/endgame/me returns the signed-in member's own picture address. It shows only on the player linked to that
 *  account, only while that player keeps "Use my Google picture" on (default on), and only for a Google-hosted https
 *  address. The address is never saved on this device or in the account backup: it comes from /me on each launch. */
export const GOOGLE_PICTURE = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\/[^\s"'<>\\]{1,1900}$/;
export function googlePictureFor(store, p, user, { ignoreSetting = false } = {}) {
  if (!p?.id || !user || (!ignoreSetting && p.useGooglePic === false)) return null;
  const url = typeof user.avatar_url === "string" ? user.avatar_url : "";
  if (!GOOGLE_PICTURE.test(url)) return null;
  return store?.membershipLinks?.[user.membership_user_id || user.id] === p.id ? url : null;
}
export function validatePlayerName(store, name, exceptId) {
  const n = String(name || "").trim();
  if (!n) return "Pick a name.";
  if (store.players.some(p => p.id !== exceptId && p.name.toLowerCase() === n.toLowerCase())) return "Someone on this device already uses that name.";
  return null;
}
export function addPlayer(store, { name, symbol = 0, colorIndex = DEFAULT_COLOR, pinHash = null }, now = Date.now()) {
  const p = { id: newId(), name: String(name).trim().slice(0, 40), symbol, colorIndex, pinHash, createdAt: now };
  store.players.push(p);
  store.games[p.id] = freshGame();
  store.training[p.id] = freshTraining();
  // Party Up / Party of Two: everyone else just gained a household member.
  for (const other of store.players) if (other.id !== p.id) advanceQuests(store, other.id, { friends: 1 }, Math.floor(now / 1000));
  return p;
}
export function deletePlayer(store, id) {
  store.players = store.players.filter(p => p.id !== id);
  delete store.games[id]; delete store.training[id];
  if (store.currentPlayerId === id) store.currentPlayerId = null;
}
export const game = (store, id) => (store.games[id] ||= freshGame());
export const training = (store, id) => (store.training[id] ||= freshTraining());

export function post(store, playerId, kind, text, t) {
  const p = store.players.find(x => x.id === playerId);
  store.household.feed.unshift({ id: newId(), playerId, name: p?.name || "Player", kind, text, at: t, reactions: {}, comments: [] });
  store.household.feed.length = Math.min(store.household.feed.length, 1000);
}

/** Active quests for a player at time t (creates records for the current board). */
export function activeQuests(store, id, t) {
  const g = game(store, id);
  for (const q of Object.keys(g.quests)) if (g.quests[q].expiresAt <= t) delete g.quests[q]; // an old board never comes back on screen
  return G.board(id, t).map(b => (g.quests[b.id] ||= { id: b.id, questKey: b.def.key, kind: b.kind, title: b.def.title, desc: b.def.desc, metric: b.def.metric,
    target: b.def.target, progress: 0, xpReward: b.def.xp, expiresAt: b.expiresAt, completedAt: null, claimed: false }));
}
export function advanceQuests(store, id, event, t) {
  for (const q of activeQuests(store, id, t)) {
    if (q.completedAt) continue;
    const add = event[q.metric] || 0;
    if (!add) continue;
    q.progress = Math.min(q.target, q.progress + add);
    if (q.progress >= q.target) q.completedAt = t;
  }
}
export function claimQuest(store, id, questId, t) {
  const g = game(store, id), q = g.quests[questId];
  if (!q || !q.completedAt || q.claimed) return { xp: 0 };
  q.claimed = true;
  if (q.kind === "daily") g.dailiesDone = (g.dailiesDone || 0) + 1;
  const r = grantXP(store, id, q.xpReward, { t });
  checkLifetime(store, id, t);
  post(store, id, "quest", `completed the ${q.kind} quest "${q.title}"`, t);
  return { xp: q.xpReward, ...r };
}
/** Pays a finished online weekly quest once per week. `quest` comes from the server ({ id, name, xp, done }). */
export function claimWeekly(store, id, quest, t = Math.floor(Date.now() / 1000)) {
  const g = game(store, id), key = String(quest?.id || "");
  if (!quest?.done || !key || (g.weeklyPaid ||= []).includes(key)) return { xp: 0 };
  g.weeklyPaid = [...g.weeklyPaid, key].slice(-60);
  const xp = Math.min(500, Math.max(0, Math.round(Number(quest.xp) || 0)));
  return { xp, ...grantXP(store, id, xp, { t }) };
}
function grantXP(store, id, xp, { season = true, t = Math.floor(Date.now() / 1000) } = {}) {
  const g = game(store, id);
  const before = g.level;
  if (!(xp > 0)) return { levelUp: null };
  g.xp += xp;
  // LocalGame.award credits season XP for quest, achievement, raid and challenge rewards too.
  if (season) { const ss = seasonAt(t); if (ss?.active) { const sid = `s${ss.number}`; g.seasonXP[sid] = (g.seasonXP[sid] || 0) + xp; } }
  g.level = G.levelForXP(g.xp);
  if (g.level > before) {
    g.talentPoints += (g.level - before) + G.bonusTalentPoints(g.talentRanks, before, g.level);
    for (const l of G.RANK_TITLE_LEVELS) if (g.level >= l) { const t = G.rankBand(l); if (!g.titles.includes(t)) g.titles.push(t); }
  }
  return { levelUp: g.level > before ? g.level : null };
}
/**
 * Duel + social-achievement XP from the server's running total (GET social/xp). Credits only the increase over what this
 * device already has, so every device that signs in converges on the same hero XP and nothing is paid twice.
 */
export function creditSocialXp(store, id, serverTotal, { t = Math.floor(Date.now() / 1000) } = {}) {
  const g = game(store, id);
  const credited = g.socialXpCredited || 0;
  if (!Number.isSafeInteger(serverTotal) || serverTotal <= credited) return { granted: 0, levelUp: null };
  const granted = serverTotal - credited;
  g.socialXpCredited = serverTotal;
  const { levelUp } = grantXP(store, id, granted, { t });
  return { granted, levelUp };
}

// ---------- Pain log (per exercise; rules in pain-rules.mjs, history also kept on the account) ----------
const newPainId = () => globalThis.crypto?.randomUUID?.() || `pain-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
/** Records one pain entry for the player. Entries keep a client id so a later sync can't duplicate them. */
export function logPain(store, id, input, now = Math.floor(Date.now() / 1000)) {
  const t = training(store, id);
  const ev = validatePainEvent({ ...input, id: input.id || newPainId(), at: input.at ?? now }, now);
  t.pain ||= [];
  if (!t.pain.some(e => e.id === ev.id)) t.pain.push({ ...ev, synced: false });
  return ev;
}
/** Deletes one of the player's entries; the deletion is queued so the account drops it too. */
export function removePain(store, id, eventId, now = Math.floor(Date.now() / 1000)) {
  const t = training(store, id);
  t.pain = (t.pain || []).filter(e => e.id !== eventId);
  t.painDeleted = [...new Set([...(t.painDeleted || []), eventId])].slice(-500);
}
/** exercise key → restriction (stop / watch / review) for this player, as of now: hold length by goal level, minus areas the check-ins released (pain-hold.mjs). */
export function painRestrictions(store, id, now = Math.floor(Date.now() / 1000)) {
  const h = holdInputs(training(store, id), now * 1000);
  return restrictionsByKey(h.pain, now, { holdDays: h.holdDays });
}
/** Ranked lifetime quests: pays XP and posts to the feed for every new rank. Returns the new ranks. */
export function checkLifetime(store, id, t = Math.floor(Date.now() / 1000)) {
  const g = game(store, id), ranks = LQ.newRanks(g, LQ.lifetimeStats(g, training(store, id).sessions));
  for (const r of ranks) { grantXP(store, id, r.xp, { t }); post(store, id, "quest", `reached rank ${r.rank} of ${r.quest.title}`, t); }
  return ranks;
}
function checkAchievements(store, id, t) {
  const g = game(store, id);
  const unlocked = [];
  for (let pass = 0; pass < 5; pass++) {
    const pg = training(store, id).programming?.pursuitGoal || training(store, id).programming?.trackedGoal;
    if (pg?.id) g.goalBests = G.recordGoalBest(g.goalBests, pg.id, pg.level);
    const stats = { totalWorkouts: g.totalWorkouts, longestStreak: g.streak.longest, totalVolume: g.totalVolume, level: g.level,
      friendCount: store.players.length - 1, inGroup: !!store.household.group?.members?.[id], raidsWon: g.raidsWon, goalBests: g.goalBests };
    const fresh = G.ACHIEVEMENTS.filter(a => !g.achievements[a.id] && a.rule(stats));
    if (!fresh.length) break;
    for (const a of fresh) { g.achievements[a.id] = t; if (!g.titles.includes(a.title)) g.titles.push(a.title); grantXP(store, id, a.xp, { t }); unlocked.push(a); post(store, id, "achievement", `unlocked ${a.title}`, t); }
  }
  return unlocked;
}
/** Group invite codes: 6 characters with no look-alikes (0/O, 1/I). Moved here from gym-party.mjs (removed in 7.60.0). */
export const GROUP_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export function newGroupCode(random = () => crypto.getRandomValues(new Uint8Array(1))[0]) {
  let s = "";
  for (let i = 0; i < 6; i++) s += GROUP_CODE_ALPHABET[random() % GROUP_CODE_ALPHABET.length];
  return s;
}
export const normalizeGroupCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);

/** WorkoutSession (training log shape) → evaluated sync session. */
export function syncSession(session) {
  return { performedAt: Math.floor(new Date(session.date).getTime() / 1000), durationSecs: session.duration || 0,
    exercises: session.exercises.filter(e => !e.ramp).map(e => ({ key: e.key, name: e.name, category: e.category, sets: e.sets.filter(s => s.completed).map(s => ({ reps: s.reps || 0, weight: s.weight || 0 })) })) };
}

/** Workouts read from a pasted log (account-sync.mjs mapImportSessions): history to train from, never XP. */
export const isImported = s => String(s?.id || "").startsWith("import-");

/** LocalGame.apply — order: streak → XP with talents → PRs → level → totals → season → titles → feed → quests → achievements (raid bosses removed in 7.60.0). */
export function applySession(store, id, session, { now = Math.floor(Date.now() / 1000), tzOffsetMin = -new Date(session.date).getTimezoneOffset() } = {}) {
  const g = game(store, id);
  if (g.sessions[session.id]) return { xpGained: 0, duplicate: true };
  if (isImported(session)) { // a pasted log sets the records to beat, and pays nothing
    const old = G.evaluate(syncSession(session), now);
    if (!old.flagged) G.detectPRs(old.exercises, g.records);
    g.sessions[session.id] = { performedAt: old.performedAt, volume: 0, reps: 0, durationSecs: 0, xp: 0, counted: false, prs: 0, imported: true };
    return { xpGained: 0, imported: true };
  }
  const clean = G.evaluate(syncSession(session), now);
  const minutes = clean.durationSecs / 60;
  const rec = { performedAt: clean.performedAt, volume: clean.volume, reps: clean.reps, durationSecs: clean.durationSecs, xp: 0, counted: !clean.flagged, prs: 0 };
  g.sessions[session.id] = rec;
  if (clean.flagged) return { xpGained: 0, flagged: clean.reasons };
  const day = G.localDayKey(clean.performedAt, tzOffsetMin);
  const st = G.applySessionDay(g.streak, day, G.streakShieldDays(g.talentRanks));
  g.streak = { lastDate: st.lastDate, current: st.current, longest: st.longest, freezes: st.freezes };
  const inGroup = !!store.household.group?.members?.[id];
  const base = G.xpForWorkout(clean.volume, clean.reps, clean.durationSecs);
  const xp = G.applyTalentEffects(base, g.talentRanks, { volume: clean.volume, streak: g.streak.current, friends: store.players.length - 1, inGroup });
  const prs = G.detectPRs(clean.exercises, g.records);
  rec.xp = xp; rec.prs = prs;
  const { levelUp } = grantXP(store, id, xp, { t: now });
  g.totalWorkouts++; g.totalVolume += clean.volume; g.totalReps += clean.reps;
  // Hero-class votes per session (Mac: max(1, sets) per exercise, counted over the last 28 days).
  rec.votes = {};
  for (const e of clean.exercises) { const cat = G.affinityCategory(e.category, e.name); rec.votes[cat] = (rec.votes[cat] || 0) + Math.max(1, e.sets.length); g.affinity[cat] = (g.affinity[cat] || 0) + Math.max(1, e.sets.length); }
  post(store, id, "workout", `finished ${session.programName || "a workout"} — ${Math.round(clean.volume).toLocaleString("en-US")} lb moved`, now);
  if (prs) post(store, id, "pr", `set ${prs} new personal record${prs === 1 ? "" : "s"}`, now);
  if (levelUp) post(store, id, "level_up", `reached level ${levelUp}`, now);
  advanceQuests(store, id, { workouts: 1, volume: clean.volume, reps: clean.reps, minutes, prs }, now);
  const achievements = checkAchievements(store, id, now);
  const lifetimeRanks = checkLifetime(store, id, now);
  return { xpGained: xp, prs, levelUp, achievements, lifetimeRanks, streak: g.streak.current };
}
/** LocalGame.affinity + heroClass: votes from counted sessions in the last 28 days, shares rounded to 0.001. */
export const HERO_WINDOW_SECS = 28 * 86400;
export function heroClassFor(g, t = Math.floor(Date.now() / 1000)) {
  const votes = { strength: 0, endurance: 0, mobility: 0, athletic: 0 };
  for (const r of Object.values(g.sessions || {})) {
    if (!r.counted || r.performedAt < t - HERO_WINDOW_SECS || !r.votes) continue;
    for (const [k, v] of Object.entries(r.votes)) votes[k] = (votes[k] || 0) + v;
  }
  const total = Object.values(votes).reduce((a, b) => a + b, 0);
  const share = Object.fromEntries(Object.entries(votes).map(([k, v]) => [k, total ? Math.round(v / total * 1000) / 1000 : 0]));
  return G.heroClass(share, g.totalWorkouts);
}
export function claimSeasonTier(store, id, tier, now) {
  const g = game(store, id), season = seasonAt(now);
  if (!season?.active) throw Error("The season hasn't started yet.");
  if (tier < 1 || tier > G.TIER_COUNT) throw Error("That tier doesn't exist.");
  const sid = `s${season.number}`;
  if (tierForXp(g.seasonXP[sid] || 0) < tier) throw Error("Tier not reached yet.");
  const claims = (g.seasonClaims[sid] ||= []);
  if (claims.includes(tier)) throw Error("Already claimed.");
  const r = rewardFor(season.number, tier);
  if (r.type === "streak_freeze" && g.streak.freezes >= G.MAX_STREAK_FREEZES) throw Error(`Your streak freezes are full (${G.MAX_STREAK_FREEZES}). Use one first.`);
  if (r.type === "title") g.titles.includes(r.value) || g.titles.push(r.value);
  else if (r.type === "cosmetic") g.cosmetics.includes(r.value) || g.cosmetics.push(r.value);
  else if (r.type === "talent_point") g.talentPoints++;
  else g.streak.freezes++;
  claims.push(tier);
  return r;
}
export function spendTalent(store, id, talentId) {
  const g = game(store, id);
  const check = G.validateSpend(g.talentRanks, g.talentPoints, talentId);
  if (!check.ok) throw Error(check.error + ".");
  g.talentRanks[talentId] = (g.talentRanks[talentId] || 0) + 1; g.talentPoints--; g.talentsAt = Date.now();
}
export function respec(store, id) { const g = game(store, id); g.talentPoints += G.pointsSpent(g.talentRanks); g.talentRanks = {}; g.talentsAt = Date.now(); }

/** Simple Mac sidebar streak: consecutive calendar days with a session ending today or yesterday. */
export function calculateStreak(sessions, today = new Date()) {
  const days = new Set(sessions.map(s => new Date(s.date).toDateString()));
  const d = new Date(today); d.setHours(0, 0, 0, 0);
  if (!days.has(d.toDateString())) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(d.toDateString())) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
/**
 * The streak to show, everywhere (8.0.0). The game's own streak counts, with banked freezes and talent shields, but it is only
 * stored when a workout is logged, so it has to be read as of today or a streak that ended last week still shows. Imported
 * history has no game streak; there the plain day count is used. Returns { days, freezes }.
 */
export function streakNow(store, id, now = new Date()) {
  const g = game(store, id), secs = Math.floor(new Date(now).getTime() / 1000);
  const eff = G.effectiveStreak(g.streak, G.localDayKey(secs, -new Date(now).getTimezoneOffset()), G.streakShieldDays(g.talentRanks));
  return { days: Math.max(eff.current, calculateStreak(training(store, id).sessions, now)), freezes: eff.freezes || 0 };
}
export const isRecovery = s => s.programName === "Recovery Session";
export function workoutsThisWeek(sessions, now = new Date()) {
  const start = new Date(now); start.setHours(0, 0, 0, 0); start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return sessions.filter(s => !isRecovery(s) && new Date(s.date) >= start).length;
}

/** One workout from a file someone can edit: safe ids, real dates, sets that are lists. Null when it cannot be read. */
const SAFE_ID = /^[\w:.-]{1,120}$/;
export function cleanSession(s) {
  if (!s || typeof s !== "object" || !SAFE_ID.test(String(s.id)) || !Number.isFinite(Date.parse(s.date)) || !Array.isArray(s.exercises)) return null;
  const number = v => (v == null || !Number.isFinite(Number(v)) ? null : Number(v));
  const exercises = s.exercises.filter(e => e && typeof e === "object" && Array.isArray(e.sets) && String(e.name || "").trim()).slice(0, 60).map(e => ({ ...e, id: SAFE_ID.test(String(e.id)) ? String(e.id) : newId(), name: String(e.name).slice(0, 120), key: String(e.key || e.name).slice(0, 160),
    sets: e.sets.filter(x => x && typeof x === "object").slice(0, 60).map(x => ({ ...x, id: SAFE_ID.test(String(x.id)) ? String(x.id) : newId(), reps: Math.max(0, number(x.reps) || 0), weight: Math.max(0, number(x.weight) || 0), rir: number(x.rir), completed: x.completed !== false })) }));
  return { ...s, id: String(s.id), date: new Date(s.date).toISOString(), programName: String(s.programName || "Workout").slice(0, 120), duration: Math.max(0, number(s.duration) || 0), exercises };
}
export const SAFE_PICTURE = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/;

/** Settings › Your Data. */
export function exportWorkouts(sessions) { return JSON.stringify({ format: "endgame-fitness-workouts", version: 1, sessions }, null, 2); }
export function importWorkouts(existing, text) {
  let data;
  try { data = JSON.parse(text); } catch { return { error: "That file could not be read." }; }
  const list = Array.isArray(data) ? data : data?.sessions;
  if (!Array.isArray(list) || list.some(s => !s || !s.id || !s.date || !Array.isArray(s.exercises))) return { error: "That file is not an Endgame Fitness workout export." };
  const known = new Set(existing.map(s => s.id));
  const fresh = list.map(cleanSession).filter(s => s && !known.has(s.id));
  if (!fresh.length) return { error: "No new workouts in that file." };
  return { sessions: [...existing, ...fresh].sort((a, b) => new Date(a.date) - new Date(b.date)), added: fresh.length };
}
export function exportPlayer(store, id) {
  const p = store.players.find(x => x.id === id);
  return JSON.stringify({ format: "endgame-fitness-player", version: 1, player: p, game: store.games[id], training: store.training[id] }, null, 2);
}
export function importPlayer(store, text) {
  let d; try { d = JSON.parse(text); } catch { throw Error("That file could not be read."); }
  if (d?.format !== "endgame-fitness-player" || !d.player?.name) throw Error("That file is not an Endgame Fitness player backup.");
  const oldId = d.player.id, id = newId();
  let name = d.player.name; while (validatePlayerName(store, name)) name += " 2";
  const game = JSON.parse(typeof oldId === "string" && oldId.length > 7 ? JSON.stringify(d.game || freshGame()).split(oldId).join(id) : JSON.stringify(d.game || freshGame()));
  const p = d.player, whole = (n, max) => (Number.isInteger(n) && n >= 0 && n < max ? n : 0);
  store.players.push({ id, name, symbol: whole(p.symbol, SYMBOLS.length), colorIndex: whole(p.colorIndex, COLORS.length), createdAt: Number.isFinite(p.createdAt) ? p.createdAt : Date.now(), avatarEmoji: /^[a-z0-9-]{1,40}$/.test(p.avatarEmoji || "") ? p.avatarEmoji : null,
    avatarImg: SAFE_PICTURE.test(p.avatarImg || "") ? p.avatarImg : null, ...(typeof p.useGooglePic === "boolean" ? { useGooglePic: p.useGooglePic } : {}),
    // The PIN was made with the player's old id, so that id stays with it.
    pinHash: /^[a-f0-9]{64}$/.test(p.pinHash || "") ? p.pinHash : null, ...(p.pinHash ? { pinSalt: String(p.pinSalt || oldId || "") } : {}) });
  store.games[id] = { ...freshGame(), ...game };
  const training = { ...freshTraining(), ...(d.training && typeof d.training === "object" ? d.training : {}) };
  training.sessions = (Array.isArray(training.sessions) ? training.sessions : []).map(cleanSession).filter(Boolean);
  if (!Array.isArray(training.schedule)) training.schedule = [];
  store.training[id] = training;
  return id;
}
