// account-sync.mjs — returning users never redo onboarding. Maps the previous web app's saves
// (endgamefitness.local.v1 + per-account cloud caches + the /api/endgame/state cloud save) into the
// port store, and builds the cloud payload that carries the port's answers back to the account.
// Pure: no DOM, no fetch. Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as L from "./local-game.mjs";
import * as PG from "./program-generator.mjs";
import { byId } from "./engine.mjs";

export const LEGACY_KEY = "endgamefitness.local.v1";
const GOAL = { balanced: "General Fitness", strength: "Get Stronger", muscle: "Build Muscle" };
const GOAL_BACK = { "Get Stronger": "strength", "Build Muscle": "muscle" };
const EQUIP = { gym: "Full Gym", dumbbells: "Home Gym", bodyweight: "Bodyweight" };
const EQUIP_BACK = { "Full Gym": "gym", "Home Gym": "dumbbells", Minimal: "dumbbells", Bodyweight: "bodyweight" };
const EXP = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };
const YEARS = { Beginner: 0, Intermediate: 1, Advanced: 3, Expert: 6 };
const PRIORITY_FOR_GOAL = { "Build Muscle": "muscle", "Get Stronger": "strength", "Lose Weight": "fatloss", "Improve Endurance": "conditioning",
  "Increase Flexibility": "mobility", Longevity: "longevity" };
const num = v => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
const isObj = v => v && typeof v === "object" && !Array.isArray(v);

/** Is this an old-web-app player with a completed onboarding (preferences form)? */
export function isLegacyPlayer(p) {
  return isObj(p) && typeof p.name === "string" && p.name.trim() && GOAL[p.goal] !== undefined && EQUIP[p.equipment] !== undefined;
}

/**
 * Old player → port answers. Port-only questions (priorities, sex, training age, injuries) get defaults
 * derived from the old answers and `needsReview: true` so the dashboard can offer a review card.
 * A player that already carries `port` answers (saved by this port) restores them verbatim.
 */
export function mapLegacyPlayer(p) {
  if (isObj(p?.port?.profile) && isObj(p.port.programming)) {
    return { name: String(p.port.profile.name || p.name || "").slice(0, 40), profile: p.port.profile, programming: PG.normalizeAnswers(p.port.programming),
      game: isObj(p.port.game) ? p.port.game : {}, needsReview: !!p.port.needsReview, updatedAt: answersTime(p.port), sessions: mapLegacySessions(p) };
  }
  if (!isLegacyPlayer(p)) return null;
  const a = isObj(p.assessment) ? p.assessment : {};
  const goal = GOAL[p.goal], equipment = EQUIP[p.equipment], experience = EXP[a.experience] || "Beginner";
  const weight = num(a.weight), height = num(a.height), age = num(a.age);
  const unitPreference = p.unit === "kg" ? "kg" : "lb";
  const profile = { name: p.name.trim().slice(0, 40), age: age || 35, weight: weight || 0, height: height || 0, experienceLevel: experience, primaryGoals: [goal],
    availableEquipment: equipment, healthConditions: [], benchPress5RM: num(a.bench) || 0, squat5RM: num(a.squat) || 0, deadlift5RM: num(a.deadlift) || 0,
    initialWeight: weight || 0, unitPreference };
  const first = PRIORITY_FOR_GOAL[goal];
  const priorities = p.goal === "balanced" ? ["longevity", "strength", "muscle"] : [first];
  const programming = PG.normalizeAnswers({ priorities, age: age || 35, sex: "unspecified", trainingYears: YEARS[experience],
    injuries: Array.isArray(p.injuries) ? p.injuries.map(x => String(x).replace(/^\w/, c => c.toUpperCase())) : [],
    equipment, daysPerWeek: p.days, sessionLength: p.minutes === 20 ? 30 : p.minutes });
  const game = { trainingGoal: goal, experienceLevel: experience, equipmentLevel: equipment, bodyWeight: weight || 0, heightInches: height || 0, units: unitPreference };
  return { name: profile.name, profile, programming, game, needsReview: true, updatedAt: 0, sessions: mapLegacySessions(p) };
}

/**
 * Old finished workouts → port WorkoutSessions (weights in lb, completed sets only). Without this a returning
 * v7 player landed on an empty dashboard: 0 workouts, Level 1, no history — "nothing is loading".
 */
