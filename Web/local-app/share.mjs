// share.mjs — the links people pass around: the home page, a plan from the preview, and a friend invite.
// The details ride after "#", which browsers never send to a server.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
export const HOME = "https://endgamefitness.app/";
export const INVITE_KEY = "ef-invite";
export const PLAN_GEAR = Object.freeze(["Full Gym", "Home Gym", "Minimal", "Bodyweight"]); // order is part of shared links
const CODE = /^[0-9A-Z-]{8,40}$/i;

export const inviteLink = code => `${HOME}#invite=${encodeURIComponent(code)}`;
export const planLink = p => `${HOME}#plan=${[p.goal, p.level, p.days, p.minutes, PLAN_GEAR.indexOf(p.gear)].join(".")}`;

/** { goal, level, days, minutes, gear } from "#plan=…", or null. The page checks the values it offers. */
export function readPlan(hash) {
  const m = /^#plan=([\w-]+)\.([a-z]+)\.(\d)\.(\d{1,3})\.([0-3])$/.exec(hash || "");
  return m ? { goal: m[1], level: m[2], days: Number(m[3]), minutes: Number(m[4]), gear: PLAN_GEAR[Number(m[5])] } : null;
}
/** A link that starts programming for one goal (the goal pages use it). */
export const goalLink = id => `${HOME}#goal=${id}`;
/** The goal id from "#goal=…", or null. The page checks that the goal exists. */
export function readGoal(hash) {
  const m = /^#goal=([\w-]{2,40})$/.exec(hash || "");
  return m ? m[1] : null;
}
/** A friend code from "#invite=…", or null. */
export function readInvite(hash) {
  const m = /^#invite=([0-9A-Za-z-]+)$/.exec(hash || "");
  return m && CODE.test(m[1]) ? m[1].toUpperCase() : null;
}
/** The invite waiting on this device (kept through sign-in and setup until the request is sent). */
export function pendingInvite(storage = globalThis.localStorage) {
  try { const c = storage?.getItem(INVITE_KEY); return c && CODE.test(c) ? c : null; } catch { return null; }
}
export function saveInvite(code, storage = globalThis.localStorage) { try { storage?.setItem(INVITE_KEY, code); } catch { /* storage off */ } }
export function clearInvite(storage = globalThis.localStorage) { try { storage?.removeItem(INVITE_KEY); } catch { /* storage off */ } }

/** The system share sheet where there is one, else the clipboard. "shared" | "cancelled" | "copied" | "failed". */
export async function share({ title = "Endgame Fitness", text, url }, nav = globalThis.navigator) {
  if (nav?.share) {
    try { await nav.share({ title, text, url }); return "shared"; } catch (e) { if (e?.name === "AbortError") return "cancelled"; }
  }
  try { await nav.clipboard.writeText(url); return "copied"; } catch { return "failed"; }
}
/** What to tell the player afterwards ("" when the share sheet already did). */
export const shareNote = (result, url) => result === "copied" ? "Link copied." : result === "failed" ? `Copy this link: ${url}` : "";
