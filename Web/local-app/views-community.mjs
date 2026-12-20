// views-community.mjs — Community tab (CommunityView / SocialTabView): friends first, then feed, leaderboard, guild, season and quests.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon, icon as I } from "./icons.mjs";
// Guild emblems (7.56.0): picked from the app's own icons, stored by name. Older guilds that saved an emoji still draw the matching icon.
const GUILD_EMBLEMS = [["castle", "Castle"], ["shield", "Shield"], ["crown", "Crown"], ["flame", "Flame"], ["swords", "Swords"], ["trophy", "Trophy"], ["bolt", "Bolt"], ["mountain", "Mountain"]];
import { store, ui, persist, cur, T, G, unit, now, esc, fmt, plural, note, actions, render, openSheet, closeSheet, val, checked, api, syncSocialProfile } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import { KUDOS } from "./social.mjs";
import { fmtWeight } from "./tools.mjs";
import { tierForXp, xpRequiredForTier, rewardFor, seasonAt } from "./seasons.mjs";
import { HOME, inviteLink, share, shareNote, pendingInvite, clearInvite } from "./share.mjs";
import { badge, title, questRow } from "./app.mjs";

/** Feed reactions: the keys the server stores are the old emoji (kept so earlier reactions still count); the app draws its own icon for each. */
const REACTS = ["\u{1F44F}", "\u{1F525}", "\u{1F4AA}"];
const REACT_LABEL = { "\u{1F44F}": "Applause", "\u{1F525}": "Fire", "\u{1F4AA}": "Strong" };
const SECTIONS = [["friends", "Friends", "people"], ["feed", "Feed", "bolt"], ["leaderboard", "Leaderboard", "trophy"], ["guild", "Guild", "castle"], ["season", "Season", "calendar"], ["quests", "Quests", "check"]];
/** Simplified in 7.60.0: player cards, QR share, Gym Party, raid bosses and challenges were removed. Old saved values
 *  (ui.community = "rivals" | "party" | "challenges" | "share") fall back to Friends. */
export const COMMUNITY_SECTIONS = SECTIONS.map(([id]) => id);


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
/** Friends (7.60.0): the heart of Community. Signed in, friends come from the BatesAI account, most active first,
 *  with requests and the add-a-friend code below; signed out, it lists the other players on this device. */