export function mapLegacySessions(p) {
  const lb = p?.unit === "kg" ? 2.20462262 : 1;
  const list = Array.isArray(p?.sessions) ? p.sessions : [];
  return list.filter(s => isObj(s) && typeof s.id === "string" && Number.isFinite(s.started) && Array.isArray(s.exercises)).map(s => {
    const exercises = s.exercises.filter(isObj).map(e => {
      const name = byId(e.id)?.name || String(e.name || e.id || "Exercise");
      const sets = (Array.isArray(e.sets) ? e.sets : []).filter(t => isObj(t) && t.done).map(t => ({ id: crypto.randomUUID(), reps: Math.max(0, Number(t.reps) || 0),
        weight: Math.round(Math.max(0, Number(t.weight) || 0) * lb * 10) / 10, rir: Number.isFinite(t.rir) ? t.rir : null, completed: true }));
      return { id: crypto.randomUUID(), name, key: String(e.id || name), exerciseID: null, category: null, mechanic: null, primaryMuscles: [], tracking: "weight",
        targetSets: null, targetRepMin: e.low ?? null, targetRepMax: e.high ?? null, targetSeconds: null, targetLoadLb: null, sets };
    }).filter(e => e.sets.length);
    const finished = Number.isFinite(s.finished) ? s.finished : s.started;
    return { id: "v7-" + s.id, date: new Date(s.started).toISOString(), programName: String(s.name || "Workout"), exercises,
      duration: Math.min(21600, Math.max(60, Math.round((finished - s.started) / 1000))), completed: true, clientRev: 1, updatedAt: new Date(finished).toISOString(),
      flagged: !!s.flagged };
  }).filter(s => s.exercises.length);
}

/** Writes mapped answers into a port player and marks them onboarded. Never overwrites an onboarded player. */
export function applyMapped(store, playerId, mapped) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (g.onboarded || !mapped) return false;
  t.profile = { ...mapped.profile };
  t.programming = mapped.programming;
  if (mapped.needsReview) t.programmingReview = "pending";
  t.answersAt = mapped.updatedAt || 0; // restored, not edited here: a device with newer edits still wins
  Object.assign(g, mapped.game, { onboarded: true });
  importSessions(store, playerId, mapped.sessions);
  return true;
}

const answersTime = port => (Number.isSafeInteger(port?.updatedAt) && port.updatedAt > 0 ? port.updatedAt : 0);

/**
 * Which way an onboarded player's answers should move between this device and the account save:
 * "push" (this device's are newer, or the account has none / only defaults mapped from the old web app),
 * "pull" (another device edited them more recently) or "none". Answer edits stamp training.answersAt.
 */
export function syncDecision(store, playerId, cloudPlayer) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (!g.onboarded) return "none";
  const port = cloudPlayer?.port;
  if (!isObj(port?.profile) || !isObj(port.programming)) return "push";
  const cloudAt = answersTime(port), localAt = Number.isSafeInteger(t.answersAt) ? t.answersAt : 0;
  if (cloudAt > localAt) return "pull";
  if (localAt > cloudAt) return "push";
  // Same age (e.g. both saved before edit times existed): reviewed answers beat defaults mapped from the old web app.
  const localDefaults = t.programmingReview === "pending";
  if (port.needsReview && !localDefaults) return "push";
  if (!port.needsReview && localDefaults) return "pull";
  return "none";
}

/** Replaces an onboarded player's answers with the account's newer copy. Workout history and game progress stay. */
export function adoptAnswers(store, playerId, mapped) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (!mapped) return false;
  t.profile = { ...mapped.profile };
  t.programming = mapped.programming;
  t.programmingReview = mapped.needsReview ? "pending" : null;
  t.answersAt = mapped.updatedAt || 0;
  Object.assign(g, mapped.game);
  return true;
}

/** Adds mapped legacy sessions to the training log and replays them through the game (XP, streak, records). */
export function importSessions(store, playerId, sessions) {
  const t = L.training(store, playerId), known = new Set(t.sessions.map(s => s.id));
  let n = 0;
  for (const s of [...(sessions || [])].sort((a, b) => new Date(a.date) - new Date(b.date))) {
    if (known.has(s.id)) continue;
    const { flagged, ...session } = s;
    t.sessions.push(session); known.add(s.id); n++;
    if (!flagged) { try { session.xpEarned = L.applySession(store, playerId, session, { now: Math.floor(new Date(s.date).getTime() / 1000) }).xpGained || 0; } catch {} }
  }
  t.sessions.sort((a, b) => new Date(a.date) - new Date(b.date));
  return n;
}

