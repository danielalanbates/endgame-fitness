// views-community.mjs — Community tab (CommunityView / SocialTabView): friends first, then feed, leaderboard, group, season and quests.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { icon, icon as I } from "./icons.mjs";
// Group emblems (7.56.0): picked from the app's own icons, stored by name. Older groups that saved an emoji still draw the matching icon.
const GROUP_EMBLEMS = [["castle", "Castle"], ["shield", "Shield"], ["crown", "Crown"], ["flame", "Flame"], ["swords", "Swords"], ["trophy", "Trophy"], ["bolt", "Bolt"], ["mountain", "Mountain"]];
import { store, ui, persist, cur, T, G, unit, now, esc, fmt, plural, note, actions, render, openSheet, closeSheet, val, checked, api, syncSocialProfile, saveSoon, bannerOff, bannerDismiss, emptyState, shimmer } from "./core.mjs";
import * as L from "./local-game.mjs";
import * as R from "./game-rules.mjs";
import { KUDOS } from "./social.mjs";
import { fmtWeight } from "./tools.mjs";
import { tierForXp, xpRequiredForTier, rewardFor, seasonAt } from "./seasons.mjs";
import { HOME, inviteLink, share, shareNote, pendingInvite, clearInvite } from "./share.mjs";
import { badge, title, questRow } from "./app.mjs";
import { shadowRivalsCard } from "./shadow-rivals.mjs";
import * as FR from "./friend-row.mjs";
import * as TM from "./test-mode.mjs";
import * as LQ from "./lifetime-quests.mjs";
import { lifetimeRow, weeklyQuests, achievementCard } from "./views-game.mjs";

const SECTIONS = [["friends", "Friends", "people"], ["feed", "Feed", "bolt"], ["leaderboard", "Leaderboard", "trophy"], ["group", "Group", "castle"], ["quests", "Trials", "target"]];
/** Simplified in 7.60.0: player cards, QR share, Gym Party, raid bosses and challenges were removed. Old saved values
 *  (ui.community = "rivals" | "party" | "challenges" | "share") fall back to Friends. */
/** A refusal from the server in the player's words: its sorting prefix ("Invalid group name: ") is ours, not theirs. */
const said = e => { const m = String(e?.message || "").replace(/^Invalid [a-z ]{2,20}: /, ""); return m ? m[0].toUpperCase() + m.slice(1) : "That didn't work. Try again."; };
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
const loading = what => shimmer(what); // idea 39
const srvError = (r, key) => `<p class="error">${esc(r.error)}</p><button class="btn sm" data-act="srvRetry" data-k="${key}">Retry</button>`;
const SYNC_NOTE = "Synced automatically from workouts logged under your BatesAI account.";
const BOARD = [["relVolume", "Volume ÷ bodyweight"], ["days", "Training days"]];

