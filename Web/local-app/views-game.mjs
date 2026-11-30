// views-game.mjs — Quests tab (today's quests + ranked lifetime quests) and Achievements tab.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { store, cur, T, G, now, esc, fmt } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import * as LQ from "./lifetime-quests.mjs";
import { title, questRow } from "./app.mjs";

const RARITY = { common: "#8E8E93", rare: "#54ABED", epic: "#9466ED", legendary: "#FF9966" };
const short = n => n >= 1e6 ? `${+(n / 1e6).toFixed(n % 1e6 ? 1 : 0)}M` : n >= 1e4 ? `${+(n / 1e3).toFixed(n % 1e3 ? 1 : 0)}k` : fmt(n);

export function lifetimeRow(q, stats) {
  const v = stats[q.key], r = LQ.questRank(q, v);
  return `<div class="lq"><span class="lq-ic" aria-hidden="true">${q.icon}</span><div class="lq-body"><div class="row-between"><b>${esc(q.title)}</b><span class="lq-rank">Rank ${r.rank}/10</span></div>
  <small>${esc(q.desc)}: ${short(Math.round(v))} ${esc(q.unit)}${r.next != null ? ` · next rank at ${short(r.next)} (+${LQ.RANK_XP(r.rank + 1)} XP)` : " · max rank"}</small>
  <div class="bar"><span style="width:${Math.round(r.progress * 100)}%"></span></div>
  <div class="lq-pips" aria-hidden="true">${q.ranks.map((x, i) => `<i class="${i < r.rank ? "on" : ""}" title="Rank ${i + 1}: ${short(x)}"></i>`).join("")}</div></div></div>`;
}
export function questsView() {
  const p = cur(); if (!p) return `<div class="page">${title("Quests")}<p>Pick a player first.</p></div>`;
  const qs = L.activeQuests(store, p.id, now()), stats = LQ.lifetimeStats(G(), T().sessions);
  return `<div class="page">${title("Quests")}
  <section class="card"><h3>☀️ Daily Quests</h3>${qs.filter(q => q.kind === "daily").map(questRow).join("")}<p class="caption">New ones every day.</p></section>
  <section class="card"><h3>📆 Weekly Quests</h3>${qs.filter(q => q.kind === "weekly").map(questRow).join("")}</section>
  <section class="card"><h3>🏔️ Lifetime Quests</h3><p class="caption">Ten ranks each. Every rank pays XP; rank 10 takes about ten years of steady training.</p>${LQ.LIFETIME_QUESTS.map(q => lifetimeRow(q, stats)).join("")}</section></div>`;
}
export function latestAchievement(g) {
  const [id, at] = Object.entries(g.achievements || {}).sort((a, b) => b[1] - a[1])[0] || [];
  return id ? { a: R.ACHIEVEMENTS.find(x => x.id === id), at } : null;
}
export function achievementCard(a, at) {
  return `<div class="ach ${at ? "on" : ""}" style="--c:${RARITY[a.rarity]}"><span class="ach-ic" aria-hidden="true">${at ? "🏅" : "🔒"}</span><div><b>${esc(a.title)}</b><small>${esc(a.desc)}</small><small class="ach-meta">${a.rarity} · +${a.xp} XP${at ? ` · ${new Date(at * 1000).toLocaleDateString()}` : ""}</small></div></div>`;
}
export function achievementsView() {
  const g = G(), got = R.ACHIEVEMENTS.filter(a => g.achievements?.[a.id]).length;
  return `<div class="page">${title("Achievements")}<section class="card"><p class="muted">${got} of ${R.ACHIEVEMENTS.length} unlocked</p>
  <div class="ach-grid">${[...R.ACHIEVEMENTS].sort((a, b) => (!!g.achievements?.[b.id]) - (!!g.achievements?.[a.id])).map(a => achievementCard(a, g.achievements?.[a.id])).join("")}</div></section></div>`;
}
