// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Names. The account name (from the Google or Apple sign-in) is shown to its owner only. Other players see the name the
// player chose, or else the first name alone: never the full account name and never an email address.
import { BadRequest } from "./errors.mjs";
import { refused } from "./word-filter.mjs";
export const NAME_MIN = 2, NAME_MAX = 24;
const tidy = (s) => String(s ?? "").normalize("NFKC")
  .replace(/[\u0000-\u001f\u007f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").replace(/\s+/g, " ").trim();
const neutral = (id) => `Player ${String(id || "").replace(/[^a-z0-9]/gi, "").slice(0, 4).toUpperCase() || "One"}`;
const NEUTRAL = /^Player [A-Z0-9]{1,4}$|^Player One$/;
const TITLES = new Set(["mr", "mrs", "ms", "miss", "mx", "dr", "prof", "sir", "rev"]);

/** The name kept on the account, for its owner: the sign-in name, or a neutral one when that is missing or an email address. */
export const accountName = (name, id) => {
  const n = String(name ?? "").trim().slice(0, 80);
  return n && !n.includes("@") ? n : neutral(id);
};
/** The first name out of an account name ("Dr. Ada Lovelace" → "Ada"); "" when there is none to show. */
export const firstName = (name) => {
  const n = tidy(name);
  if (!n || n.includes("@")) return "";
  const words = n.split(" ").map((w) => w.replace(/[^\p{L}\p{M}\p{N}'’-]/gu, "")).filter(Boolean);
  const first = words.find((w, i) => i === words.length - 1 || !TITLES.has(w.toLowerCase())) || "";
  return [...first].slice(0, NAME_MAX).join("");
};
const RESERVED = new Set(["admin", "administrator", "moderator", "mod", "support", "staff", "official", "system", "owner", "team"]);
/**
 * A name the player typed for others to see. "" or nothing means "use my first name" (null). Anything else must be
 * 2 to 24 characters of letters, numbers, spaces, and . _ ' -, with no link, email address, staff-sounding word or
 * word from the refused list (word-filter.mjs).
 */
export function chosenName(raw) {
  const n = tidy(raw);
  if (!n) return null;
  const size = [...n].length;
  if (size < NAME_MIN || size > NAME_MAX) throw new BadRequest(`Invalid name: use ${NAME_MIN} to ${NAME_MAX} characters.`);
  if (/[^\p{L}\p{M}\p{N} ._'’-]/u.test(n)) throw new BadRequest("Invalid name: use letters, numbers, spaces, and . _ ' - only.");
  if ([...n.matchAll(/[\p{L}\p{N}]/gu)].length < 2) throw new BadRequest("Invalid name: use at least two letters or numbers.");
  if (/https?|www\.|\.(com|org|net|app|io|co|gg|me)\b/i.test(n)) throw new BadRequest("Invalid name: a name cannot be a link.");
  const words = n.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean), packed = words.join("");
  if (words.some((w) => RESERVED.has(w)) || /endgame|batesai/.test(packed)) throw new BadRequest("Invalid name: that name is reserved. Pick another.");
  if (refused(n)) throw new BadRequest("Invalid name: pick a different name.");
  return n;
}
/** The neutral name for an account ("Player 1A2B"), also what a held name is reset to (Docs/MODERATION.md). */
export const neutralName = (id) => neutral(id);
/** The name other players see. `chosen` is the stored public_name (already checked when it was saved). */
export const publicName = (name, id, chosen = null) => {
  const mine = tidy(chosen);
  if (mine) return [...mine].slice(0, NAME_MAX).join("");
  const account = accountName(name, id), first = NEUTRAL.test(account) ? "" : firstName(account);
  // A first name from the sign-in was never checked by us: one on the refused list is not shown to anyone.
  return NEUTRAL.test(account) ? account : first && !refused(first) ? first : neutral(id);
};