// ---------- Panes ----------
function arenaCrestSvg(level, pct) {
  const dash = (113.1 * Math.max(0, Math.min(1, pct))).toFixed(1);
  return `<svg class="arena-crest" viewBox="0 0 48 48" width="44" height="44" aria-hidden="true">
    <path d="M24 3L42 9.5v13.5c0 11.4-7.6 18.9-18 22.5C13.6 41.9 6 34.4 6 23V9.5z" fill="color-mix(in srgb, var(--accent) 16%, var(--panel))" stroke="var(--line)" stroke-width="2"/>
    <circle cx="24" cy="23" r="18" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-dasharray="${dash} 113.1" transform="rotate(-90 24 23)" stroke-linecap="square"/>
    <text x="24" y="27" text-anchor="middle" fill="var(--text)" font-size="13" font-weight="800">${level}</text>
  </svg>`;
}
function header() {
  const p = cur(), g = G(), cls = R.HERO_CLASSES[L.heroClassFor(g)], st = L.streakNow(store, p.id);
  const xpNow = Math.max(0, g.xp - R.xpForLevel(g.level)), xpNeed = Math.max(1, R.xpForLevel(g.level + 1) - R.xpForLevel(g.level));
  const s = seasonAt(now()), sid = `s${s.number}`, sxp = g.seasonXP?.[sid] || 0, stier = tierForXp(sxp);
  // Arena shows the drawn badge, never the account picture: no picture is shown to other players either.
  return `<div class="pcard-head arena-head">${badge({ ...p, useGooglePic: false }, 48)}<div class="arena-hero-meta"><b>${esc(p.name)}</b><small>Level ${g.level} · ${esc(g.title || R.rankBand(g.level))} · ${I(cls[0])} ${esc(cls[2])}</small><div class="meter"><i style="width:${Math.min(100, Math.round((xpNow / xpNeed) * 100))}%"></i></div><small class="muted">${fmt(xpNow)} / ${fmt(xpNeed)} XP · ${esc(s.name.replace(/^Season \d+: /, ""))} Tier ${stier}</small></div><div class="right arena-right">${arenaCrestSvg(g.level, xpNow / xpNeed)}<b>${I("flame")} ${st.days}</b><small>${I("snowflake", { cls: "ico-sm" }).repeat(st.freezes)}</small></div></div>`;
}
function feedPane() {
  if (!ui.user) return `<section class="card"><h3>${I("bolt")} Feed</h3><p class="muted">Sign in with BatesAI to see workouts from your accepted friends and groupmates.</p></section>`;
  {
    const r = srv("feed", "social/feed"), u = unit();
    return `<section class="card">${!r ? loading("feed") : r.error ? srvError(r, "feed") : r.events?.length ? r.events.map(e => {
      const volLb = Math.round((Number(e.volumeKg) || 0) * 2.20462262);
      const kudos = e.kudos || {};
      return `<div class="feed"><div><b>${esc(e.name)}</b>${e.mine ? " (you)" : ""} finished <b>${esc(e.title || "Workout")}</b> — ${plural(e.sets || 0, "set")}${e.volumeKg != null ? ` · ${fmtWeight(volLb, u)}` : ""}${e.prs?.length ? ` <span class="tag green">${I("trophy")} ${plural(e.prs.length, "PR")}</span>` : ""}<small>${new Date(e.at).toLocaleString()}</small></div>
      <div class="reacts">${KUDOS.map(k => `<button class="${e.myKudos === k ? "on" : ""}" data-act="onlineKudos" data-id="${esc(e.id)}" data-e="${esc(k)}" aria-label="Send kudos"${e.mine ? " disabled title=\"Can't react to your own workout\"" : ""}>${I(k)} ${kudos[k] || ""}</button>`).join("")}${e.mine ? "" : `<details class="menu"><summary aria-label="More">${I("more")}</summary><div><button data-act="onlineReport" data-id="${esc(e.id)}" data-oid="${esc(e.user)}" data-name="${esc(e.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(e.user)}" data-name="${esc(e.name)}">Block ${esc(e.name)}</button></div></details>`}</div></div>`;
    }).join("") : emptyState("bolt", "No workouts from friends in the last 14 days.", `<button class="btn sm" data-act="community" data-s="friends">See friends</button>`)}
    </section>`;
  }
}
function leaderboardPane() {
  const shadows = shadowRivalsCard({ myBadgeHtml: cur() ? badge({ ...cur(), useGooglePic: false }, 38) : "" });
  if (!ui.user) return `${shadows}<section class="card"><h3>${I("trophy")} Leaderboard</h3><p class="muted">Sign in with BatesAI to see the friends, group and public leaderboards.</p></section>`;
  const scope = ["friends", "group", "public"].includes(ui.lbScope) ? ui.lbScope : "public";
  const scopeBar = `<div class="seg">${[["friends", "Friends"], ["group", "Group"], ["public", "Public"]].map(([v, l]) => `<label><input type="radio" name="lbScope" value="${v}" ${v === scope ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>`;
  const metric = ["relVolume", "days"].includes(ui.lbOnlineMetric) ? ui.lbOnlineMetric : "relVolume", key = `lb:${scope}:${metric}`, r = srv(key, `social/leaderboard?scope=${scope}&metric=${metric}`);
  const fmtV = v => metric === "relVolume" ? (Number(v) || 0).toFixed(1) + "×" : fmt(v || 0);
  const needBw = r?.entries?.some(e => e.me && e.scores?.normalized === false) && T().profile?.weight > 0;
  const who = scope === "friends" ? "you and your accepted friends" : scope === "group" ? "group members" : "the top trainers on Endgame";
  return `${shadows}<section class="card">${scopeBar}<div class="seg">${BOARD.map(([v, l]) => `<label><input type="radio" name="lbOnlineMetric" value="${v}" ${v === metric ? "checked" : ""}><span>${l}</span></label>`).join("")}</div>
  ${needBw && !bannerOff(T(), "fairScoring", T().profile.weight) ? `<div class="banner"><div><b>Fair scoring</b><small>Sync your bodyweight (${fmtWeight(T().profile.weight, unit())}) so relative volume normalizes accurately.</small></div><div class="row-end"><button class="btn sm primary" data-act="syncSocialBody">Sync now</button>${bannerDismiss("fairScoring", T().profile.weight, "Not now", "btn sm")}</div></div>` : ""}
  ${!r ? loading("leaderboard") : r.error ? srvError(r, key) : r.inGroup === false ? `<p class="muted">You're not in an online group yet. Join or start one in Group.</p>` : r.entries.length ? r.entries.map(e => `<div class="row-between ${e.me ? "me" : ""}"><span>#${e.rank} ${esc(e.name)}${e.me ? " (you)" : ""}${e.scores?.prs ? ` <small class="tag">${I("trophy")} ${e.scores.prs}</small>` : ""}</span><b>${fmtV(e.value)}</b></div>`).join("") : emptyState("trophy", "No one on this board yet.")}
  <p class="caption">This week's ${who}, from BatesAI accounts. ${SYNC_NOTE}</p></section>`;
}
/** Friends (7.60.0): the heart of Community. Signed in, friends come from the BatesAI account, most active first,
 *  with requests and the add-a-friend code below; signed out, it lists the other players on this device. */
/** A friend row (idea 44): drawn badge with a ring when they trained today, level, week and when they last trained. */
function friendRow(f, menu) {
  const today = FR.trainedToday(f.lastAt), last = FR.lastWorkoutText(f.lastAt);
  const week = f.weeklyDays ? `${plural(f.weeklyDays, "day")}, ${plural(f.weeklySets || 0, "set")} this week` : "Not trained yet this week";
  return `<div class="row-between friend"><span class="friend-who"><span class="friend-badge h${FR.hueOf(f.id)}${today ? " fb-today" : ""}" aria-hidden="true">${esc(FR.monogram(f.name))}</span><span><b>${esc(f.name)}</b><small>Lv ${f.level || 1} · ${week}</small>${last ? `<small class="friend-last${today ? " on" : ""}">${today ? `${I("check", { cls: "ico-sm" })} ` : ""}${esc(last)}</small>` : ""}</span></span>
    ${menu ? `<details class="menu"><summary aria-label="Options for ${esc(f.name)}">${I("more")}</summary><div><button data-act="removeFriend" data-id="${esc(f.id)}" data-name="${esc(f.name)}">Remove friend</button><button data-act="onlineReport" data-tid="${esc(f.id)}" data-name="${esc(f.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(f.id)}" data-name="${esc(f.name)}">Block ${esc(f.name)}</button></div></details>` : ""}</div>`;
}
/** Preview builds in test mode only (test-mode.mjs): sample friends, so the rows can be checked without an account. */
function sampleFriendsCard() {
  const friends = TM.sampleFriends();
  return `<section class="card"><div class="row-between"><h3>${I("people")} Friends</h3><small>Sample friends (test mode)</small></div>${friends.map(f => friendRow(f, false)).join("")}</section>`;
}
function friendsPane() {
  if (!ui.user && store.testMode && TM.isPreviewHost(globalThis.location?.hostname)) return sampleFriendsCard();
  if (!ui.user) {
    const others = store.players.filter(p => p.id !== cur().id);
    return `<section class="card"><h3>${I("people")} Friends</h3><p class="muted">Sign in to add friends with a friend code.</p>
    <button class="btn sm" data-act="inviteFriend">${I("share")} Share Endgame</button>
    ${others.map(p => { const g = L.game(store, p.id); return `<div class="row-between friend"><button class="av-btn" data-act="viewPlayer" data-id="${p.id}">${badge(p, 32)} ${esc(p.name)}</button><small>Lv ${g.level} · ${R.rankBand(g.level)}</small></div>`; }).join("") || `<p class="caption">Add players on this device from the player menu.</p>`}</section>`;
  }
  const s = ui.social;
  if (!s) { api("social").then(r => { ui.social = r; render(); }).catch(e => { ui.social = { error: e.message }; render(); }); return `<section class="card">${shimmer("friends")}</section>`; }
  if (s.error) return `<section class="card"><p class="error">${esc(s.error)}</p><button class="btn" data-act="reloadSocial">Retry</button></section>`;
  const pending = s.incoming || [], sent = s.outgoing || [];
  const friends = (s.friends || []).slice().sort((a, b) => (b.weeklyDays || 0) - (a.weeklyDays || 0) || (b.level || 1) - (a.level || 1) || String(a.name).localeCompare(String(b.name)));
  const active = friends.filter(f => f.weeklyDays > 0).length;
  const row = f => friendRow(f, true);
  const blocked = blockPane();
  return `<section class="card"><div class="row-between"><h3>${I("people")} Friends</h3>${friends.length ? `<small>${active} of ${friends.length} trained this week</small>` : ""}</div>
  ${friends.length ? friends.map(row).join("") : emptyState("people", "No friends yet. Share your code or enter theirs.", `<button class="btn sm primary" data-act="inviteFriend">${I("share")} Invite a friend</button>`)}</section>
  ${pending.length ? `<section class="card"><h3>${I("plus")} Friend requests</h3>${pending.map(f => `<div class="row-between friend"><b>${esc(f.name)}</b><span class="row-end"><button class="btn sm primary" data-act="respondFriend" data-id="${esc(f.id)}" data-ok="1">${I("check")} Accept</button><button class="btn sm" data-act="respondFriend" data-id="${esc(f.id)}" data-ok="0">Decline</button></span></div>`).join("")}</section>` : ""}
  <section class="card"><h3>${I("share")} Add a friend</h3>${pendingInvite() && pendingInvite() !== ui.user.friend_code ? `<p class="caption"><b>A friend invited you.</b> Their code is filled in below: send the request to train together.</p>` : ""}<div class="row-between"><span><small>Your friend code</small><b class="code">${esc(ui.user.friend_code)}</b></span><span class="row-end"><button class="btn sm primary" data-act="inviteFriend">${I("share")} Invite a friend</button><button class="btn sm" data-act="copyFriendCode">Copy code</button></span></div><div class="row2"><input name="friendCode" placeholder="Their friend code" autocomplete="off" value="${esc(pendingInvite() && pendingInvite() !== ui.user.friend_code ? pendingInvite() : "")}"><button class="btn primary" data-act="addFriend">Send request</button></div>
  ${sent.length ? `<h4>Waiting for a reply</h4>${sent.map(f => `<div class="row-between friend"><span>${esc(f.name)}</span><small>Request sent</small></div>`).join("")}` : ""}
  </section>
  ${blocked ? `<section class="card">${blocked}</section>` : ""}`;
}
/** Blocked accounts with unblock controls (server-enforced, cross-device). */
function blockPane() {
  if (!ui.user) return "";
  const r = srv("blocks", "social/blocks");
  if (!r || r.error || !r.blocked?.length) return "";
  return `<h4>Blocked</h4>${r.blocked.map(b => `<div class="row-between"><span><b>${esc(b.name)}</b><small>Their posts and scores are hidden from you</small></span><button class="btn sm" data-act="onlineUnblock" data-id="${esc(b.id)}">Unblock</button></div>`).join("")}`;
}
function onlineGroupPane() {
  const r = srv("group", "group/status");
  if (!r) return `<section class="card">${loading("group")}</section>`;
  if (r.error) return `<section class="card">${srvError(r, "group")}</section>`;
  const tail = `<p class="caption">Online group on your BatesAI account. <button class="btn link" data-act="groupDevice">Use the on-device group instead</button></p>`;
  if (!r.group) return `<section class="card"><h3>Have an invite code?</h3><div class="row2"><input name="ogroupCode" placeholder="Invite code" maxlength="16" autocapitalize="characters"><button class="btn" data-act="oJoinGroup">Join</button></div>
    ${r.open?.length ? `<h3>Open groups</h3>${r.open.map(g => `<div class="row-between"><span>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}<small>${esc(g.motto || "")}</small></span><span class="row-end"><small>${plural(g.members, "member")}</small><button class="btn sm" data-act="oJoinGroup" data-id="${esc(g.id)}">Join</button><details class="menu"><summary aria-label="More">${I("more")}</summary><div><button data-act="onlineReport" data-id="group:${esc(g.id)}" data-name="${esc(g.name)}">Report…</button></div></details></span></div>`).join("")}` : ""}
    <h3>Start a group</h3><label class="field">Name<input name="gname" maxlength="32"></label><label class="field">Motto<input name="gmotto" maxlength="80"></label><label class="field">Emblem<select name="gemblem">${GROUP_EMBLEMS.map(([n, l]) => `<option value="${n}">${l}</option>`).join("")}</select></label><label class="toggle"><span>Open: anyone can find and join it</span><input type="checkbox" name="gopen" checked></label><button class="btn primary" data-act="oCreateGroup">Start a group</button>${tail}</section>`;
  const g = r.group;
  return `<section class="card"><h2>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}</h2><p class="muted">${esc(g.motto || "")}</p><h4>Members</h4>${(g.members || []).map(m => `<div class="row-between"><span>${esc(m.name)}</span><span class="row-end"><small>${esc(m.role)}</small>${m.id ? `<details class="menu"><summary aria-label="More">${I("more")}</summary><div><button data-act="onlineReport" data-tid="${esc(m.id)}" data-name="${esc(m.name)}">Report…</button><button class="danger" data-act="onlineBlock" data-id="${esc(m.id)}" data-name="${esc(m.name)}">Block ${esc(m.name)}</button>${g.role === "owner" && m.role !== "owner" ? `<button class="danger" data-act="oKickMember" data-id="${esc(m.id)}" data-name="${esc(m.name)}">Remove from group</button>` : ""}</div></details>` : ""}</span></div>`).join("")}
    ${g.invite_code ? `<div class="card soft"><small>Invite code</small><b class="code long">${esc(g.invite_code)}</b><p class="caption">Anyone with this code can join, up to 50 members.</p>${g.role === "owner" ? `<button class="btn sm" data-act="oNewInvite">New invite code</button>` : ""}</div>` : ""}<button class="btn danger" data-act="oLeaveGroup">Leave group</button>${tail}</section>`;
}
function groupPane() {
  if (ui.user && !ui.groupDevice) return onlineGroupPane();
  const g = store.household.group, me = cur().id;
  if (!g) return `<section class="card"><h3>Have an invite code?</h3><div class="row2"><input name="groupCode" placeholder="Invite code" maxlength="6"><button class="btn" data-act="joinGroup">Join</button></div>
  <h3>Start a group</h3><label class="field">Name<input name="gname" maxlength="32"></label><label class="field">Motto<input name="gmotto" maxlength="80"></label><label class="field">Emblem<select name="gemblem">${GROUP_EMBLEMS.map(([n, l]) => `<option value="${n}">${l}</option>`).join("")}</select></label><label class="toggle"><span>Open: anyone can find and join it</span><input type="checkbox" name="gopen" checked></label><button class="btn primary" data-act="createGroup">Start a group</button>
  <p class="caption">Groups here are for the players on this device.${ui.user ? ` <button class="btn link" data-act="groupOnline">Show my online group</button>` : " Sign in with BatesAI for an online group with friends on other devices."}</p></section>`;
  const role = g.members[me];
  return `<section class="card"><h2>${I(g.emblem || "castle", { fallback: "castle" })} ${esc(g.name)}</h2><p class="muted">${esc(g.motto)}</p><h4>Members</h4>${Object.entries(g.members).map(([id, r]) => { const p = store.players.find(x => x.id === id); return p ? `<div class="row-between"><span>${esc(p.name)}</span><small>${r} · Lv ${L.game(store, id).level}</small></div>` : ""; }).join("")}
  ${!role ? `<button class="btn primary" data-act="joinGroupLocal">Join ${esc(g.name)}</button>` : `<div class="card soft"><small>Invite code</small><b class="code">${esc(g.inviteCode)}</b><p class="caption">Anyone with this code can join, up to 50 members.</p>${role !== "member" ? `<button class="btn sm" data-act="newInvite">New code</button>` : ""}</div><button class="btn danger" data-act="leaveGroup">Leave group</button>`}</section>`;
}
export function seasonRewardsCard() {
  const s = seasonAt(now()), g = G(), sid = `s${s.number}`, xp = g.seasonXP[sid] || 0, tier = tierForXp(xp), claims = g.seasonClaims[sid] || [];
  const nextXp = tier < R.TIER_COUNT ? xpRequiredForTier(tier + 1) : xpRequiredForTier(R.TIER_COUNT);
  const pct = nextXp > 0 ? Math.min(100, Math.round((xp / nextXp) * 100)) : 100;
  return `<div class="season-track"><h4>${I("crown")} Season rewards · ${esc(s.name.replace(/^Season \d+: /, ""))}</h4><p class="muted">${esc(s.theme)}</p>${!s.active ? `<p class="caption">The season hasn't started yet.</p>` : ""}
  <div class="row-between"><b>Tier ${tier} of ${R.TIER_COUNT}</b><small>${fmt(xp)}${tier < R.TIER_COUNT ? ` / ${fmt(nextXp)}` : ""} season XP</small></div>
  <div class="bar"><span style="width:${pct}%"></span></div>
  ${Array.from({ length: R.TIER_COUNT }, (_, i) => i + 1).map(t => { const r = rewardFor(s.number, t); return `<div class="row-between"><span>Tier ${t}: ${esc(r.label)}</span>${claims.includes(t) ? `<small class="done">Claimed</small>` : t <= tier ? `<button class="btn sm primary" data-act="claimTier" data-t="${t}">Claim</button>` : `<small>Locked until ${fmt(xpRequiredForTier(t))} season XP</small>`}</div>`; }).join("")}
  ${claims.length === R.TIER_COUNT ? `<p class="caption">Season track complete.</p>` : ""}</div>`;
}
function questsPane() {
  const page = ["quests", "ach", "season"].includes(ui.questPage) ? ui.questPage : "quests", g = G(), t = T(), srvAch = ui.user ? srv("ach", "social/achievements") : null;
  const qs = L.activeQuests(store, cur().id, now()), stats = LQ.lifetimeStats(g, t.sessions);
  const onlineQuests = srvAch?.quests?.length ? `<h4>${I("people")} Online Weekly Trials</h4>${srvAch.quests.map(q => `<div class="quest"><div><b>${esc(q.name)}</b><small>${esc(q.desc)}</small><div class="bar"><span style="width:${Math.round((q.progress / Math.max(1, q.goal)) * 100)}%"></span></div></div><div class="right"><small>+${q.xp} XP</small>${q.done ? (g.weeklyPaid || []).includes(q.id) ? `<span class="done">Claimed</span>` : `<button class="btn sm primary" data-act="claimWeekly" data-id="${esc(q.id)}">Claim</button>` : `<small>${fmt(q.progress)}/${fmt(q.goal)}</small>`}</div></div>`).join("")}` : "";
  const onlineAch = srvAch?.achievements?.length ? `<h4>${I("people")} Online Social Achievements</h4>${srvAch.achievements.map(a => `<div class="row-between ${a.unlocked ? "" : "dim"}"><span><b>${esc(a.name)}</b><small>${esc(a.desc)}</small></span><small>${a.unlocked ? "Unlocked" : `+${a.xp} XP`}</small></div>`).join("")}` : "";
  const achList = R.visibleAchievements(g.achievements);
  const achStats = { totalWorkouts: g.totalWorkouts, longestStreak: g.streak.longest, totalVolume: g.totalVolume, level: g.level };
  const nearOf = a => a.stat && a.goal > 1 ? { have: Math.min(a.goal, Number(achStats[a.stat]) || 0), goal: a.goal, pct: Math.min(1, (Number(achStats[a.stat]) || 0) / a.goal) } : null;
  const body = page === "quests"
    ? `<h4>${I("sun")} Daily Trials</h4>${qs.filter(q => q.kind === "daily").map(questRow).join("")}
       <h4>${I("calendar")} Weekly Trials</h4>${weeklyQuests(qs.filter(q => q.kind === "weekly"), t.sessions)}
       ${onlineQuests}
       <h4>${I("mountain")} Lifetime Trials</h4><p class="caption">Ten ranks each, earned across your training career.</p>${LQ.LIFETIME_QUESTS.map(q => lifetimeRow(q, stats)).join("")}`
    : page === "ach"
      ? `<p class="caption">${achList.filter(a => g.achievements?.[a.id]).length} of ${achList.length} unlocked — each grants XP, a wearable title and an emblem badge.</p><div class="ach-grid">${achList.map(a => achievementCard(a, g.achievements?.[a.id] || null, g.achievements?.[a.id] ? null : nearOf(a))).join("")}</div>${onlineAch}`
      : seasonRewardsCard();
  return `<section class="card"><div class="seg"><label><input type="radio" name="questPage" value="quests" ${page === "quests" ? "checked" : ""}><span>Trials</span></label><label><input type="radio" name="questPage" value="ach" ${page === "ach" ? "checked" : ""}><span>Achievements</span></label><label><input type="radio" name="questPage" value="season" ${page === "season" ? "checked" : ""}><span>Season</span></label></div>
  ${body}</section>`;
}
/** The name other players see, with the way to change it. The full account name and the account picture are never shared. */
export function seenAsRow() {
  if (!ui.user) return "";
  return `<div class="row-between seen-as"><span><small>Other players see you as</small><b>${esc(ui.user.public_name || "Player")}</b></span><button class="btn sm" data-act="visibleNameOpen">Change</button></div>`;
}
/** Shown only to the account under review (the server returns the flag to its holder alone). */
function quarantineNote() {
  if (!ui.user || !srv("profile", "social/profile")?.quarantined) return "";
  return `<div class="banner"><div><b>Your workouts and scores are hidden while reports are reviewed</b><small>Other players can't see them in feeds or leaderboards, and kudos are paused. Your data is unchanged. Questions or an appeal: <a href="mailto:help@batesai.org">help@batesai.org</a>.</small></div></div>`;
}
export function communityView() {
  if (!cur()) return `<div class="page"><p>Pick a player first.</p></div>`;
  const panes = { friends: friendsPane, feed: feedPane, leaderboard: leaderboardPane, group: groupPane, quests: questsPane };
  const active = panes[ui.community] ? ui.community : "friends";
  return `<div class="page"><div class="page-head-art"><img class="page-art" src="./dragon-community.webp?v=px831" alt="" width="95" height="64" loading="lazy" decoding="async">${title("Arena")}</div>${header()}${seenAsRow()}${quarantineNote()}<nav class="secbar">${SECTIONS.map(([id, l, i]) => `<button class="${active === id ? "on" : ""}" data-act="community" data-s="${id}">${I(i)} ${l}</button>`).join("")}</nav>${panes[active]()}</div>`;
}

export function communitySheets(s) {
  if (s.name === "visibleName" && ui.user) {
    return `<div class="sheet-wrap"><div class="sheet small form"><header><h2>Name other players see</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    <label class="field">Name<input name="visibleName" maxlength="24" autocomplete="nickname" autocapitalize="words" value="${esc(ui.user.public_name_custom || ui.user.public_name || "")}"></label>
    <p class="caption">Shown on leaderboards, in the feed, and to friends and groupmates. Use 2 to 24 characters. Your full account name and your account picture are never shown to other players.</p>
    <footer class="row-end">${ui.user.public_name_custom ? `<button class="btn" data-act="visibleNameReset">Use my first name</button>` : `<button class="btn" data-act="closeSheet">Cancel</button>`}<button class="btn primary" data-act="visibleNameSave">Save</button></footer></div></div>`;
  }
  if (s.name === "onlineReport") {
    return `<div class="sheet-wrap"><div class="sheet small"><header><h2>Report ${esc(s.who || "post")}</h2><button class="x" data-act="closeSheet" aria-label="Close">${I("close")}</button></header>
    ${["Harassment or bullying", "Hate or abuse", "Spam", "Inappropriate name or content", "Cheating or fake workouts", "Other"].map((r, i) => `<label class="check"><input type="radio" name="oreportReason" value="${esc(r)}" ${i === 0 ? "checked" : ""}> ${esc(r)}</label>`).join("")}
    <label class="field">Details (optional)<textarea name="oreportDetail" maxlength="500" rows="3"></textarea></label><label class="toggle"><span>Also block ${esc(s.who || "them")}</span><input type="checkbox" name="oreportBlock" checked></label>
    <p class="caption">Our team reviews every report.</p><footer class="row-end"><button class="btn" data-act="closeSheet">Cancel</button><button class="btn primary" data-act="onlineSendReport">Report</button></footer></div></div>`;
  }
  return null;
}

const groupCode = () => L.newGroupCode();
Object.assign(actions, {
  community(el) { ui.community = el.dataset.s; render(); },
  srvRetry(el) { refresh(el.dataset.k); },
  groupDevice() { ui.groupDevice = true; render(); },
  groupOnline() { ui.groupDevice = false; render(); },
  async oCreateGroup() { const name = val("gname").trim(); if (name.length < 3 || name.length > 32) return note("A group name is 3–32 characters."); try { await api("group/create", "POST", { name, motto: val("gmotto").trim(), emblem: val("gemblem") || "castle", open: !!document.querySelector('[name="gopen"]')?.checked }); refresh("group"); } catch (e) { note(said(e)); } },
  async oJoinGroup(el) { try { await api("group/join", "POST", el.dataset.id ? { id: el.dataset.id } : { code: val("ogroupCode").trim() }); refresh("group"); } catch (e) { note(said(e)); } },
  async oLeaveGroup() { if (!confirm("Leave this group?")) return; try { await api("group/leave", "POST", {}); refresh("group"); } catch (e) { note(said(e)); } },
  async oKickMember(el) { if (!confirm(`Remove ${el.dataset.name} from the group?\n\nThey can come back with the invite code unless you make a new one.`)) return; try { await api("group/kick", "POST", { id: el.dataset.id }); refresh("group"); } catch (e) { note(said(e)); } },
  async oNewInvite() { if (!confirm("Make a new invite code?\n\nThe old code stops working. People already in the group stay.")) return; try { await api("group/rotate", "POST", {}); refresh("group"); } catch (e) { note(said(e)); } },
  async syncSocialBody() { if (await syncSocialProfile()) { note("Bodyweight synced for fair scoring."); refresh("lb:friends:relVolume", "lb:friends:days", "lb:group:relVolume", "lb:group:days", "lb:public:relVolume", "lb:public:days"); } else note("Set your bodyweight in Build Your Program first."); },
  async onlineKudos(el) {
    const id = el.dataset.id, emoji = el.dataset.e, giving = !el.classList?.contains("on");
    try {
      await api("social/kudos", "POST", { eventId: id, emoji });
      if (giving) L.advanceQuests(store, cur().id, { reactions: 1 }, now());
      refresh("feed", "ach");
    } catch (e) { note(e.message); }
  },
  async copyFriendCode() { try { await navigator.clipboard.writeText(ui.user.friend_code); note("Friend code copied."); } catch { note(`Code: ${ui.user.friend_code}`); } },
  onlineReport(el) { openSheet("onlineReport", { eventId: el.dataset.id || null, targetId: el.dataset.oid || el.dataset.tid || null, who: el.dataset.name || "post" }); },
  visibleNameOpen() { openSheet("visibleName", {}); },
  visibleNameReset() { return actions.visibleNameSave(null, null, true); },
  async visibleNameSave(el, ev, reset = false) {
    const name = reset ? "" : val("visibleName").trim();
    try {
      const r = await api("social/name", "PUT", { name });
      Object.assign(ui.user, { public_name: r.public_name, public_name_custom: r.public_name_custom });
      ui.social = null; purgeBoards(); closeSheet(); refresh("feed", "group");
      note(`Other players now see you as ${r.public_name}.`);
    } catch (e) { note(String(e.message || "").replace(/^Invalid name: /, "") || "Couldn't save that name. Try again."); }
  },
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
  reloadSocial() { ui.social = null; render(); },
  async inviteFriend() {
    const url = ui.user?.friend_code ? inviteLink(ui.user.friend_code) : HOME;
    const msg = shareNote(await share({ text: ui.user ? "Train with me on Endgame Fitness" : "A training program built around your goal", url }), url);
    if (msg) note(msg);
  },
  async addFriend() { try { await api("friends", "POST", { code: val("friendCode").trim() }); clearInvite(); note("Friend request sent."); ui.social = null; render(); } catch (e) { note(e.message); } },
  async respondFriend(el) { try { await api("friends/respond", "POST", { id: el.dataset.id, accept: el.dataset.ok === "1" }); ui.social = null; render(); } catch (e) { note(e.message); } },
  createGroup() {
    const name = val("gname").trim(); if (name.length < 3 || name.length > 32) return note("A group name is 3–32 characters.");
    store.household.group = { id: crypto.randomUUID(), name, motto: val("gmotto").trim(), emblem: val("gemblem") || "castle", ownerID: cur().id, inviteCode: groupCode(), isOpen: !!document.querySelector('[name="gopen"]')?.checked, members: { [cur().id]: "owner" }, createdAt: now() };
    persist(); render();
  },
  joinGroup() { const g = store.household.group; if (g && L.normalizeGroupCode(val("groupCode")) === g.inviteCode) { g.members[cur().id] = "member"; persist(); render(); } else note("That invite code doesn't match a group on this device."); },
  joinGroupLocal() { const g = store.household.group; if (!g.isOpen) return note("This group is invite-only. Ask for the code."); g.members[cur().id] = "member"; persist(); render(); },
  newInvite() { if (confirm("Make a new invite code?\n\nThe old code stops working. People already in the group stay.")) { store.household.group.inviteCode = groupCode(); persist(); render(); } },
  leaveGroup() { const g = store.household.group; if (!confirm(`Leave ${g.name}?`)) return; delete g.members[cur().id]; const left = Object.keys(g.members); if (!left.length) store.household.group = null; else if (g.ownerID === cur().id) { g.ownerID = left[0]; g.members[left[0]] = "owner"; } persist(); render(); },
  claimWeekly(el) { const q = (ui.srv?.ach?.quests || []).find(x => x.id === el.dataset.id), r = L.claimWeekly(store, cur().id, q, now()); if (r.xp) { persist(); saveSoon(); note(`+${r.xp} XP`); } if (r.levelUp) openSheet("levelup", { level: r.levelUp }); else render(); },
  claimTier(el) { try { const r = L.claimSeasonTier(store, cur().id, Number(el.dataset.t), now()); persist(); saveSoon(); note(`Claimed: ${r.label}`); } catch (e) { note(e.message); } render(); },
});
globalThis.document?.addEventListener?.("change", e => {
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
