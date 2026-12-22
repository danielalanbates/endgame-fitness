// lifetime-quests.mjs — ranked lifetime quests (Quests tab). Each quest has 10 ranks; each rank is a bigger target and
// rank 10 is sized to take a consistent lifter (about 4 sessions a week) roughly ten years.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.

export const LIFETIME_QUESTS = [
  { key: "volume", title: "Iron Mover", icon: "🏋️", unit: "lb", desc: "Total weight lifted", ranks: [100, 1e3, 1e4, 1e5, 5e5, 1e6, 2.5e6, 5e6, 1e7, 2.5e7] },
  { key: "workouts", title: "Show Up", icon: "📅", unit: "workouts", desc: "Workouts completed", ranks: [1, 10, 25, 50, 100, 250, 500, 1000, 1500, 2000] },
  { key: "sets", title: "Set Collector", icon: "🧱", unit: "sets", desc: "Working sets completed", ranks: [10, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000] },
  { key: "reps", title: "Rep Machine", icon: "🔁", unit: "reps", desc: "Total reps", ranks: [100, 1e3, 5e3, 1e4, 2.5e4, 5e4, 1e5, 2.5e5, 5e5, 8e5] },
  { key: "weeks", title: "Week In, Week Out", icon: "🗓️", unit: "weeks", desc: "Weeks with at least one workout", ranks: [1, 4, 8, 12, 26, 52, 104, 208, 365, 520] },
  { key: "prs", title: "Record Breaker", icon: "🏆", unit: "records", desc: "Personal records set", ranks: [1, 5, 10, 25, 50, 100, 200, 350, 500, 750] },
  { key: "streak", title: "Unbroken", icon: "🔥", unit: "days", desc: "Longest training streak", ranks: [2, 3, 5, 7, 14, 21, 30, 60, 120, 365] },
  { key: "dailies", title: "Daily Grind", icon: "✅", unit: "quests", desc: "Daily quests completed", ranks: [1, 7, 30, 100, 250, 500, 1000, 1500, 2500, 3650] },
];
export const RANK_XP = rank => 50 * rank; // rank 1 = 50 XP … rank 10 = 500 XP

const weekOf = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x.toDateString(); };
/** Lifetime totals from the game state (g) and the training log (sessions). */
export function lifetimeStats(g, sessions = []) {
  const real = sessions.filter(s => !s.isRecovery && !String(s.id || "").startsWith("import-")); // a pasted log pays nothing
  return {
    volume: g.totalVolume || 0, workouts: g.totalWorkouts || 0, reps: g.totalReps || 0,
    sets: real.reduce((n, s) => n + (s.exercises || []).reduce((m, e) => m + (e.sets || []).filter(x => x.completed).length, 0), 0),
    weeks: new Set(real.map(s => weekOf(s.date))).size,
    prs: Object.values(g.sessions || {}).reduce((n, r) => n + (Number(r.prs) || 0), 0),
    streak: g.streak?.longest || 0, dailies: g.dailiesDone || 0,
  };
}
/** Rank reached (0–10), the next target, and progress toward it (0–1). */
export function questRank(q, value) {
  const rank = q.ranks.filter(r => value >= r).length;
  const prev = rank ? q.ranks[rank - 1] : 0, next = q.ranks[rank] ?? null;
  return { rank, next, prev, progress: next == null ? 1 : Math.max(0, Math.min(1, (value - prev) / (next - prev))) };
}
/** New ranks since last time: [{ quest, rank, xp }]. First run seeds the ranks without paying XP (existing players). */
export function newRanks(g, stats) {
  const first = !g.lifetimeRanks;
  g.lifetimeRanks ||= {};
  const out = [];
  for (const q of LIFETIME_QUESTS) {
    const { rank } = questRank(q, stats[q.key]), had = g.lifetimeRanks[q.key] || 0;
    if (rank > had) { if (!first) for (let r = had + 1; r <= rank; r++) out.push({ quest: q, rank: r, xp: RANK_XP(r) }); g.lifetimeRanks[q.key] = rank; }
  }
  return out;
}