function friendsPane() {
  if (!ui.user) {
    const others = store.players.filter(p => p.id !== cur().id);
    return `<section class="card"><h3>${I("people")} Friends</h3><p class="muted">Sign in with BatesAI to add friends on other devices with a friend code. Everyone on this device already trains with you.</p>
    <button class="btn sm" data-act="inviteFriend">${I("share")} Share Endgame</button>
    ${others.map(p => { const g = L.game(store, p.id); return `<div class="row-between friend"><button class="av-btn" data-act="viewPlayer" data-id="${p.id}">${badge(p, 32)} ${esc(p.name)}</button><small>Lv ${g.level} · ${R.rankBand(g.level)}</small></div>`; }).join("") || `<p class="caption">Add players on this device from the player menu.</p>`}</section>`;
  }
  const s = ui.social;
  if (!s) { api("social").then(r => { ui.social = r; render(); }).catch(e => { ui.social = { error: e.message }; render(); }); return `<section class="card"><p class="muted"><span class="spinner"></span> Loading friends…</p></section>`; }
  if (s.error) return `<section class="card"><p class="error">${esc(s.error)}</p><button class="btn" data-act="reloadSocial">Retry</button></section>`;
  const pending = s.incoming || [], sent = s.outgoing || [];
  const friends = (s.friends || []).slice().sort((a, b) => (b.weeklyDays || 0) - (a.weeklyDays || 0) || (b.level || 1) - (a.level || 1) || String(a.name).localeCompare(String(b.name)));
  const active = friends.filter(f => f.weeklyDays > 0).length;
  const row = f => `<div class="row-between friend"><span class="friend-who"><span class="friend-sym">${I("person")}</span><span><b>${esc(f.name)}</b><small>Lv ${f.level || 1} · ${f.weeklyDays ? `${plural(f.weeklyDays, "day")}, ${plural(f.weeklySets || 0, "set")} this week` : "Not trained yet this week"}</small></span></span>
    <details class="menu"><summary aria-label="Options for ${esc(f.name)}">${I("more")}</summary><div><button data-act="removeFriend" data-id="${esc(f.id)}" data-name="${esc(f.name)}">Remove friend</button><button data-act="onlineReport" data-tid="${esc(f.id)}" data-name="${esc(f.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(f.id)}" data-name="${esc(f.name)}">Block ${esc(f.name)}</button></div></details></div>`;
  const blocked = blockPane();
  return `<section class="card"><div class="row-between"><h3>${I("people")} Friends</h3>${friends.length ? `<small>${active} of ${friends.length} trained this week</small>` : ""}</div>
  ${friends.length ? friends.map(row).join("") : `<p class="muted">No friends yet. Send your friend code to someone you train with, or enter theirs below.</p>`}</section>
  ${pending.length ? `<section class="card"><h3>${I("plus")} Friend requests</h3>${pending.map(f => `<div class="row-between friend"><b>${esc(f.name)}</b><span class="row-end"><button class="btn sm primary" data-act="respondFriend" data-id="${esc(f.id)}" data-ok="1">${I("check")} Accept</button><button class="btn sm" data-act="respondFriend" data-id="${esc(f.id)}" data-ok="0">Decline</button></span></div>`).join("")}</section>` : ""}
  <section class="card"><h3>${I("share")} Add a friend</h3>${pendingInvite() && pendingInvite() !== ui.user.friend_code ? `<p class="caption"><b>A friend invited you.</b> Their code is filled in below: send the request to train together.</p>` : ""}<div class="row-between"><span><small>Your friend code</small><b class="code">${esc(ui.user.friend_code)}</b></span><span class="row-end"><button class="btn sm primary" data-act="inviteFriend">${I("share")} Invite a friend</button><button class="btn sm" data-act="copyFriendCode">Copy code</button></span></div><div class="row2"><input name="friendCode" placeholder="Their friend code" autocomplete="off" value="${esc(pendingInvite() && pendingInvite() !== ui.user.friend_code ? pendingInvite() : "")}"><button class="btn primary" data-act="addFriend">Send request</button></div>
  ${sent.length ? `<h4>Waiting for a reply</h4>${sent.map(f => `<div class="row-between friend"><span>${esc(f.name)}</span><small>Request sent</small></div>`).join("")}` : ""}
  <p class="caption">Friends, requests and levels come from your BatesAI account.</p></section>
  ${blocked ? `<section class="card">${blocked}</section>` : ""}`;
}
/** Blocked accounts with unblock controls (server-enforced, cross-device). */
function blockPane() {
  if (!ui.user) return "";
  const r = srv("blocks", "social/blocks");
  if (!r || r.error || !r.blocked?.length) return "";
  return `<h4>Blocked</h4>${r.blocked.map(b => `<div class="row-between"><span><b>${esc(b.name)}</b><small>Their posts and scores are hidden from you</small></span><button class="btn sm" data-act="onlineUnblock" data-id="${esc(b.id)}">Unblock</button></div>`).join("")}`;
}
function onlineGuildPane() {
  const r = srv("guild", "guild/status");
  if (!r) return `<section class="card">${loading("guild")}</section>`;
  if (r.error) return `<section class="card">${srvError(r, "guild")}</section>`;
  const tail = `<p class="caption">Online guild on your BatesAI account. <button class="btn link" data-act="guildDevice">Use the on-device guild instead</button></p>`;
  if (!r.guild) return `<section class="card"><h3>Have an invite code?</h3><div class="row2"><input name="oguildCode" placeholder="Invite code" maxlength="16" autocapitalize="characters"><button class="btn" data-act="oJoinGuild">Join</button></div>
    ${r.open?.length ? `<h3>Open guilds</h3>${r.open.map(g => `<div class="row-between"><span>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}<small>${esc(g.motto || "")}</small></span><small>${plural(g.members, "member")}</small><button class="btn sm" data-act="oJoinGuild" data-id="${esc(g.id)}">Join</button></div>`).join("")}` : ""}
    <h3>Start a guild</h3><label class="field">Name<input name="gname" maxlength="32"></label><label class="field">Motto<input name="gmotto" maxlength="80"></label><label class="field">Emblem<select name="gemblem">${GUILD_EMBLEMS.map(([n, l]) => `<option value="${n}">${l}</option>`).join("")}</select></label><label class="toggle"><span>Open: anyone can find and join it</span><input type="checkbox" name="gopen" checked></label><button class="btn primary" data-act="oCreateGuild">Start a guild</button>${tail}</section>`;
  const g = r.guild;
  return `<section class="card"><h2>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}</h2><p class="muted">${esc(g.motto || "")}</p><h4>Members</h4>${(g.members || []).map(m => `<div class="row-between"><span>${esc(m.name)}</span><span class="row-end"><small>${esc(m.role)}</small>${m.id ? `<details class="menu"><summary aria-label="More">⋯</summary><div><button data-act="onlineReport" data-tid="${esc(m.id)}" data-name="${esc(m.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(m.id)}" data-name="${esc(m.name)}">Block ${esc(m.name)}</button></div></details>` : ""}</span></div>`).join("")}
    ${g.invite_code ? `<div class="card soft"><small>Invite code</small><b class="code long">${esc(g.invite_code)}</b><p class="caption">Anyone with this code can join, up to 50 members.</p></div>` : ""}<button class="btn danger" data-act="oLeaveGuild">Leave guild</button>${tail}</section>`;
}
function guildPane() {
  if (ui.user && !ui.guildDevice) return onlineGuildPane();
  const g = store.household.guild, me = cur().id;
  if (!g) return `<section class="card"><h3>Have an invite code?</h3><div class="row2"><input name="guildCode" placeholder="Invite code" maxlength="6"><button class="btn" data-act="joinGuild">Join</button></div>
  <h3>Start a guild</h3><label class="field">Name<input name="gname" maxlength="32"></label><label class="field">Motto<input name="gmotto" maxlength="80"></label><label class="field">Emblem<select name="gemblem">${GUILD_EMBLEMS.map(([n, l]) => `<option value="${n}">${l}</option>`).join("")}</select></label><label class="toggle"><span>Open: anyone can find and join it</span><input type="checkbox" name="gopen" checked></label><button class="btn primary" data-act="createGuild">Start a guild</button>
  <p class="caption">Guilds here are for the players on this device.${ui.user ? ` <button class="btn link" data-act="guildOnline">Show my online guild</button>` : " Sign in with BatesAI for an online guild with friends on other devices."}</p></section>`;
  const role = g.members[me];
  return `<section class="card"><h2>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}</h2><p class="muted">${esc(g.motto)}</p><h4>Members</h4>${Object.entries(g.members).map(([id, r]) => { const p = store.players.find(x => x.id === id); return p ? `<div class="row-between"><span>${esc(p.name)}</span><small>${r} · Lv ${L.game(store, id).level}</small></div>` : ""; }).join("")}
  ${!role ? `<button class="btn primary" data-act="joinGuildLocal">Join ${esc(g.name)}</button>` : `<div class="card soft"><small>Invite code</small><b class="code">${esc(g.inviteCode)}</b><p class="caption">Anyone with this code can join, up to 50 members.</p>${role !== "member" ? `<button class="btn sm" data-act="newInvite">New code</button>` : ""}</div><button class="btn danger" data-act="leaveGuild">Leave guild</button>`}</section>`;
}
function seasonPane() {
  const s = seasonAt(now()), g = G(), sid = `s${s.number}`, xp = g.seasonXP[sid] || 0, tier = tierForXp(xp), claims = g.seasonClaims[sid] || [];
  return `<section class="card"><small>SEASON ${s.number}</small><h2>${esc(s.name.replace(/^Season \d+: /, ""))}</h2><p class="muted">${esc(s.theme)}</p>${!s.active ? `<p class="caption">The season hasn't started yet.</p>` : ""}
  <p>Tier ${tier} · ${fmt(xp)} season XP</p><h4>Reward track</h4>${Array.from({ length: R.TIER_COUNT }, (_, i) => i + 1).map(t => { const r = rewardFor(s.number, t); return `<div class="row-between"><span>Tier ${t}: ${esc(r.label)}</span>${claims.includes(t) ? `<small>Claimed</small>` : t <= tier ? `<button class="btn sm primary" data-act="claimTier" data-t="${t}">Claim</button>` : `<small>Locked until ${fmt(xpRequiredForTier(t))} season XP</small>`}</div>`; }).join("")}
  ${claims.length === R.TIER_COUNT ? `<p>Track complete</p>` : ""}</section>`;
}
function questsPane() {
  const page = ui.questPage || "quests", g = G(), srvAch = ui.user ? srv("ach", "social/achievements") : null;
  const onlineQuests = srvAch?.quests?.length ? `<h4>Online Weekly Quests</h4>${srvAch.quests.map(q => `<div class="quest"><div><b>${esc(q.name)}</b><small>${esc(q.desc)}</small><div class="bar"><span style="width:${Math.round((q.progress / Math.max(1, q.goal)) * 100)}%"></span></div></div><div class="right"><small>+${q.xp} XP</small>${q.done ? `<span class="done">Done</span>` : `<small>${fmt(q.progress)}/${fmt(q.goal)}</small>`}</div></div>`).join("")}` : "";
  const onlineAch = srvAch?.achievements?.length ? `<h4>Online Social Achievements</h4>${srvAch.achievements.map(a => `<div class="row-between ${a.unlocked ? "" : "dim"}"><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span><small>${a.unlocked ? "Unlocked" : `+${a.xp} XP`}</small></div>`).join("")}` : "";
  return `<section class="card"><div class="seg"><label><input type="radio" name="questPage" value="quests" ${page === "quests" ? "checked" : ""}><span>Quests</span></label><label><input type="radio" name="questPage" value="ach" ${page === "ach" ? "checked" : ""}><span>Achievements</span></label></div>
  ${page === "quests" ? L.activeQuests(store, cur().id, now()).map(questRow).join("") + onlineQuests + `<p class="caption">Daily and weekly quests pay XP on top of your workouts.</p>`
    : R.visibleAchievements(g.achievements).map(a => `<div class="row-between ${g.achievements[a.id] ? "" : "dim"}"><span><b>${esc(a.title)}</b><small>${esc(a.desc)} · ${a.rarity}</small></span><small>${g.achievements[a.id] ? "Unlocked" : `+${a.xp} XP`}</small></div>`).join("") + onlineAch}</section>`;
}
/** Shown only to the account under review (the server returns the flag to its holder alone). */
function quarantineNote() {
  if (!ui.user || !srv("profile", "social/profile")?.quarantined) return "";
  return `<div class="banner"><div><b>Your workouts and scores are hidden while reports are reviewed</b><small>Other players can't see them in feeds or leaderboards, and kudos are paused. Your data is unchanged. Questions or an appeal: <a href="mailto:help@batesai.org">help@batesai.org</a>.</small></div></div>`;
}
export function communityView() {
  if (!cur()) return `<div class="page"><p>Pick a player first.</p></div>`;
  const panes = { friends: friendsPane, feed: feedPane, leaderboard: leaderboardPane, guild: guildPane, season: seasonPane, quests: questsPane };
  const active = panes[ui.community] ? ui.community : "friends";
  return `<div class="page">${title("Community")}${header()}${quarantineNote()}<nav class="secbar">${SECTIONS.map(([id, l, i]) => `<button class="${active === id ? "on" : ""}" data-act="community" data-s="${id}">${I(i)} ${l}</button>`).join("")}</nav>${panes[active]()}</div>`;
}

