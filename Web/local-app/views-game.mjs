// views-game.mjs — Quests tab (today's quests + ranked lifetime quests) and Achievements tab.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon as I } from "./icons.mjs";
import { store, cur, T, G, now, esc, fmt } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import * as LQ from "./lifetime-quests.mjs";
import { title, questRow } from "./app.mjs";
import * as N from "./nutrition.mjs";
import { loadNutrition } from "./views-nutrition.mjs";

/** Every achievement pays XP, adds a title you can wear, and unlocks a badge you can use as your profile picture. */
export const ACH_BADGE = { first_workout: "drop", workouts_10: "ticket", workouts_50: "medal", workouts_100: "burst", streak_7: "calendar", streak_30: "chain", volume_100k: "crown",
  level_10: "star", level_25: "medal", level_50: "trophy", first_friend: "hand", group_join: "flag", raid_slayer: "swords" };
export const unlockedBadges = g => Object.keys(g.achievements || {}).map(id => ACH_BADGE[id]).filter(Boolean);
const RARITY = { common: "#8E8E93", rare: "#54ABED", epic: "#9466ED", legendary: "#FF9966" };
const short = n => n >= 1e6 ? `${+(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}k` : fmt(n);

export function lifetimeRow(q, stats) {
  const v = stats[q.key], r = LQ.questRank(q, v);
  return `<div class="lq"><span class="lq-ic" aria-hidden="true">${I(q.icon)}</span><div class="lq-body"><div class="row-between"><b>${esc(q.title)}</b><span class="lq-rank">Rank ${r.rank}/10</span></div>
  <small>${esc(q.desc)}: ${short(Math.round(v))} ${esc(q.unit)}${r.next != null ? ` · next rank at ${short(r.next)} (+${LQ.RANK_XP(r.rank + 1)} XP)` : " · max rank"}</small>
  <div class="bar"><span style="width:${Math.round(r.progress * 100)}%"></span></div>
  <div class="lq-pips" aria-hidden="true">${q.ranks.map((x, i) => `<i class="${i < r.rank ? "on" : ""}" title="Rank ${i + 1}: ${short(x)}"></i>`).join("")}</div></div></div>`;
}
export function questsView() {
  const p = cur(); if (!p) return `<div class="page">${title("Quests")}<p>Pick a player first.</p></div>`;
  const qs = L.activeQuests(store, p.id, now()), stats = LQ.lifetimeStats(G(), T().sessions);
  return `<div class="page">${title("Quests")}<div class="quest-cols"><div>
  <section class="card"><h3>${I("sun")} Daily Quests</h3>${qs.filter(q => q.kind === "daily").map(questRow).join("")}<p class="caption">New ones every day. Log sleep on Home.</p></section>
  <section class="card"><h3>${I("calendar")} Weekly Quests</h3>${weeklyQuests(qs.filter(q => q.kind === "weekly"))}</section></div><div>
  <section class="card"><h3>${I("mountain")} Lifetime Quests</h3><p class="caption">Ten ranks each. Every rank pays XP; rank 10 takes about ten years of steady training.</p>${LQ.LIFETIME_QUESTS.map(q => lifetimeRow(q, stats)).join("")}</section></div></div></div>`;
}
/** The Consistency weekly quest, dressed up: seven day-dots for this week plus its usual row. */
export function weeklyQuests(qs, sessions = T().sessions) {
  const con = qs.find(q => q.key === "workouts_3"), rest = qs.filter(q => q.key !== "workouts_3");
  if (!con) return qs.map(questRow).join("");
  const now = new Date(), monday = new Date(now); monday.setHours(0, 0, 0, 0); monday.setDate(monday.getDate() - (monday.getDay() + 6) % 7);
  const idx = new Set();
  for (const s of sessions || []) {
    if (L.isRecovery(s)) continue;
    const d = new Date(s.date); if (Number.isNaN(d) || d < monday) continue;
    idx.add(Math.min(6, Math.floor((d - monday) / 864e5)));
  }
  const todayI = (now.getDay() + 6) % 7;
  const dots = ["M", "T", "W", "T", "F", "S", "S"].map((l, i) => `<span class="wk-dot${idx.has(i) ? " on" : ""}${i === todayI ? " today" : ""}">${l}</span>`).join("");
  return `<div class="cons-card"><div class="row-between"><b>${I("flame")} ${esc(con.title)}</b><small>${Math.round(con.progress)}/${con.target} this week</small></div><div class="wk-dots" role="img" aria-label="${idx.size} days trained this week">${dots}</div>${questRow(con)}</div>${rest.map(questRow).join("")}`;
}
export function latestAchievement(g) {
  const [id, at] = Object.entries(g.achievements || {}).sort((a, b) => b[1] - a[1])[0] || [];
  return id ? { a: R.ACHIEVEMENTS.find(x => x.id === id), at } : null;
}
export function achievementCard(a, at) {
  return `<div class="ach ${at ? "on" : ""}" style="--c:${RARITY[a.rarity]}"><span class="ach-ic" aria-hidden="true">${I(at ? ACH_BADGE[a.id] || "medal" : "lock")}</span><div><b>${esc(a.title)}</b><small>${esc(a.desc)}</small><small class="ach-meta">${a.rarity}${at ? ` · ${new Date(at * 1000).toLocaleDateString()}` : ""}</small><small class="ach-reward">${I("gift")} +${a.xp} XP · title “${esc(a.title)}” · badge ${I(ACH_BADGE[a.id] || "medal", { cls: "ico-sm" })} for your profile picture</small></div></div>`;
}
export function achievementsView() {
  const g = G(), list = R.visibleAchievements(g.achievements), got = list.filter(a => g.achievements?.[a.id]).length;
  return `<div class="page">${title("Achievements")}<section class="card"><p class="muted">${got} of ${list.length} unlocked</p>
  <div class="ach-grid">${[...list].sort((a, b) => (!!g.achievements?.[b.id]) - (!!g.achievements?.[a.id])).map(a => achievementCard(a, g.achievements?.[a.id])).join("")}</div></section></div>`;
}

