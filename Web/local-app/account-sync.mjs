// account-sync.mjs — returning users never redo onboarding. Maps the previous web app's saves
// (endgamefitness.local.v1 + per-account cloud caches + the /api/endgame/state cloud save) into the
// port store, and builds the cloud payload that carries the port's answers back to the account.
// Pure: no DOM, no fetch. Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import * as L from "./local-game.mjs";
import * as PG from "./program-generator.mjs";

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
      game: isObj(p.port.game) ? p.port.game : {}, needsReview: !!p.port.needsReview };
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
  return { name: profile.name, profile, programming, game, needsReview: true };
}

/** Writes mapped answers into a port player and marks them onboarded. Never overwrites an onboarded player. */
export function applyMapped(store, playerId, mapped) {
  const g = L.game(store, playerId), t = L.training(store, playerId);
  if (g.onboarded || !mapped) return false;
  t.profile = { ...mapped.profile };
  t.programming = mapped.programming;
  if (mapped.needsReview) t.programmingReview = "pending";
  Object.assign(g, mapped.game, { onboarded: true });
  return true;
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
  if (store.legacyMigrated) return 0;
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
      if (!target) target = L.addPlayer(store, { name: mapped.name }, now);
      if (accountId && !target.legacyAccountId) target.legacyAccountId = accountId;
      if (applyMapped(store, target.id, mapped)) n++;
    }
  }
  if (!store.currentPlayerId && store.players.length === 1) store.currentPlayerId = store.players[0].id;
  store.legacyMigrated = true;
  return n;
}

/** The port's answers for one player, as stored in the cloud save (`players[0].port`). */
export function exportAnswers(store, playerId) {
  const t = L.training(store, playerId), g = L.game(store, playerId);
  if (!g.onboarded || !t.profile) return null;
  const pick = ["trainingGoal", "experienceLevel", "equipmentLevel", "bodyWeight", "heightInches", "units"];
  return { version: 1, profile: t.profile, programming: PG.normalizeAnswers(t.programming || {}), needsReview: t.programmingReview === "pending",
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
