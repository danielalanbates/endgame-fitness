// player-card.mjs — PlayerCardCode (SocialCore.swift): EGF1.<base64url json>.<base64url HMAC8>.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
export const PREFIX = "EGF1";
const KEY = "endgame-fitness/player-card/v1/7f3c1e";
export const ERRORS = {
  notACard: "That isn't an Endgame Fitness player card.",
  badSignature: "This card was changed after it was made, so it can't be imported.",
  unreadable: "The card is damaged or from a newer version of the app.",
};
const enc = new TextEncoder();
const b64url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function fromB64url(s) {
  const pad = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  return Uint8Array.from(atob(pad), c => c.charCodeAt(0));
}
async function mac(bytes) {
  const key = await crypto.subtle.importKey("raw", enc.encode(KEY), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, bytes)).slice(0, 8);
}
/** JSON with sorted keys at every level, Swift-style "\/" escaping. */
function sortedJSON(v) {
  if (Array.isArray(v)) return "[" + v.map(sortedJSON).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).filter(k => v[k] !== undefined && v[k] !== null).sort().map(k => JSON.stringify(k) + ":" + sortedJSON(v[k])).join(",") + "}";
  return JSON.stringify(v).replace(/\//g, "\\/");
}
export async function encodeCard(card) {
  const json = enc.encode(sortedJSON(card));
  return `${PREFIX}.${b64url(json)}.${b64url(await mac(json))}`;
}
export class CardError extends Error {}
export async function decodeCard(raw) {
  const text = String(raw || "");
  const start = text.indexOf(PREFIX + ".");
  if (start < 0) throw new CardError(ERRORS.notACard);
  const token = /^[A-Za-z0-9._-]+/.exec(text.slice(start))[0];
  const parts = token.split(".");
  let json, sig;
  try { if (parts.length !== 3) throw 0; json = fromB64url(parts[1]); sig = fromB64url(parts[2]); } catch { throw new CardError(ERRORS.unreadable); }
  const expected = await mac(json);
  if (expected.length !== sig.length || expected.some((b, i) => b !== sig[i])) throw new CardError(ERRORS.badSignature);
  let card;
  try { card = JSON.parse(new TextDecoder().decode(json)); } catch { throw new CardError(ERRORS.unreadable); }
  if (!card || typeof card.id !== "string" || typeof card.n !== "string") throw new CardError(ERRORS.unreadable);
  return card;
}
export const cardLink = code => `https://batesai.org/endgamefitness/#card=${code}`;
