// views-community.mjs — Community tab (CommunityView / SocialTabView) and Gym Party (GymParty.swift on the web).
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon, icon as I, drawIcon, stripEmoji } from "./icons.mjs";
// Guild emblems (7.56.0): picked from the app's own icons, stored by name. Older guilds that saved an emoji still draw the matching icon.
const GUILD_EMBLEMS = [["castle", "Castle"], ["shield", "Shield"], ["crown", "Crown"], ["flame", "Flame"], ["swords", "Swords"], ["trophy", "Trophy"], ["bolt", "Bolt"], ["mountain", "Mountain"]];
import { store, ui, persist, cur, T, G, unit, now, esc, fmt, plural, note, actions, render, onAfterRender, openSheet, closeSheet, val, checked, api, syncSocialProfile } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import * as GP from "./gym-party.mjs";
import { KUDOS } from "./social.mjs";
import { fmtWeight } from "./tools.mjs";
import { encodeCard, decodeCard, cardLink } from "./player-card.mjs";
import { tierForXp, xpRequiredForTier, rewardFor, seasonAt } from "./seasons.mjs";
import { badge, title, questRow, stepper } from "./app.mjs";
import qrcode from "./qrcode.mjs";
import * as PG from "./program-generator.mjs";
import { cardGoalLevels, cardGoalChips } from "./views-goals.mjs";

/** Feed reactions: the keys the server stores are the old emoji (kept so earlier reactions still count); the app draws its own icon for each. */
const REACTS = ["\u{1F44F}", "\u{1F525}", "\u{1F4AA}"];
const REACT_LABEL = { "\u{1F44F}": "Applause", "\u{1F525}": "Fire", "\u{1F4AA}": "Strong" };
const SECTIONS = [["feed", "Feed", "bolt"], ["leaderboard", "Leaderboard", "trophy"], ["friends", "Friends", "people"], ["rivals", "Rivals", "versus"], ["party", "Gym Party", "broadcast"], ["guild", "Guild", "castle"], ["season", "Season", "calendar"], ["challenges", "Challenges", "swords"], ["quests", "Quests", "check"], ["share", "Share", "share"]];

/** Builds this player's PlayerCard (SocialCore.swift keys). */
export async function myCardCode() {
  const p = cur(), g = G(), t = now();
  const week = T().sessions.filter(s => R.weekKey(Math.floor(new Date(s.date) / 1000)) === R.weekKey(t));
  const prs = Object.entries(g.records || {}).map(([k, r]) => ({ x: k, w: Math.max(0, ...Object.entries(r).map(([reps, w]) => R.e1rm(w, Number(reps)))) })).sort((a, b) => b.w - a.w).slice(0, 5);
  const raid = L.currentRaid(store, p.id, t);
  return encodeCard({ v: 1, id: p.id, n: p.name, sy: L.SYMBOLS[p.symbol % 16], ci: p.colorIndex, l: g.level, xp: g.xp, c: L.heroClassFor(g), ti: g.title || undefined,
    wk: R.weekKey(t), wv: week.reduce((v, s) => v + s.exercises.filter(e => !e.ramp).reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.completed ? x.reps * x.weight : 0), 0), 0), 0), ww: week.length,
    s: g.streak.current, ls: g.streak.longest, tw: g.totalWorkouts, rd: raid.damage[p.id] || 0, pr: prs, gl: cardGoalLevels(PG.normalizeAnswers(T().programming || {}), g.isPublic), t });
}
function addRival(card, source) {
  const i = store.rivals.findIndex(r => r.card.id === card.id);
  const entry = { card, source, addedAt: Date.now() };
  if (i >= 0) store.rivals[i] = entry; else store.rivals.push(entry);
  persist();
}

