// gym-party.mjs — Gym Party rules (GymParty.swift) shared by the web client and the Worker.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
export const PARTY_CAP = 12;
export const HP_PER_MEMBER = 8000;
export const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** damage = weight > 0 ? Int(weight × reps) : reps × 25 (weight in lb). */
export function hitDamage(weight, reps) {
  const w = Number(weight) || 0, r = Math.floor(Number(reps) || 0);
  if (r <= 0) return 0;
  return w > 0 ? Math.trunc(w * r) : r * 25;
}
/** Server-side HP (members includes everyone) == Mac 8000 × max(1, others + 1). */
export const partyHP = memberCount => HP_PER_MEMBER * Math.max(1, memberCount);
export function newCode(random = () => crypto.getRandomValues(new Uint8Array(1))[0]) {
  let s = "";
  for (let i = 0; i < 6; i++) s += CODE_ALPHABET[random() % CODE_ALPHABET.length];
  return s;
}
export const normalizeCode = c => String(c || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
export const validCode = c => /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(c);

/** Applies hits to a boss: dedupe by id, newest first, damage = Σ, defeatedAt on first crossing. Pure. */
export function applyHits(party, hits, now) {
  if (!party.boss) return { party, defeatedNow: false };
  const seen = new Set(party.hits.map(h => h.id));
  const fresh = hits.filter(h => h && !seen.has(h.id) && (seen.add(h.id), true));
  const all = [...fresh.slice().sort((a, b) => b.at - a.at), ...party.hits].sort((a, b) => b.at - a.at);
  const damage = all.reduce((s, h) => s + h.damage, 0);
  const boss = { ...party.boss, damage };
  let defeatedNow = false;
  if (!boss.defeatedAt && damage >= boss.hp) { boss.defeatedAt = now; defeatedNow = true; }
  return { party: { ...party, boss, hits: all }, defeatedNow };
}
export const hpRemaining = boss => Math.max(0, boss.hp - boss.damage);
export function leaderboard(hits) {
  const m = new Map();
  for (const h of hits) m.set(h.player, (m.get(h.player) || 0) + h.damage);
  return [...m.entries()].map(([player, damage]) => ({ player, damage })).sort((a, b) => b.damage - a.damage || (a.player < b.player ? -1 : 1));
}
/** Where a joiner lands after sign-in: the app with ?party=CODE (it auto-joins, then strips the param). */
export const partyReturnPath = code => `/endgamefitness/?party=${code}`;
/** QR / share link: BatesAI Google sign-in that redirects back to partyReturnPath with signed_in=1. */
export const partyLink = code => `https://batesai.org/api/auth/oauth/google?return_to=${encodeURIComponent(partyReturnPath(code))}`;
export function readPartyParam(search, hash) {
  const q = new URLSearchParams(search), h = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  const raw = q.get("party") || h.get("party");
  const code = raw ? normalizeCode(raw) : null;
  return validCode(code) ? code : null;
}
export function stripPartyParams(search, hash) {
  const q = new URLSearchParams(search); q.delete("party"); q.delete("signed_in");
  const h = new URLSearchParams(String(hash || "").replace(/^#/, "")); h.delete("party");
  const qs = q.toString(), hs = h.toString();
  return (qs ? "?" + qs : "") + (hs ? "#" + hs : "");
}