/** All old-web-app states found in localStorage: [{ key, accountId|null, state }]. */
export function readLegacy(storage) {
  const out = [];
  if (!storage) return out;
  let keys = [];
  try { keys = Array.from({ length: storage.length }, (_, i) => storage.key(i)).filter(k => k && (k === LEGACY_KEY || k.startsWith(LEGACY_KEY + "."))); } catch { return out; }
  for (const key of keys.sort()) {
    const suffix = key.slice(LEGACY_KEY.length + 1);
    if (suffix === "last") continue;
    let data; try { data = JSON.parse(storage.getItem(key)); } catch { continue; }
    const state = isObj(data?.state) ? data.state : data;
    if (!Array.isArray(state?.players)) continue;
    out.push({ key, accountId: suffix ? suffix.replace(/\.recovery$/, "") : null, state });
  }
  return out;
}

/**
 * One-time migration of old-web-app saves into the port store (store.legacyMigrated marks it done).
 * Legacy keys are never modified or deleted. Returns the number of players onboarded from legacy data.
 */
export function migrateLegacy(store, storage, now = Date.now()) {
  if (store.legacyMigrated && store.legacySessionsImported) return 0;
  const first = !store.legacyMigrated; // later runs only backfill workout history for stores migrated before it was imported
  let n = 0;
  const seen = new Set();
  for (const { accountId, state } of readLegacy(storage)) {
    for (const p of state.players) {
      const mapped = mapLegacyPlayer(p);
      if (!mapped) continue;
      const tag = (accountId || "") + "|" + mapped.name.toLowerCase();
      if (seen.has(tag)) continue; // the .recovery copy of the same player
      seen.add(tag);
      let target = (accountId && store.players.find(x => x.legacyAccountId === accountId)) ||
        store.players.find(x => x.name.toLowerCase() === mapped.name.toLowerCase());
      if (!target && !first) continue;
      if (!target) target = L.addPlayer(store, { name: mapped.name }, now);
      if (accountId && !target.legacyAccountId) target.legacyAccountId = accountId;
      if (first && applyMapped(store, target.id, mapped)) n++;
      else importSessions(store, target.id, mapped.sessions);
    }
  }
  if (first && !store.currentPlayerId && store.players.length === 1) store.currentPlayerId = store.players[0].id;
  store.legacyMigrated = true;
  store.legacySessionsImported = true;
  return n;
}

/** The port's answers for one player, as stored in the cloud save (`players[0].port`). */
export function exportAnswers(store, playerId) {
  const t = L.training(store, playerId), g = L.game(store, playerId);
  if (!g.onboarded || !t.profile) return null;
  const pick = ["trainingGoal", "experienceLevel", "equipmentLevel", "bodyWeight", "heightInches", "units"];
  return { version: 1, profile: t.profile, programming: PG.normalizeAnswers(t.programming || {}), needsReview: t.programmingReview === "pending",
    updatedAt: Number.isSafeInteger(t.answersAt) && t.answersAt > 0 ? t.answersAt : 0,
    game: Object.fromEntries(pick.filter(k => g[k] != null).map(k => [k, g[k]])) };
}

/**
 * Cloud state (old validateState format, one player whose id is the account id) with the port's answers
 * attached. Keeps everything the old app stored (sessions, plan, rewards); only preferences + `port` change.
 */
export function cloudPayload(cloudState, user, store, playerId) {
  const port = exportAnswers(store, playerId);
  if (!port) return null;
  const old = cloudState?.players?.[0];
  const prof = port.profile, prog = port.programming;
  const days = Math.min(6, Math.max(2, prog.daysPerWeek));
  const minutes = [20, 30, 45, 60].reduce((b, m) => (Math.abs(m - prog.sessionLength) < Math.abs(b - prog.sessionLength) ? m : b), 60);
  const name = (String(prof.name || "").trim() || String(user.display_name || "").trim() || "Player").slice(0, 40);
  const base = old && old.id === user.id ? JSON.parse(JSON.stringify(old)) :
    { id: user.id, unit: "lb", created: Date.now(), sessions: [], active: null, plan: null, claimed: [], recovery: 3 };
  const player = { ...base, name, goal: GOAL_BACK[prof.primaryGoals?.[0]] || "balanced", equipment: EQUIP_BACK[prof.availableEquipment] || "gym", days, minutes,
    unit: prof.unitPreference === "kg" ? "kg" : "lb", port };
  if (!old) player.assessment = { experience: { Beginner: "beginner", Intermediate: "intermediate" }[prof.experienceLevel] || "advanced",
    age: prof.age, weight: prof.weight, height: prof.height, bench: prof.benchPress5RM, squat: prof.squat5RM, deadlift: prof.deadlift5RM, accepted: true };
  return { version: 1, selected: user.id, players: [player], rivals: [] };
}