// ---------- QR (qrcode-generator 1.4.4, MIT, vendored in qrcode.mjs: works offline, no CDN) ----------
export function qrSvg(text) { const q = qrcode(0, "M"); q.addData(text); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
function paintQR() {
  globalThis.document?.querySelectorAll("[data-qr]").forEach(el => {
    if (el.dataset.painted === el.dataset.qr && el.querySelector("svg")) return;
    try { el.innerHTML = qrSvg(el.dataset.qr); el.dataset.painted = el.dataset.qr; } catch { el.innerHTML = `<small>QR couldn't be drawn. Use the code.</small>`; }
  });
}
onAfterRender(paintQR);

// ---------- Gym Party controller ----------
const party = ui.party = { active: false, mode: null, code: null, members: [], boss: null, hits: [], seq: 0, status: null, fails: 0, timer: null, picker: null };
function partyRender() { if (ui.tab === "community" && ui.community === "party") render(); }
function startPolling() {
  clearTimeout(party.timer);
  if (!party.active || party.mode !== "remote") return;
  const interval = document.hidden ? 10000 : 2000;
  party.timer = setTimeout(async () => {
    // Re-render only when something changed: a full re-render every poll would eat taps mid-click and reset the steppers.
    const sig = () => JSON.stringify([party.seq, party.members.map(m => m.userId), party.boss, party.hits.length, party.status, party.active]);
    const before = sig();
    try {
      const r = await api(`party/state?code=${party.code}&since=0`);
      await absorb(r.party); party.fails = 0; if (party.status === "Reconnecting…") party.status = null;
    } catch (e) {
      if (e.status === 404 || e.status === 403) { party.status = "The party ended."; party.active = false; partyRender(); return; }
      if (++party.fails >= 2) party.status = "Reconnecting…";
    }
    if (sig() !== before) partyRender();
    startPolling();
  }, interval);
}
async function absorb(p) {
  const before = party.boss?.defeatedAt;
  Object.assign(party, { code: p.code, members: p.members, boss: p.boss, hits: p.hits, seq: p.seq });
  for (const m of p.members) if (m.card && m.userId !== ui.user?.id) { try { addRival(await decodeCard(m.card), "party"); } catch {} }
  if (p.boss?.defeatedAt && !before) defeatedEvent();
}
function defeatedEvent() {
  const names = party.members.map(m => m.name).filter(n => n !== myPartyName());
  L.post(store, cur().id, "raid_defeated", `Gym Party defeated ${party.boss.name}: ${[myPartyName(), ...names].join(", ")}.`, now());
  persist();
}
const myPartyName = () => (party.mode === "remote" ? (ui.user?.display_name || cur()?.name) : cur()?.name) || "Player";

async function startRemote(code) {
  if (!cur()) { party.status = "Pick a player first."; return partyRender(); }
  if (!ui.user) { party.status = "Sign in with your BatesAI account to party with friends on other devices."; party.offerLocal = true; return partyRender(); }
  party.status = code ? "Joining…" : "Starting…"; partyRender();
  try {
    let card = null; try { card = await myCardCode(); } catch {}
    const name = ui.user.display_name;
    const r = code ? await api("party/join", "POST", { code, card, name }) : await api("party/create", "POST", { card, name });
    Object.assign(party, { active: true, mode: "remote", status: null, offerLocal: false });
    await absorb(r.party); startPolling();
  } catch (e) { party.status = e.message; party.offerLocal = true; }
  partyRender();
}
function startLocal() {
  if (!cur()) { party.status = "Pick a player first."; return partyRender(); }
  clearTimeout(party.timer);
  Object.assign(party, { active: true, mode: "local", code: null, members: store.players.map(p => ({ userId: p.id, name: p.name })), boss: null, hits: [], status: null, offerLocal: false, picker: cur().id });
  partyRender();
}
async function summon() {
  if (party.mode === "remote") { const r = await api("party/summon", "POST", { code: party.code }); await absorb(r.party); }
  else { const b = R.bossForWeek(now()); party.boss = { raidId: crypto.randomUUID(), bossId: b.id, name: b.name, symbol: b.symbol, hp: GP.partyHP(party.members.length), damage: 0, defeatedAt: null }; party.hits = []; }
  partyRender();
}
/** GymParty.setLogged: every completed set while active, boss alive, reps > 0. */
export async function partyHit(weight, reps, exercise, playerName) {
  if (!party.active || !party.boss || party.boss.defeatedAt || !(reps > 0)) return;
  const id = crypto.randomUUID();
  if (party.mode === "remote") {
    try { const r = await api("party/hit", "POST", { code: party.code, id, exercise, weight, reps }); await absorb(r.party); } catch (e) { note(e.message); }
  } else {
    const hit = { id, player: playerName || cur().name, exercise, damage: GP.hitDamage(weight, reps), at: now() };
    const { party: next, defeatedNow } = GP.applyHits(party, [hit], now());
    Object.assign(party, { boss: next.boss, hits: next.hits });
    if (defeatedNow) defeatedEvent();
  }
  partyRender();
}
ui.onSetLogged = (w, r, ex) => partyHit(w, r, ex);
async function leave() {
  clearTimeout(party.timer);
  if (party.mode === "remote" && party.code) try { await api("party/leave", "POST", { code: party.code }); } catch {}
  Object.assign(party, { active: false, mode: null, code: null, members: [], boss: null, hits: [], status: null });
  partyRender();
}
document.addEventListener?.("visibilitychange", () => { if (party.active && party.mode === "remote") startPolling(); });

function partyPane() {
  const p = party;
  const boardRows = GP.leaderboard(p.hits).map(r => `<div class="row-between"><span>${esc(r.player)}</span><b>${fmt(r.damage)}</b></div>`).join("");
  const memberCount = p.members.length || 1;
  return `<section class="card"><h3>${I("broadcast")} Gym Party</h3><p class="muted">Friends join with a QR code or a 6-character code and trade player cards. Summon a boss and every set anyone completes hits it live.</p>
  ${!p.active ? `${ui.pendingParty && !ui.user ? `<div class="banner"><div><b>Join party ${esc(ui.pendingParty)}</b><small>Sign in with your BatesAI account and you'll join automatically.</small></div><a class="btn primary" href="${esc(GP.partyLink(ui.pendingParty).replace("https://batesai.org", ""))}">Sign in to join</a></div>` : ""}<button class="btn primary" data-act="partyStart">Start Gym Party</button>
    <div class="row2"><input name="partyCode" placeholder="Join code" maxlength="6" autocapitalize="characters" autocomplete="off" value="${esc(ui.pendingParty || "")}"><button class="btn" data-act="partyJoin">Join</button></div>
    <button class="btn link" data-act="partyLocal">Start an offline party on this device instead</button>`
  : `<div class="row-between"><span>${plural(memberCount, "player")} in party</span><button class="btn danger" data-act="partyLeave">Leave party</button></div>
    ${p.mode === "remote" ? `<div class="joincode"><div class="qr" data-qr="${esc(GP.partyLink(p.code))}"></div><div><small>Join code</small><b class="code">${esc(p.code)}</b><div class="row-wrap"><button class="btn sm" data-act="partyShare">Share link</button><button class="btn sm" data-act="partyCopy">Copy link</button></div><small class="caption">Scanning signs in with Google and joins this party.</small></div></div>` : `<p class="caption">Offline party on this device</p>`}
    <ul class="list">${p.members.map(m => `<li><span>${esc(m.name)}</span>${m.card ? "" : ""}</li>`).join("")}</ul>`}
  ${p.status ? `<p class="caption">${esc(p.status)}</p>` : ""}${p.offerLocal && !p.active ? `<button class="btn" data-act="partyLocal">Start an offline party on this device instead</button>` : ""}</section>
  ${p.active ? `<section class="card"><h3>${I("burst")} Co-op boss</h3>${p.boss ? `<div class="boss"><span class="boss-sym">${esc(p.boss.symbol)}</span><div><b>${esc(p.boss.name)}</b><small>${p.boss.defeatedAt ? `<span class="green">Defeated!</span>` : `${fmt(GP.hpRemaining(p.boss))} / ${fmt(p.boss.hp)} HP`}</small></div></div>
    <div class="bar red"><span style="width:${(GP.hpRemaining(p.boss) / p.boss.hp) * 100}%"></span></div>${boardRows}<hr>
    <p class="caption">Sets you complete in a workout hit the boss automatically. Training without the app's workout screen? Log a set here:</p>
    ${p.mode === "local" ? `<label class="field">Whose set?<select name="partyWho">${store.players.map(x => `<option value="${x.id}" ${x.id === p.picker ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select></label>` : ""}
    <div class="row-wrap">${stepper("partyW", 135, 0, 1000, 5, v => `${v} lb`)}${stepper("partyR", 8, 1, 100, 1, v => `${v} reps`)}</div>
    <button class="btn primary" data-act="partyLog" ${p.boss.defeatedAt ? "disabled" : ""}>${I("bolt")} Log set</button>${p.boss.defeatedAt ? `<button class="btn" data-act="partySummon">New boss</button>` : ""}`
    : `<p class="muted">No boss yet. Anyone in the party can summon this week's boss; HP scales with party size.</p><button class="btn primary" data-act="partySummon">${I("flame")} Summon boss</button>`}</section>` : ""}`;
}

// ---------- Server-backed data (signed in) ----------
/** Loads /api/endgame/<path> once into ui.srv[key]; null while loading, {error} on failure. */
function srv(key, path) {
  const c = (ui.srv ||= {});
  if (!(key in c)) { c[key] = null; api(path).then(r => { c[key] = r; render(); }).catch(e => { c[key] = { error: e.message }; render(); }); }
  return c[key];
}
const refresh = (...keys) => { for (const k of keys) delete (ui.srv ||= {})[k]; render(); };
/** Drop cached leaderboard pages so blocks take effect on next view. */
const purgeBoards = () => { for (const k of Object.keys(ui.srv || {})) if (k.startsWith("lb:")) delete ui.srv[k]; };
const loading = what => `<p class="muted"><span class="spinner"></span> Loading ${what}…</p>`;
const srvError = (r, key) => `<p class="error">${esc(r.error)}</p><button class="btn sm" data-act="srvRetry" data-k="${key}">Retry</button>`;
const SYNC_NOTE = "Synced automatically from workouts logged under your BatesAI account.";
const BOARD = [["relVolume", "Volume ÷ bodyweight"], ["days", "Training days"], ["dots", "DOTS"]];
const CHALLENGE_LABELS = { relVolume: "Volume ÷ bodyweight", dots: "DOTS", days: "Training days" };

// ---------- Panes ----------
function header() {
  const p = cur(), g = G(), cls = R.HERO_CLASSES[L.heroClassFor(g)];
  return `<div class="pcard-head">${badge(p, 48)}<div><b>${esc(p.name)}</b><small>Level ${g.level} · ${esc(g.title || R.rankBand(g.level))} · ${cls[0]} ${cls[2]}</small></div><div class="right"><b>${I("flame")} ${g.streak.current}</b><small>${I("snowflake", { cls: "ico-sm" }).repeat(g.streak.freezes)}</small></div></div>`;
}
function feedPane() {
  const scope = ui.user ? (ui.feedScope || "online") : "device";
  const scopeBar = ui.user ? `<div class="seg">${[["online", "Friends & Guild"], ["device", "This device"]].map(([v, l]) => `<label><input type="radio" name="feedScope" value="${v}" ${v === scope ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>` : "";
  if (scope === "online") {
    const r = srv("feed", "social/feed"), u = unit();
    return `<section class="card">${scopeBar}${!r ? loading("feed") : r.error ? srvError(r, "feed") : r.events?.length ? r.events.map(e => {
      const volLb = Math.round((Number(e.volumeKg) || 0) * 2.20462262);
      const kudos = e.kudos || {};
      return `<div class="feed"><div><b>${esc(e.name)}</b>${e.mine ? " (you)" : ""} finished <b>${esc(e.title || "Workout")}</b> — ${plural(e.sets || 0, "set")} · ${fmtWeight(volLb, u)}${e.prs?.length ? ` <span class="tag green">${I("trophy")} ${plural(e.prs.length, "PR")}</span>` : ""}<small>${new Date(e.at).toLocaleString()}</small></div>
      <div class="reacts">${KUDOS.map(k => `<button class="${e.myKudos === k ? "on" : ""}" data-act="onlineKudos" data-id="${esc(e.id)}" data-e="${esc(k)}" ${e.mine ? "disabled title=\"Can't react to your own workout\"" : ""}>${k} ${kudos[k] || ""}</button>`).join("")}${e.mine ? "" : `<details class="menu"><summary aria-label="More">⋯</summary><div><button data-act="onlineReport" data-id="${esc(e.id)}" data-oid="${esc(e.user)}" data-name="${esc(e.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(e.user)}" data-name="${esc(e.name)}">Block ${esc(e.name)}</button></div></details>`}</div></div>`;
    }).join("") : `<p class="muted">No friend or guild workouts in the last 14 days yet. Finish a workout or add friends to light up the feed!</p>`}
    <p class="caption">Live feed across you, your accepted friends and guildmates.</p></section>`;
  }
  const blocked = new Set(store.household.blocked);
  const feed = store.household.feed.filter(f => !blocked.has(f.playerId)).slice(0, ui.feedLimit || 30);
  return `<section class="card">${scopeBar}${feed.length ? feed.map(f => `<div class="feed"><div><button class="linkish" data-act="viewPlayer" data-id="${f.playerId}"><b>${esc(f.name)}</b></button> ${esc(f.text)}<small>${new Date(f.at * 1000).toLocaleString()}</small></div><div class="reacts">${REACTS.map(e => `<button class="${(f.reactions[e] || []).includes(cur().id) ? "on" : ""}" data-act="react" data-id="${f.id}" data-e="${e}" aria-label="${REACT_LABEL[e]}">${I(e)} ${(f.reactions[e] || []).length || ""}</button>`).join("")}<button data-act="comments" data-id="${f.id}">${I("chat")} ${f.comments.length || ""}</button>${f.playerId && f.playerId !== cur().id ? `<details class="menu"><summary aria-label="More">⋯</summary><div><button data-act="reportFeed" data-id="${f.id}">Report…</button><button class="danger" data-act="blockFeed" data-id="${f.id}">Block ${esc(f.name)}</button></div></details>` : ""}</div></div>`).join("") : `<p class="muted">No activity yet. Finish a workout to post the first update.</p>`}
  ${store.household.feed.length > (ui.feedLimit || 30) ? `<button class="btn" data-act="feedMore">Load older activity</button>` : ""}
  ${blocked.size ? `<p class="caption">${plural(blocked.size, "player")} blocked on this device. <button class="btn link" data-act="unblockAll">Unblock all</button></p>` : ""}</section>`;
}
function leaderboardPane() {
  const scope = ui.user ? (ui.lbScope || "friends") : "device";
  const scopeBar = ui.user ? `<div class="seg">${[["friends", "Friends"], ["guild", "Guild"], ["device", "This device"]].map(([v, l]) => `<label><input type="radio" name="lbScope" value="${v}" ${v === scope ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>` : "";
  if (scope !== "device") {
    const metric = ui.lbOnlineMetric || "relVolume", key = `lb:${scope}:${metric}`, r = srv(key, `social/leaderboard?scope=${scope}&metric=${metric}`);
    const fmtV = v => metric === "relVolume" ? (Number(v) || 0).toFixed(1) + "×" : metric === "dots" ? (Number(v) || 0).toFixed(1) : fmt(v || 0);
    const needBw = r?.entries?.some(e => e.me && e.scores?.normalized === false) && T().profile?.weight > 0;
    return `<section class="card">${scopeBar}<div class="seg">${BOARD.map(([v, l]) => `<label><input type="radio" name="lbOnlineMetric" value="${v}" ${v === metric ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
    ${needBw ? `<div class="banner"><div><b>Fair scoring</b><small>Sync your bodyweight (${fmtWeight(T().profile.weight, unit())}) so relative volume and DOTS normalize accurately.</small></div><button class="btn sm primary" data-act="syncSocialBody">Sync now</button></div>` : ""}
    ${!r ? loading("leaderboard") : r.error ? srvError(r, key) : r.inGuild === false ? `<p class="muted">You're not in an online guild yet. Join or start one in Guild.</p>` : r.entries.length ? r.entries.map(e => `<div class="row-between ${e.me ? "me" : ""}"><span>#${e.rank} ${esc(e.name)}${e.me ? " (you)" : ""}${e.scores?.prs ? ` <small class="tag">${I("trophy")} ${e.scores.prs}</small>` : ""}</span><b>${fmtV(e.value)}</b></div>`).join("") : `<p class="muted">No one on this board yet.</p>`}
    <p class="caption">This week's ${scope === "friends" ? "you and your accepted friends" : "guild members"}, from your BatesAI account. ${SYNC_NOTE}</p></section>`;
  }
  const metric = ui.lbMetric || "xp", sid = `s${seasonAt(now()).number}`;
  const score = id => { const g = L.game(store, id); return metric === "xp" ? g.xp : metric === "season" ? g.seasonXP[sid] || 0 : metric === "streak" ? g.streak.current : g.totalVolume; };
  const rows = R.standings(store.players.map(p => ({ id: p.id, name: p.name, score: score(p.id) })));
  return `<section class="card">${scopeBar}<div class="seg">${[["xp", "XP"], ["season", "Season"], ["streak", "Streak"], ["volume", "Volume"]].map(([v, l]) => `<label><input type="radio" name="lbMetric" value="${v}" ${v === metric ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
  ${rows.map(r => `<div class="row-between ${r.id === cur().id ? "me" : ""}"><button class="linkish" data-act="viewPlayer" data-id="${r.id}">#${r.rank} ${esc(r.name)}</button><b>${fmt(r.score)}</b></div>`).join("")}
  <p class="caption">This board ranks the players on this device.${ui.user ? "" : " Sign in with BatesAI to see friend and guild boards."}</p></section>`;
}
function friendsPane() {
  if (!ui.user) return `<section class="card"><h3>Friends</h3><p class="muted">Everyone on this device is already in your household. Sign in with BatesAI to add friends on other devices with a friend code.</p>${store.players.filter(p => p.id !== cur().id).map(p => { const g = L.game(store, p.id); return `<div class="row-between"><button class="av-btn" data-act="viewPlayer" data-id="${p.id}">${badge(p, 32)} ${esc(p.name)}</button><small>Lv ${g.level} · ${R.rankBand(g.level)} · ${R.HERO_CLASSES[L.heroClassFor(g)][2]}</small></div>`; }).join("")}</section>`;
  const s = ui.social;
  if (!s) { api("social").then(r => { ui.social = r; render(); }).catch(e => { ui.social = { error: e.message }; render(); }); return `<section class="card"><p class="muted"><span class="spinner"></span> Loading friends…</p></section>`; }
  if (s.error) return `<section class="card"><p class="error">${esc(s.error)}</p><button class="btn" data-act="reloadSocial">Retry</button></section>`;
  const pending = s.incoming || [], sent = s.outgoing || [], friends = s.friends || [];
  return `<section class="card"><h3>Your friend code</h3><div class="row-between"><b class="code">${esc(ui.user.friend_code)}</b><button class="btn sm" data-act="copyFriendCode">Copy code</button></div><div class="row2"><input name="friendCode" placeholder="Friend code"><button class="btn" data-act="addFriend">Send request</button></div>
  ${pending.length ? `<h4>Requests</h4>${pending.map(f => `<div class="row-between"><span>${esc(f.name)}</span><button class="btn sm" data-act="respondFriend" data-id="${esc(f.id)}" data-ok="1">Accept</button><button class="btn sm" data-act="respondFriend" data-id="${esc(f.id)}" data-ok="0">Decline</button></div>`).join("")}` : ""}
  ${sent.length ? `<h4>Sent</h4>${sent.map(f => `<div class="row-between"><span>${esc(f.name)}</span><small>Pending</small></div>`).join("")}` : ""}
  <p class="caption">Friends, requests and levels come from your BatesAI account.</p><h4>Friends</h4>${friends.map(f => `<div class="row-between"><span><b>${esc(f.name)}</b><small>Lv ${f.level || 1} · ${plural(f.weeklyDays || 0, "day")} this week</small></span><span class="row-end"><button class="btn sm" data-act="duelFriend" data-id="${esc(f.id)}">${I("swords")} Duel</button><details class="menu"><summary aria-label="More">⋯</summary><div><button data-act="onlineReport" data-tid="${esc(f.id)}" data-name="${esc(f.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(f.id)}" data-name="${esc(f.name)}">Block ${esc(f.name)}</button></div></details><button class="btn sm" data-act="removeFriend" data-id="${esc(f.id)}" data-name="${esc(f.name)}" aria-label="Remove friend">×</button></span></div>`).join("") || `<p class="muted">No friends yet.</p>`}
  ${blockPane()}
  </section>`;
}
/** Blocked accounts with unblock controls (server-enforced, cross-device). */
function blockPane() {
  if (!ui.user) return "";
  const r = srv("blocks", "social/blocks");
  if (!r || r.error || !r.blocked?.length) return "";
  return `<h4>Blocked</h4>${r.blocked.map(b => `<div class="row-between"><span><b>${esc(b.name)}</b><small>Their posts and scores are hidden from you</small></span><button class="btn sm" data-act="onlineUnblock" data-id="${esc(b.id)}">Unblock</button></div>`).join("")}`;
}
function rivalsPane() {
  return `<section class="card"><div class="row-end"><button class="btn" data-act="myCard">My player card</button><button class="btn" data-act="addRivalSheet">Add rival</button></div>
  <h3>Rivals board</h3>${store.rivals.length ? store.rivals.map(r => `<div class="row-between"><span>${I(r.card.sy, { fallback: "person" })} ${esc(r.card.n)}</span><small>Lv ${r.card.l} · ${fmt(r.card.wv)} lb this week · ${I("flame")}${r.card.s}</small>${cardGoalChips(r.card.gl).length ? `<small class="goal-chips">${cardGoalChips(r.card.gl).join(" · ")}</small>` : ""}<button class="btn sm" data-act="removeRival" data-id="${esc(r.card.id)}" aria-label="Remove">×</button></div>`).join("")
    : `<p class="muted">No rivals yet. Share your player card, scan a friend's QR code, or join a Gym Party.</p>`}
  <p class="caption">Rival cards are snapshots: ask friends to re-share to update them.</p></section>`;
}
function onlineGuildPane() {
  const r = srv("guild", "guild/status");
  if (!r) return `<section class="card">${loading("guild")}</section>`;
  if (r.error) return `<section class="card">${srvError(r, "guild")}</section>`;
  const tail = `<p class="caption">Online guild on your BatesAI account. <button class="btn link" data-act="guildDevice">Use the on-device guild instead</button></p>`;
  if (!r.guild) return `<section class="card"><h3>Have an invite code?</h3><div class="row2"><input name="oguildCode" placeholder="Invite code" maxlength="16" autocapitalize="characters"><button class="btn" data-act="oJoinGuild">Join</button></div>
    ${r.open?.length ? `<h3>Open guilds</h3>${r.open.map(g => `<div class="row-between"><span>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}<small>${esc(g.motto || "")}</small></span><small>${plural(g.members, "member")}</small><button class="btn sm" data-act="oJoinGuild" data-id="${esc(g.id)}">Join</button></div>`).join("")}` : ""}
    <h3>Start a guild</h3><label class="field">Name<input name="gname" maxlength="32"></label><label class="field">Motto<input name="gmotto" maxlength="80"></label><label class="field">Emblem<select name="gemblem">${GUILD_EMBLEMS.map(([n, l]) => `<option value="${n}">${l}</option>`).join("")}</select></label><label class="toggle"><span>Open: anyone can find and join it</span><input type="checkbox" name="gopen" checked></label><button class="btn primary" data-act="oCreateGuild">Start a guild</button>${tail}</section>${onlineRaidCard()}`;
  const g = r.guild;
  return `<section class="card"><h2>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}</h2><p class="muted">${esc(g.motto || "")}</p><h4>Members</h4>${(g.members || []).map(m => `<div class="row-between"><span>${esc(m.name)}</span><span class="row-end"><small>${esc(m.role)}</small>${m.id ? `<details class="menu"><summary aria-label="More">⋯</summary><div><button data-act="onlineReport" data-tid="${esc(m.id)}" data-name="${esc(m.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(m.id)}" data-name="${esc(m.name)}">Block ${esc(m.name)}</button></div></details>` : ""}</span></div>`).join("")}
    ${g.invite_code ? `<div class="card soft"><small>Invite code</small><b class="code long">${esc(g.invite_code)}</b><p class="caption">Anyone with this code can join, up to 50 members.</p></div>` : ""}<button class="btn danger" data-act="oLeaveGuild">Leave guild</button>${tail}</section>${onlineRaidCard()}`;
}
function onlineRaidCard() {
  const st = srv("raid", "raid/status"), co = srv("raidContrib", "raid/contributors");
  if (!st) return `<section class="card">${loading("raid")}</section>`;
  if (st.error) return `<section class="card">${srvError(st, "raid")}</section>`;
  const boss = R.BOSS_CATALOG.find(b => b.name === st.boss) || R.BOSS_CATALOG[0], left = Math.max(0, st.hp - st.damage);
  const list = co && !co.error ? co.contributors : [];
  return `<section class="card raid" style="--g1:${boss.gradient[0]};--g2:${boss.gradient[1]}"><small>${st.group === "Guild" ? "GUILD RAID" : "SOLO RAID"} · ONLINE</small><div class="boss"><span class="boss-sym">${boss.symbol}</span><div><b>${esc(st.boss)}</b><small>${esc(boss.flavor)}</small></div></div>
  <div class="bar red"><span style="width:${st.hp ? (left / st.hp) * 100 : 0}%"></span></div><small>${left <= 0 ? "DEFEATED" : `${fmt(left)} / ${fmt(st.hp)} HP`}</small>
  ${list.length ? `<h4>Top contributors</h4>${list.slice(0, 5).map(c => `<div class="row-between ${c.me ? "me" : ""}"><span>${esc(c.name)}</span><b>${fmt(c.damage)}</b></div>`).join("")}` : `<p class="caption">No online hits yet this week.</p>`}
  <p class="caption">${SYNC_NOTE}</p></section>`;
}
function guildPane() {
  if (ui.user && !ui.guildDevice) return onlineGuildPane();
  const g = store.household.guild, me = cur().id;
  if (!g) return `<section class="card"><h3>Have an invite code?</h3><div class="row2"><input name="guildCode" placeholder="Invite code" maxlength="6"><button class="btn" data-act="joinGuild">Join</button></div>
  <h3>Start a guild</h3><label class="field">Name<input name="gname" maxlength="32"></label><label class="field">Motto<input name="gmotto" maxlength="80"></label><label class="field">Emblem<select name="gemblem">${GUILD_EMBLEMS.map(([n, l]) => `<option value="${n}">${l}</option>`).join("")}</select></label><label class="toggle"><span>Open: anyone can find and join it</span><input type="checkbox" name="gopen" checked></label><button class="btn primary" data-act="createGuild">Start a guild</button>
  <p class="caption">Guilds here are for the players on this device.${ui.user ? ` <button class="btn link" data-act="guildOnline">Show my online guild</button>` : " Sign in with BatesAI for an online guild with friends on other devices."}</p></section>${raidCard()}`;
  const role = g.members[me];
  return `<section class="card"><h2>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}</h2><p class="muted">${esc(g.motto)}</p><h4>Members</h4>${Object.entries(g.members).map(([id, r]) => { const p = store.players.find(x => x.id === id); return p ? `<div class="row-between"><span>${esc(p.name)}</span><small>${r} · Lv ${L.game(store, id).level}</small></div>` : ""; }).join("")}
  ${!role ? `<button class="btn primary" data-act="joinGuildLocal">Join ${esc(g.name)}</button>` : `<div class="card soft"><small>Invite code</small><b class="code">${esc(g.inviteCode)}</b><p class="caption">Anyone with this code can join, up to 50 members.</p>${role !== "member" ? `<button class="btn sm" data-act="newInvite">New code</button>` : ""}</div><button class="btn danger" data-act="leaveGuild">Leave guild</button>`}</section>${raidCard()}`;
}
function raidCard() {
  const raid = L.currentRaid(store, cur().id, now()), boss = R.BOSS_CATALOG.find(b => b.id === raid.bossID);
  const dmg = Object.values(raid.damage).reduce((a, b) => a + b, 0), left = Math.max(0, raid.hp - dmg);
  const top = Object.entries(raid.damage).sort((a, b) => b[1] - a[1]).slice(0, 5);
  return `<section class="card raid" style="--g1:${boss.gradient[0]};--g2:${boss.gradient[1]}"><small>GUILD RAID</small><div class="boss"><span class="boss-sym">${boss.symbol}</span><div><b>${esc(boss.name)}</b><small>${esc(boss.flavor)}</small></div></div>
  <div class="bar red"><span style="width:${(left / raid.hp) * 100}%"></span></div><small>${raid.defeatedAt ? "DEFEATED" : `${fmt(left)} / ${fmt(raid.hp)} HP`}</small>
  ${top.length ? `<h4>Top contributors</h4>${top.map(([id, d]) => `<div class="row-between"><span>${esc(store.players.find(p => p.id === id)?.name || "Player")}</span><b>${fmt(d)}</b></div>`).join("")}` : `<p class="caption">No damage yet this week. Finish a workout to land the first hit.</p>`}</section>`;
}
function seasonPane() {
  const s = seasonAt(now()), g = G(), sid = `s${s.number}`, xp = g.seasonXP[sid] || 0, tier = tierForXp(xp), claims = g.seasonClaims[sid] || [];
  return `<section class="card"><small>SEASON ${s.number}</small><h2>${esc(s.name.replace(/^Season \d+: /, ""))}</h2><p class="muted">${esc(s.theme)}</p>${!s.active ? `<p class="caption">The season hasn't started yet.</p>` : ""}
  <p>Tier ${tier} · ${fmt(xp)} season XP</p><h4>Reward track</h4>${Array.from({ length: R.TIER_COUNT }, (_, i) => i + 1).map(t => { const r = rewardFor(s.number, t); return `<div class="row-between"><span>Tier ${t}: ${esc(r.label)}</span>${claims.includes(t) ? `<small>Claimed</small>` : t <= tier ? `<button class="btn sm primary" data-act="claimTier" data-t="${t}">Claim</button>` : `<small>Locked until ${fmt(xpRequiredForTier(t))} season XP</small>`}</div>`; }).join("")}
  ${claims.length === R.TIER_COUNT ? `<p>Track complete</p>` : ""}</section>`;
}
function challengesPane() {
  const scope = ui.user ? (ui.chScope || "online") : "device";
  const scopeBar = ui.user ? `<div class="seg">${[["online", "Online duels"], ["device", "This device"]].map(([v, l]) => `<label><input type="radio" name="chScope" value="${v}" ${v === scope ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>` : "";
  if (scope === "online") {
    const r = srv("challenges", "social/challenges");
    if (ui.user && !ui.social) api("social").then(res => { ui.social = res; render(); }).catch(() => {});
    const list = r?.challenges || [], t = now();
    return `<section class="card">${scopeBar}<div class="row-between"><h3>Weekly Friend Duels</h3><button class="btn sm primary" data-act="newOnlineChallenge">${I("swords")} New Duel</button></div>
    ${!r ? loading("challenges") : r.error ? srvError(r, "challenges") : list.length ? list.map(c => {
      const mLabel = CHALLENGE_LABELS[c.metric] || c.metric;
      const fmtScore = v => v == null ? "—" : c.metric === "days" ? fmt(v) : Number(v).toFixed(1);
      const left = Math.max(0, (c.endsAt || t) - t), remain = left > 86400 ? `${Math.ceil(left / 86400)}d left` : `${Math.max(1, Math.ceil(left / 3600))}h left`;
      const myV = Number(c.myScore) || 0, theirV = Number(c.theirScore) || 0, sum = myV + theirV, pct = sum > 0 ? Math.round((myV / sum) * 100) : 50;
      return `<div class="card soft"><div class="row-between"><b>vs ${esc(c.rival?.name || "Friend")} · ${esc(mLabel)}</b><span class="row-end"><small>${c.status === "done" ? (c.outcome === "win" ? `${I("trophy")} Won` : c.outcome === "tie" ? `${I("versus")} Tied` : "Lost") + ` · +${c.rewardXp} XP` : c.status === "declined" ? "Declined" : c.status === "pending" ? "Pending" : remain}</small>${c.rival?.id ? `<details class="menu"><summary aria-label="More">⋯</summary><div><button data-act="onlineReport" data-tid="${esc(c.rival.id)}" data-name="${esc(c.rival.name || "rival")}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(c.rival.id)}" data-name="${esc(c.rival.name || "rival")}">Block ${esc(c.rival.name || "rival")}</button></div></details>` : ""}</span></div>
      ${c.incoming ? `<p class="muted">${esc(c.rival?.name)} challenged you this week (+150 XP to the winner)</p><div class="row-end"><button class="btn sm primary" data-act="respondOnlineChallenge" data-id="${esc(c.id)}" data-ok="1">Accept</button><button class="btn sm" data-act="respondOnlineChallenge" data-id="${esc(c.id)}" data-ok="0">Decline</button></div>`
      : c.status === "pending" ? `<p class="muted">Waiting on ${esc(c.rival?.name)} to accept.</p>`
      : c.status !== "declined" ? `<div class="row-between"><b>You ${fmtScore(c.myScore)}</b><b>${fmtScore(c.theirScore)} ${esc(c.rival?.name)}</b></div><div class="bar h2h"><span style="width:${pct}%"></span></div>` : ""}</div>`;
    }).join("") : `<p class="muted">No friend duels this week. Challenge an accepted friend for +150 XP!</p>`}
    <p class="caption">Weekly duels run Monday–Sunday UTC and score automatically from your synced workouts.</p></section>`;
  }
  const list = store.household.challenges.filter(c => c.members.includes(cur().id));
  return `<section class="card">${scopeBar}<div class="row-between"><h3>Challenges</h3><button class="btn sm" data-act="newChallenge">New</button></div>
  ${list.length ? list.map(c => { const st = challengeStandings(c); const ended = Date.now() / 1000 > c.endsAt; return `<div class="card soft"><b>${esc(c.metric)} · ${c.days} days</b>${c.pending && c.members[1] === cur().id ? `<p>${esc(store.players.find(p => p.id === c.creator)?.name)} challenged you</p><button class="btn sm" data-act="acceptChallenge" data-id="${c.id}">Accept</button><button class="btn sm" data-act="declineChallenge" data-id="${c.id}">Decline</button>` : c.pending ? `<p class="muted">Waiting on ${esc(store.players.find(p => p.id === c.members[1])?.name)}</p>` : st.map(r => `<div class="row-between ${r.id === cur().id ? "me" : ""}"><span>#${r.rank} ${esc(r.name)}${r.id === cur().id ? " (you)" : ""}</span><b>${fmt(r.score)}</b></div>`).join("")}${ended ? `<small>Ended</small>` : ""}</div>`; }).join("") : `<p class="muted">No active challenges</p>`}</section>`;
}
function challengeStandings(c) {
  return R.standings(c.members.map(id => {
    const ses = (store.training[id]?.sessions || []).filter(s => { const t = new Date(s.date) / 1000; return t >= c.startsAt && t <= c.endsAt; });
    const score = c.metric === "Volume" ? ses.reduce((v, s) => v + s.exercises.filter(e => !e.ramp).reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.completed ? x.reps * x.weight : 0), 0), 0), 0) : c.metric === "Workouts" ? ses.length : L.calculateStreak(ses);
    return { id, name: store.players.find(p => p.id === id)?.name || "Player", score };
  }));
}
function questsPane() {
  const page = ui.questPage || "quests", g = G(), srvAch = ui.user ? srv("ach", "social/achievements") : null;
  const onlineQuests = srvAch?.quests?.length ? `<h4>Online Weekly Quests</h4>${srvAch.quests.map(q => `<div class="quest"><div><b>${esc(q.name)}</b><small>${esc(q.desc)}</small><div class="bar"><span style="width:${Math.round((q.progress / Math.max(1, q.goal)) * 100)}%"></span></div></div><div class="right"><small>+${q.xp} XP</small>${q.done ? `<span class="done">Done</span>` : `<small>${fmt(q.progress)}/${fmt(q.goal)}</small>`}</div></div>`).join("")}` : "";
  const onlineAch = srvAch?.achievements?.length ? `<h4>Online Social Achievements</h4>${srvAch.achievements.map(a => `<div class="row-between ${a.unlocked ? "" : "dim"}"><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span><small>${a.unlocked ? "Unlocked" : `+${a.xp} XP`}</small></div>`).join("")}` : "";
  return `<section class="card"><div class="seg"><label><input type="radio" name="questPage" value="quests" ${page === "quests" ? "checked" : ""}><span>Quests</span></label><label><input type="radio" name="questPage" value="ach" ${page === "ach" ? "checked" : ""}><span>Achievements</span></label></div>
  ${page === "quests" ? L.activeQuests(store, cur().id, now()).map(questRow).join("") + onlineQuests + `<p class="caption">Daily and weekly quests pay XP on top of your workouts.</p>`
    : R.ACHIEVEMENTS.map(a => `<div class="row-between ${g.achievements[a.id] ? "" : "dim"}"><span><b>${esc(a.title)}</b><small>${esc(a.desc)} · ${a.rarity}</small></span><small>${g.achievements[a.id] ? "Unlocked" : `+${a.xp} XP`}</small></div>`).join("") + onlineAch}</section>`;
}
function sharePane() {
  return `<section class="card"><h3>Share to Messages, Instagram, Facebook…</h3><p class="muted">Share a card with your level, streak and this week's training.</p><button class="btn primary" data-act="shareSession">Share Card</button></section>`;
}
/** Shown only to the account under review (the server returns the flag to its holder alone). */
function quarantineNote() {
  if (!ui.user || !srv("profile", "social/profile")?.quarantined) return "";
  return `<div class="banner"><div><b>Your workouts and scores are hidden while reports are reviewed</b><small>Other players can't see them in feeds or leaderboards, and kudos and new duels are paused. Your data is unchanged. Questions or an appeal: <a href="mailto:help@batesai.org">help@batesai.org</a>.</small></div></div>`;
}
export function communityView() {
  if (!cur()) return `<div class="page"><p>Pick a player first.</p></div>`;
  const panes = { feed: feedPane, leaderboard: leaderboardPane, friends: friendsPane, rivals: rivalsPane, party: partyPane, guild: guildPane, season: seasonPane, challenges: challengesPane, quests: questsPane, share: sharePane };
  return `<div class="page">${title("Community")}${header()}${quarantineNote()}<nav class="secbar">${SECTIONS.map(([id, l, i]) => `<button class="${ui.community === id ? "on" : ""}" data-act="community" data-s="${id}">${I(i)} ${l}</button>`).join("")}</nav>${(panes[ui.community] || feedPane)()}</div>`;
}

export function communitySheets(s) {
  if (s.name === "myCard") return `<div class="sheet-wrap"><div class="sheet small"><header><h2>My player card</h2><button class="x" data-act="closeSheet">${I("close")}</button></header>${s.code ? `<div class="qr big" data-qr="${esc(cardLink(s.code))}"></div><p class="caption">Friends scan this, open the link, or paste the code in Add rival.</p><button class="btn" data-act="shareCardLink">Share link</button><textarea readonly rows="3">${esc(s.code)}</textarea><p class="caption">Shares your name, level, class, this week's volume, top 5 lifts, streak and your level in each goal (left out if your profile is private). Nothing else.</p>` : `<p><span class="spinner"></span></p>`}</div></div>`;
  if (s.name === "addRival") return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Add rival</h2><button class="x" data-act="closeSheet">${I("close")}</button></header><textarea name="rivalCode" rows="4" placeholder="EGF1.… or https://batesai.org/endgamefitness/#card=…">${esc(s.prefill || "")}</textarea>${s.error ? `<p class="error">${esc(s.error)}</p>` : ""}<div class="row-end"><button class="btn" data-act="pasteRival">Paste</button><button class="btn primary" data-act="saveRival">Add rival</button></div></div></div>`;
  if (s.name === "comments") {
    const f = store.household.feed.find(x => x.id === s.id); if (!f) return "";
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Comments</h2><button class="x" data-act="closeSheet">${I("close")}</button></header>${f.comments.map(c => `<p><b>${esc(c.name)}</b> ${esc(c.text)}</p>`).join("") || `<p class="muted">No comments yet.</p>`}<div class="row2"><input name="comment" maxlength="500" placeholder="Add a comment"><button class="btn" data-act="postComment" data-id="${f.id}">Post</button></div></div></div>`;
  }
  if (s.name === "report") {
    const f = store.household.feed.find(x => x.id === s.id); if (!f) return "";
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Report post</h2><button class="x" data-act="closeSheet">${I("close")}</button></header><p class="muted"><b>${esc(f.name)}</b> ${esc(f.text)}</p>
    ${["Harassment or bullying", "Hate or abuse", "Spam", "Inappropriate name or content", "Other"].map((r, i) => `<label class="check"><input type="radio" name="reportReason" value="${esc(r)}" ${i === 0 ? "checked" : ""}> ${esc(r)}</label>`).join("")}
    <label class="field">Details (optional)<textarea name="reportDetail" maxlength="500" rows="3"></textarea></label><label class="toggle"><span>Also block ${esc(f.name)}</span><input type="checkbox" name="reportBlock" checked></label>
    <p class="caption">Your email app opens with the report addressed to help@batesai.org. Nothing is sent until you send it.</p><footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="sendReport">Report</button></footer></div></div>`;
  }
  if (s.name === "newChallenge") return `<div class="sheet-wrap"><div class="sheet small"><header><h2>New challenge</h2></header><label class="field">Opponent<select name="chOpp"><option value="">Choose…</option>${store.players.filter(p => p.id !== cur().id).map(p => `<option value="${p.id}">${esc(p.name)}</option>`).join("")}</select></label>${store.players.length < 2 ? `<p class="caption">Add a player first.</p>` : ""}
    <label class="field">Metric<select name="chMetric"><option>Volume</option><option>Workouts</option><option>Streak</option></select></label><label class="field">Length<select name="chDays"><option value="3">3d</option><option value="7" selected>7d</option><option value="14">14d</option><option value="30">30d</option></select></label><footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="createChallenge">Create</button></footer></div></div>`;
  if (s.name === "onlineReport") {
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Report ${esc(s.name || "post")}</h2><button class="x" data-act="closeSheet">${I("close")}</button></header>
    ${["Harassment or bullying", "Hate or abuse", "Spam", "Inappropriate name or content", "Cheating or fake workouts", "Other"].map((r, i) => `<label class="check"><input type="radio" name="oreportReason" value="${esc(r)}" ${i === 0 ? "checked" : ""}> ${esc(r)}</label>`).join("")}
    <label class="field">Details (optional)<textarea name="oreportDetail" maxlength="500" rows="3"></textarea></label><label class="toggle"><span>Also block ${esc(s.name || "them")}</span><input type="checkbox" name="oreportBlock" checked></label>
    <p class="caption">Reports are saved for the Endgame team to review. Three reports from accounts at least 7 days old hide an account from feeds and leaderboards, and pause its kudos and duels.</p><footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="onlineSendReport">Report</button></footer></div></div>`;
  }
  if (s.name === "newOnlineChallenge") {
    const friends = ui.social?.friends || [];
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>New Online Duel</h2><button class="x" data-act="closeSheet">${I("close")}</button></header>
    <label class="field">Friend<select name="ochOpp"><option value="">Choose…</option>${friends.map(f => `<option value="${esc(f.id)}" ${f.id === s.opponentId ? "selected" : ""}>${esc(f.name)} (Lv ${f.level || 1})</option>`).join("")}</select></label>
    ${!friends.length ? `<p class="caption">Add an accepted friend in the Friends tab first.</p>` : ""}
    <label class="field">Weekly Metric<select name="ochMetric">${BOARD.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join("")}</select></label>
    <p class="caption">Runs through Sunday night UTC. Winner earns +150 XP!</p>
    <footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="createOnlineChallenge" ${friends.length ? "" : "disabled"}>Send Duel</button></footer></div></div>`;
  }
  return null;
}

const guildCode = () => GP.newCode();
Object.assign(actions, {
  community(el) { ui.community = el.dataset.s; render(); },
  srvRetry(el) { refresh(el.dataset.k); },
  guildDevice() { ui.guildDevice = true; render(); },
  guildOnline() { ui.guildDevice = false; render(); },
  async oCreateGuild() { const name = val("gname").trim(); if (name.length < 3 || name.length > 32) return note("A guild name is 3–32 characters."); try { await api("guild/create", "POST", { name, motto: val("gmotto").trim(), emblem: val("gemblem") || "castle", open: !!document.querySelector('[name="gopen"]')?.checked }); refresh("guild", "raid", "raidContrib"); } catch (e) { note(e.message); } },
  async oJoinGuild(el) { try { await api("guild/join", "POST", el.dataset.id ? { id: el.dataset.id } : { code: val("oguildCode").trim() }); refresh("guild", "raid", "raidContrib"); } catch (e) { note(e.message); } },
  async oLeaveGuild() { if (!confirm("Leave this guild?")) return; try { await api("guild/leave", "POST", {}); refresh("guild", "raid", "raidContrib"); } catch (e) { note(e.message); } },
  async syncSocialBody() { if (await syncSocialProfile()) { note("Bodyweight synced for fair scoring."); refresh("lb:friends:relVolume", "lb:friends:dots", "lb:guild:relVolume", "lb:guild:dots"); } else note("Set your bodyweight in Build Your Program first."); },
  async onlineKudos(el) {
    const id = el.dataset.id, emoji = el.dataset.e;
    try {
      await api("social/kudos", "POST", { eventId: id, emoji });
      refresh("feed", "ach");
    } catch (e) { note(e.message); }
  },
  async copyFriendCode() { try { await navigator.clipboard.writeText(ui.user.friend_code); note("Friend code copied."); } catch { note(`Code: ${ui.user.friend_code}`); } },
  duelFriend(el) { openSheet("newOnlineChallenge", { opponentId: el.dataset.id }); },
  newOnlineChallenge() { if (!ui.social) api("social").then(r => { ui.social = r; render(); }).catch(() => {}); openSheet("newOnlineChallenge", {}); },
  async createOnlineChallenge() {
    const opponentId = val("ochOpp"); if (!opponentId) return note("Pick a friend first.");
    try { await api("social/challenges", "POST", { opponentId, metric: val("ochMetric") || "relVolume" }); closeSheet(); refresh("challenges", "ach"); note("Duel challenge sent!"); } catch (e) { note(e.message); }
  },
  async respondOnlineChallenge(el) {
    try { await api("social/challenges/respond", "POST", { id: el.dataset.id, accept: el.dataset.ok === "1" }); refresh("challenges", "ach"); } catch (e) { note(e.message); }
  },
  onlineReport(el) { openSheet("onlineReport", { eventId: el.dataset.id || null, targetId: el.dataset.oid || el.dataset.tid || null, name: el.dataset.name || "post" }); },
  async onlineSendReport() {
    const s = ui.sheet, reason = document.querySelector('[name="oreportReason"]:checked')?.value || "Other";
    try {
      await api("social/report", "POST", { targetId: s.targetId || undefined, eventId: s.eventId || undefined, reason, detail: val("oreportDetail").trim().slice(0, 500) });
      if (s.targetId && document.querySelector('[name="oreportBlock"]')?.checked) await api("social/block", "POST", { targetId: s.targetId, block: true });
      closeSheet(); purgeBoards(); refresh("feed"); note("Report sent. Thanks for keeping training welcoming.");
    } catch (e) { note(e.message); }
  },
  async onlineBlock(el) {
    if (!confirm(`Block ${el.dataset.name || "this player"}?\n\nTheir posts and scores are hidden from you. In-flight duels finish out; you just won't be matched again.`)) return;
    try { await api("social/block", "POST", { targetId: el.dataset.id, block: true }); purgeBoards(); refresh("feed", "challenges"); note("Blocked."); } catch (e) { note(e.message); }
  },
  async onlineUnblock(el) {
    try { await api("social/block", "POST", { targetId: el.dataset.id, block: false }); refresh("blocks"); purgeBoards(); refresh("feed"); } catch (e) { note(e.message); }
  },
  async removeFriend(el) { if (!confirm(`Remove ${el.dataset.name} from friends?`)) return; try { await api("friends/remove", "POST", { id: el.dataset.id }); ui.social = null; render(); } catch (e) { note(e.message); } },
  blockFeed(el) { const f = store.household.feed.find(x => x.id === el.dataset.id); if (!f || !confirm(`Block ${f.name}?\n\nTheir posts are hidden from you on this device. You can unblock them later.`)) return; if (!store.household.blocked.includes(f.playerId)) store.household.blocked.push(f.playerId); persist(); render(); },
  unblockAll() { store.household.blocked = []; persist(); render(); },
  reportFeed(el) { openSheet("report", { id: el.dataset.id }); },
  sendReport() { const f = store.household.feed.find(x => x.id === ui.sheet.id), reason = document.querySelector('[name="reportReason"]:checked')?.value || "Other", detail = val("reportDetail").trim().slice(0, 500);
    (store.household.reports ||= []).push({ id: crypto.randomUUID(), feedId: f?.id, playerId: f?.playerId, reason, detail, by: cur().id, at: now() });
    if (checked("reportBlock") && f && !store.household.blocked.includes(f.playerId)) store.household.blocked.push(f.playerId);
    persist(); closeSheet();
    const body = encodeURIComponent(`Endgame Fitness report\nReason: ${reason}\nPost: ${f ? `${f.name}: ${f.text}` : "(removed)"}\nDetails: ${detail}`);
    location.href = `mailto:help@batesai.org?subject=${encodeURIComponent("Endgame Fitness report")}&body=${body}`; },
  partyStart() { startRemote(null); },
  partyJoin() { const code = GP.normalizeCode(val("partyCode")); if (!GP.validCode(code)) { party.status = "No party with that code."; return partyRender(); } ui.pendingParty = null; startRemote(code); },
  partyLocal() { startLocal(); },
  partyLeave() { leave(); },
  partySummon() { summon().catch(e => note(e.message)); },
  partyLog() { const who = party.mode === "local" ? store.players.find(p => p.id === val("partyWho")) : null; if (who) party.picker = who.id; partyHit(Number(val("partyW")), Number(val("partyR")), "Manual set", who?.name); },
  async partyCopy() { try { await navigator.clipboard.writeText(GP.partyLink(party.code)); note("Link copied."); } catch { note(`Copy isn't available here. Join code: ${party.code}`); } },
  async partyShare() { const link = GP.partyLink(party.code); try { if (navigator.share) await navigator.share({ title: "Join my Gym Party", text: `Join code ${party.code}`, url: link }); else { await navigator.clipboard.writeText(link); note("Link copied."); } } catch {} },
  react(el) { const f = store.household.feed.find(x => x.id === el.dataset.id), list = (f.reactions[el.dataset.e] ||= []), me = cur().id; const i = list.indexOf(me); if (i >= 0) list.splice(i, 1); else { list.push(me); if (f.playerId !== me) L.advanceQuests(store, me, { reactions: 1 }, now()); } persist(); render(); },
  comments(el) { openSheet("comments", { id: el.dataset.id }); },
  postComment(el) { const f = store.household.feed.find(x => x.id === el.dataset.id), text = val("comment").trim().slice(0, 500); if (text) { f.comments.push({ id: crypto.randomUUID(), playerId: cur().id, name: cur().name, text, at: now() }); persist(); render(); } },
  feedMore() { ui.feedLimit = (ui.feedLimit || 30) + 30; render(); },
  reloadSocial() { ui.social = null; render(); },
  async addFriend() { try { await api("friends", "POST", { code: val("friendCode").trim() }); note("Friend request sent."); ui.social = null; render(); } catch (e) { note(e.message); } },
  async respondFriend(el) { try { await api("friends/respond", "POST", { id: el.dataset.id, accept: el.dataset.ok === "1" }); ui.social = null; render(); } catch (e) { note(e.message); } },
  async myCard() { openSheet("myCard", {}); try { ui.sheet.code = await myCardCode(); render(); setTimeout(paintQR, 0); } catch (e) { note(e.message); } },
  async shareCardLink() { const link = cardLink(ui.sheet.code); try { if (navigator.share) await navigator.share({ title: "My Endgame Fitness player card", url: link }); else { await navigator.clipboard.writeText(link); note("Link copied."); } } catch {} },
  addRivalSheet() { openSheet("addRival", {}); },
  async pasteRival() { try { ui.sheet.prefill = await navigator.clipboard.readText(); render(); } catch { note("Paste isn't available here. Long-press the field to paste."); } },
  async saveRival() { try { const card = await decodeCard(val("rivalCode")); if (card.id === cur().id) throw Error("That's your own card."); addRival(card, "code"); closeSheet(); note(`${card.n} added to Rivals.`); } catch (e) { ui.sheet.error = e.message; ui.sheet.prefill = val("rivalCode"); render(); } },
  removeRival(el) { store.rivals = store.rivals.filter(r => r.card.id !== el.dataset.id); persist(); render(); },
  createGuild() {
    const name = val("gname").trim(); if (name.length < 3 || name.length > 32) return note("A guild name is 3–32 characters.");
    store.household.guild = { id: crypto.randomUUID(), name, motto: val("gmotto").trim(), emblem: val("gemblem") || "castle", ownerID: cur().id, inviteCode: guildCode(), isOpen: !!document.querySelector('[name="gopen"]')?.checked, members: { [cur().id]: "owner" }, createdAt: now() };
    persist(); render();
  },
  joinGuild() { const g = store.household.guild; if (g && GP.normalizeCode(val("guildCode")) === g.inviteCode) { g.members[cur().id] = "member"; persist(); render(); } else note("That invite code doesn't match a guild on this device."); },
  joinGuildLocal() { const g = store.household.guild; if (!g.isOpen) return note("This guild is invite-only. Ask for the code."); g.members[cur().id] = "member"; persist(); render(); },
  newInvite() { if (confirm("Make a new invite code?\n\nThe old code stops working. People already in the guild stay.")) { store.household.guild.inviteCode = guildCode(); persist(); render(); } },
  leaveGuild() { const g = store.household.guild; if (!confirm(`Leave ${g.name}?`)) return; delete g.members[cur().id]; const left = Object.keys(g.members); if (!left.length) store.household.guild = null; else if (g.ownerID === cur().id) { g.ownerID = left[0]; g.members[left[0]] = "owner"; } persist(); render(); },
  claimTier(el) { try { const r = L.claimSeasonTier(store, cur().id, Number(el.dataset.t), now()); persist(); note(`Claimed: ${r.label}`); } catch (e) { note(e.message); } render(); },
  newChallenge() { openSheet("newChallenge"); },
  createChallenge() { const opp = val("chOpp"); if (!opp) return note("Add a friend first."); const t = now(), days = Number(val("chDays")); store.household.challenges.push({ id: crypto.randomUUID(), creator: cur().id, members: [cur().id, opp], metric: val("chMetric"), days, pending: true, startsAt: t, endsAt: t + days * 86400 }); persist(); closeSheet(); },
  acceptChallenge(el) { const c = store.household.challenges.find(x => x.id === el.dataset.id); c.pending = false; c.startsAt = now(); c.endsAt = c.startsAt + c.days * 86400; persist(); render(); },
  declineChallenge(el) { store.household.challenges = store.household.challenges.filter(x => x.id !== el.dataset.id); persist(); render(); },
  async shareSession() {
    const g = G(), p = cur(), cls = R.HERO_CLASSES[L.heroClassFor(g)], u = unit();
    const weekVol = T().sessions.filter(s => R.weekKey(Math.floor(new Date(s.date) / 1000)) === R.weekKey(now())).reduce((v, s) => v + s.exercises.reduce((a, e) => a + e.sets.reduce((b, x) => b + (x.completed ? (x.reps || 0) * (x.weight || 0) : 0), 0), 0), 0);
    const canvas = Object.assign(document.createElement("canvas"), { width: 1080, height: 1080 }), c = canvas.getContext("2d");
    // Forge share card (7.56.0): graphite, an ember rule, drawn icons (never emoji), bundled fonts.
    try { await document.fonts?.load?.('800 64px "EF Display"'); } catch { /* falls back to the system font */ }
    const D = '"EF Display", "EF Text", system-ui, sans-serif', TX = '"EF Text", system-ui, sans-serif';
    const bg = c.createLinearGradient(0, 0, 0, 1080); bg.addColorStop(0, "#1D2027"); bg.addColorStop(1, "#0C0D10");
    c.fillStyle = bg; c.fillRect(0, 0, 1080, 1080);
    const ember = c.createLinearGradient(64, 0, 1016, 0); ember.addColorStop(0, "#FF6A1A"); ember.addColorStop(1, "#FFB238");
    c.fillStyle = ember; c.fillRect(64, 64, 952, 10);
    c.textAlign = "center"; c.fillStyle = "#FF8A2A"; c.font = `700 40px ${TX}`; c.fillText("E N D G A M E   F I T N E S S", 540, 175);
    c.fillStyle = "#F3F1ED"; c.font = `800 112px ${D}`; c.fillText(stripEmoji(p.name).toUpperCase(), 540, 360);
    c.fillStyle = "#9B9DA6"; c.font = `500 46px ${TX}`; c.fillText(stripEmoji(`Level ${g.level} · ${g.title || R.rankBand(g.level)} · ${cls[2]}`), 540, 455);
    c.textAlign = "left"; c.fillStyle = "#F3F1ED"; c.font = `600 52px ${TX}`;
    const line = (ic, text, y) => { drawIcon(c, ic, 150, y - 48, 60); c.fillText(stripEmoji(text), 240, y); };
    line("flame", `${g.streak.current}-day streak · ${g.totalWorkouts} workouts`, 600);
    line("barbell", `${fmtWeight(weekVol, u)} moved this week`, 700);
    if (party.boss?.defeatedAt) line("trophy", `Defeated ${party.boss.name}!`, 800);
    c.textAlign = "center"; c.font = `500 34px ${TX}`; c.fillStyle = "#9B9DA6";
    c.fillText("batesai.org/endgamefitness", 540, 960);
    const blob = await new Promise(r => canvas.toBlob(r, "image/png")), file = new File([blob], "endgame-fitness.png", { type: "image/png" });
    try { if (navigator.canShare?.({ files: [file] })) return await navigator.share({ files: [file], title: "Endgame Fitness" }); } catch { return; }
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "endgame-fitness.png"; a.click();
  },
});
document.addEventListener?.("change", e => {
  if (e.target.name === "feedScope") { ui.feedScope = e.target.value; render(); }
  if (e.target.name === "chScope") { ui.chScope = e.target.value; render(); }
  if (e.target.name === "lbMetric") { ui.lbMetric = e.target.value; render(); }
  if (e.target.name === "lbScope") { ui.lbScope = e.target.value; render(); }
  if (e.target.name === "lbOnlineMetric") { ui.lbOnlineMetric = e.target.value; render(); }
  if (e.target.name === "questPage") { ui.questPage = e.target.value; render(); }
});

/** ?party=CODE (QR / sign-in return) or legacy #party=CODE joins once signed in, then the param is stripped; #card=EGF1… opens Add rival. */
export function handleDeepLinks() {
  const code = GP.readPartyParam(location.search, location.hash);
  if (code) { ui.pendingParty = code; history.replaceState(null, "", location.pathname + GP.stripPartyParams(location.search, location.hash)); }
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.get("card")) ui.pendingCard = h.get("card");
  if (ui.stage !== "app" || !cur()) return;
  if (ui.pendingParty) {
    ui.tab = "community"; ui.community = "party";
    if (ui.user && !party.active) { const c = ui.pendingParty; ui.pendingParty = null; startRemote(c); } else render();
  } else if (ui.pendingCard) {
    const c = ui.pendingCard; ui.pendingCard = null; history.replaceState(null, "", location.pathname + location.search);
    ui.tab = "community"; ui.community = "rivals"; openSheet("addRival", { prefill: c });
  }
}