// ---------- Player profile: tap anyone to see everything (full transparency) ----------
export function playerProfile(id, badge, unit, fmtWeight) {
  const p = store.players.find(x => x.id === id); if (!p) return "";
  const g = L.game(store, id), t = L.training(store, id), stats = LQ.lifetimeStats(g, t.sessions);
  const recent = [...t.sessions].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 10);
  const got = R.visibleAchievements(g.achievements).filter(a => g.achievements?.[a.id]);
  const prio = t.customProgram?.answers?.priorities?.slice(0, 3) || [];
  return `<div class="sheet-wrap"><div class="sheet"><header><h2>${esc(p.name)}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
  <div class="pcard-head">${badge(p, 64)}<div><b>Level ${g.level}</b><small>${fmt(g.xp)} XP · ${esc(g.title || R.rankBand(g.level))}</small><small>${I("flame")} ${g.streak.current}-day streak · best ${g.streak.longest}</small></div></div>
  <div class="stats3"><div class="stat"><small>Workouts</small><b>${fmt(g.totalWorkouts)}</b></div><div class="stat"><small>Total lifted</small><b>${fmtWeight(g.totalVolume, unit)}</b></div><div class="stat"><small>Reps</small><b>${fmt(g.totalReps)}</b></div></div>
  ${t.customProgram ? `<p class="caption">Program: ${t.customProgram.days.length} days/week${prio.length ? ` · priorities ${prio.join(" > ")}` : ""}</p>` : ""}
  <h3>Lifetime quests</h3>${LQ.LIFETIME_QUESTS.map(q => lifetimeRow(q, stats)).join("")}
  <h3>Achievements (${got.length}/${R.visibleAchievements(g.achievements).length})</h3><div class="ach-grid">${got.map(a => achievementCard(a, g.achievements[a.id])).join("") || `<p class="muted">None yet.</p>`}</div>
  <h3>Recent workouts</h3>${recent.map(s => `<details class="ses"><summary><b>${esc(s.programName || "Workout")}</b> <small>${new Date(s.date).toLocaleDateString()} · ${(s.exercises || []).length} exercises</small></summary>
    ${(s.exercises || []).map(e => `<p class="caption"><b>${esc(e.name)}</b>: ${(e.sets || []).filter(x => x.completed !== false).map(x => x.durationSecs ? `${x.durationSecs}s` : `${x.reps}×${fmtWeight(x.weight || 0, unit)}`).join(", ")}${e.safety?.length ? ` · ${I("shield")} ${e.safety.length}` : ""}</p>`).join("")}</details>`).join("") || `<p class="muted">No workouts yet.</p>`}
  <p class="caption">Everyone in your household can see everyone's training: full transparency.</p></div></div>`;
}

/** Sleep is a daily quest (7.78.0): log last night here; the backend estimate learns from claims and silence. Lives on Home. */
export function sleepQuestCard() {
  const d = loadNutrition(), target = d.settings.sleepTargetHours || 8;
  const nowD = new Date(), todayStr = `${nowD.getFullYear()}-${String(nowD.getMonth() + 1).padStart(2, "0")}-${String(nowD.getDate()).padStart(2, "0")}`; // local day, like the diary
  const est = N.sleepEstimate([...d.sleep, ...d.wearable.filter(w => w.sleepHours).map(w => ({ date: w.date, hours: w.sleepHours, source: "wearable" }))], target, todayStr);
  const claimedToday = d.sleep.some(s => s.date === todayStr);
  return `<section class="card form"><h3>${I("moon")} Sleep — daily quest</h3>
  <p class="caption">${est ? `Estimated sleep: about ${est.hours} h a night. ${esc(est.verdict)}` : `Get ${target} hours of sleep and log it here to claim the quest. Nights you don't claim count as probably short, so the estimate learns your real pattern.`}</p>
  ${claimedToday ? `<p class="caption">Last night's sleep is logged. If it hit ${target} h, claim the XP under Quests.</p>` : `<span class="inline"><input name="sleepHours" type="number" step="0.5" min="1" max="16" placeholder="hours slept"> <button class="btn primary" data-act="sleepLog">Log last night's sleep</button></span>`}</section>`;
}