export function communitySheets(s) {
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
  if (s.name === "onlineReport") {
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Report ${esc(s.name || "post")}</h2><button class="x" data-act="closeSheet">${I("close")}</button></header>
    ${["Harassment or bullying", "Hate or abuse", "Spam", "Inappropriate name or content", "Cheating or fake workouts", "Other"].map((r, i) => `<label class="check"><input type="radio" name="oreportReason" value="${esc(r)}" ${i === 0 ? "checked" : ""}> ${esc(r)}</label>`).join("")}
    <label class="field">Details (optional)<textarea name="oreportDetail" maxlength="500" rows="3"></textarea></label><label class="toggle"><span>Also block ${esc(s.name || "them")}</span><input type="checkbox" name="oreportBlock" checked></label>
    <p class="caption">Reports are saved for the Endgame team to review. Three reports from accounts at least 7 days old hide an account from feeds and leaderboards, and pause its kudos.</p><footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="onlineSendReport">Report</button></footer></div></div>`;
  }
  return null;
}

const guildCode = () => L.newGuildCode();
Object.assign(actions, {
  community(el) { ui.community = el.dataset.s; render(); },
  srvRetry(el) { refresh(el.dataset.k); },
  guildDevice() { ui.guildDevice = true; render(); },
  guildOnline() { ui.guildDevice = false; render(); },
  async oCreateGuild() { const name = val("gname").trim(); if (name.length < 3 || name.length > 32) return note("A guild name is 3–32 characters."); try { await api("guild/create", "POST", { name, motto: val("gmotto").trim(), emblem: val("gemblem") || "castle", open: !!document.querySelector('[name="gopen"]')?.checked }); refresh("guild"); } catch (e) { note(e.message); } },
  async oJoinGuild(el) { try { await api("guild/join", "POST", el.dataset.id ? { id: el.dataset.id } : { code: val("oguildCode").trim() }); refresh("guild"); } catch (e) { note(e.message); } },
  async oLeaveGuild() { if (!confirm("Leave this guild?")) return; try { await api("guild/leave", "POST", {}); refresh("guild"); } catch (e) { note(e.message); } },
  async syncSocialBody() { if (await syncSocialProfile()) { note("Bodyweight synced for fair scoring."); refresh("lb:friends:relVolume", "lb:friends:dots", "lb:guild:relVolume", "lb:guild:dots"); } else note("Set your bodyweight in Build Your Program first."); },
  async onlineKudos(el) {
    const id = el.dataset.id, emoji = el.dataset.e;
    try {
      await api("social/kudos", "POST", { eventId: id, emoji });
      refresh("feed", "ach");
    } catch (e) { note(e.message); }
  },
  async copyFriendCode() { try { await navigator.clipboard.writeText(ui.user.friend_code); note("Friend code copied."); } catch { note(`Code: ${ui.user.friend_code}`); } },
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
    if (!confirm(`Block ${el.dataset.name || "this player"}?\n\nTheir posts and scores are hidden from you. You just won't be matched again.`)) return;
    try { await api("social/block", "POST", { targetId: el.dataset.id, block: true }); purgeBoards(); refresh("feed"); note("Blocked."); } catch (e) { note(e.message); }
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
  react(el) { const f = store.household.feed.find(x => x.id === el.dataset.id), list = (f.reactions[el.dataset.e] ||= []), me = cur().id; const i = list.indexOf(me); if (i >= 0) list.splice(i, 1); else { list.push(me); if (f.playerId !== me) L.advanceQuests(store, me, { reactions: 1 }, now()); } persist(); render(); },
  comments(el) { openSheet("comments", { id: el.dataset.id }); },
  postComment(el) { const f = store.household.feed.find(x => x.id === el.dataset.id), text = val("comment").trim().slice(0, 500); if (text) { f.comments.push({ id: crypto.randomUUID(), playerId: cur().id, name: cur().name, text, at: now() }); persist(); render(); } },
  feedMore() { ui.feedLimit = (ui.feedLimit || 30) + 30; render(); },
  reloadSocial() { ui.social = null; render(); },
  async inviteFriend() {
    const url = ui.user?.friend_code ? inviteLink(ui.user.friend_code) : HOME;
    const msg = shareNote(await share({ text: ui.user ? "Train with me on Endgame Fitness" : "A training program built around your goal", url }), url);
    if (msg) note(msg);
  },
  async addFriend() { try { await api("friends", "POST", { code: val("friendCode").trim() }); clearInvite(); note("Friend request sent."); ui.social = null; render(); } catch (e) { note(e.message); } },
  async respondFriend(el) { try { await api("friends/respond", "POST", { id: el.dataset.id, accept: el.dataset.ok === "1" }); ui.social = null; render(); } catch (e) { note(e.message); } },
  createGuild() {
    const name = val("gname").trim(); if (name.length < 3 || name.length > 32) return note("A guild name is 3–32 characters.");
    store.household.guild = { id: crypto.randomUUID(), name, motto: val("gmotto").trim(), emblem: val("gemblem") || "castle", ownerID: cur().id, inviteCode: guildCode(), isOpen: !!document.querySelector('[name="gopen"]')?.checked, members: { [cur().id]: "owner" }, createdAt: now() };
    persist(); render();
  },
  joinGuild() { const g = store.household.guild; if (g && L.normalizeGuildCode(val("guildCode")) === g.inviteCode) { g.members[cur().id] = "member"; persist(); render(); } else note("That invite code doesn't match a guild on this device."); },
  joinGuildLocal() { const g = store.household.guild; if (!g.isOpen) return note("This guild is invite-only. Ask for the code."); g.members[cur().id] = "member"; persist(); render(); },
  newInvite() { if (confirm("Make a new invite code?\n\nThe old code stops working. People already in the guild stay.")) { store.household.guild.inviteCode = guildCode(); persist(); render(); } },
  leaveGuild() { const g = store.household.guild; if (!confirm(`Leave ${g.name}?`)) return; delete g.members[cur().id]; const left = Object.keys(g.members); if (!left.length) store.household.guild = null; else if (g.ownerID === cur().id) { g.ownerID = left[0]; g.members[left[0]] = "owner"; } persist(); render(); },
  claimTier(el) { try { const r = L.claimSeasonTier(store, cur().id, Number(el.dataset.t), now()); persist(); note(`Claimed: ${r.label}`); } catch (e) { note(e.message); } render(); },
});
globalThis.document?.addEventListener?.("change", e => {
  if (e.target.name === "feedScope") { ui.feedScope = e.target.value; render(); }
  if (e.target.name === "lbMetric") { ui.lbMetric = e.target.value; render(); }
  if (e.target.name === "lbScope") { ui.lbScope = e.target.value; render(); }
  if (e.target.name === "lbOnlineMetric") { ui.lbOnlineMetric = e.target.value; render(); }
  if (e.target.name === "questPage") { ui.questPage = e.target.value; render(); }
});

/** Old links: ?party= / #party= (Gym Party) and #card= (player card) were removed in 7.60.0. They are stripped
 *  quietly so a saved bookmark or an old QR code still opens the app. */
export function handleDeepLinks() {
  const q = new URLSearchParams(location.search), h = new URLSearchParams(String(location.hash || "").replace(/^#/, ""));
  const had = q.has("party") || h.has("party") || h.has("card");
  if (!had) return;
  q.delete("party"); h.delete("party"); h.delete("card");
  const qs = q.toString(), hs = h.toString();
  history.replaceState(null, "", location.pathname + (qs ? `?${qs}` : "") + (hs ? `#${hs}` : ""));
}
