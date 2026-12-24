// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// How often one account may write each kind of thing. The numbers sit far above what a person does by hand, so nobody
// meets them in ordinary use; they stop a script from filling the database or wearing out another player's patience.
// Counted in D1 (ef_rate), so every server instance sees the same numbers.
import { TooMany } from "./errors.mjs";

const DAY = 86400, HOUR = 3600;
/** kind -> [the most in one window, the window in seconds, what the player is told] */
export const LIMITS = {
  name: [10, DAY, "You can change your name 10 times a day. Try again tomorrow."],
  friend: [40, DAY, "That is as many friend requests as one day allows. Try again tomorrow."],
  friendship: [200, DAY, "Too many changes to your friends list today. Try again tomorrow."],
  groupCreate: [5, DAY, "You can start 5 groups a day. Try again tomorrow."],
  group: [60, DAY, "Too many group changes today. Try again tomorrow."],
  block: [100, DAY, "Too many blocks today. Try again tomorrow."],
  profile: [60, HOUR, "Too many profile updates. Try again in an hour."],
  food: [900, HOUR, "The food diary is saving too often. Try again in an hour."],
};
/** The most saves of training an account may make in one clock hour (counted on its own ef_state row). */
export const SAVES_PER_HOUR = 1200;

/**
 * Counts one write of this kind for this account and refuses it (TooMany) once the window is full.
 * If the count itself cannot be kept the write goes ahead: a counting fault must never cost someone their save.
 */
export async function limit(db, user, kind, t = Math.floor(Date.now() / 1000)) {
  const [most, span, message] = LIMITS[kind], bucket = Math.floor(t / span);
  let row;
  try {
    row = await db.prepare("INSERT INTO ef_rate(user_id,kind,bucket,n) VALUES(?,?,?,1) ON CONFLICT(user_id,kind,bucket) DO UPDATE SET n=n+1 RETURNING n").bind(user, kind, bucket).first();
    if (row.n === 1) await db.prepare("DELETE FROM ef_rate WHERE user_id=? AND kind=? AND bucket<?").bind(user, kind, bucket).run();
  } catch (e) { console.error("write count failed", kind, e?.message || e); return; }
  if (row.n > most) throw new TooMany(message);
}
