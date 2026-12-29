// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// D1 handlers for /api/endgame/pain: a player's per-exercise pain history, and the restrictions derived from it.
// Restrictions are computed here from the stored events (pain-rules.mjs), never trusted from clients.
import { validatePainEvent, restrictionsByKey } from "./pain-rules.mjs";
import { BadRequest, checked } from "./errors.mjs";

const DAY = 86400, MAX_PER_DAY = 100, HISTORY_LIMIT = 300;
const q = (db, sql, ...args) => db.prepare(sql).bind(...args);

// An entry's id is chosen by the device. It is stored with the account in front, so the same id on two accounts is two
// entries; rows from before that was done keep their plain id and are still found.
const stored = (user, id) => user + ":" + id;
const shown = (user, id) => (String(id).startsWith(user + ":") ? String(id).slice(user.length + 1) : id);

async function history(db, user, now) {
  const { results } = await q(db,
    "SELECT id,exercise,exercise_key,area,severity,timing,note,occurred_at,kind,set_no,muscle FROM ef_pain_events WHERE user_id=? AND occurred_at>=? ORDER BY occurred_at DESC LIMIT ?",
    user, now - 365 * DAY, HISTORY_LIMIT).all();
  const events = results.map((r) => ({ id: shown(user, r.id), exercise: r.exercise, key: r.exercise_key, area: r.area, severity: r.severity, timing: r.timing, note: r.note, at: r.occurred_at, kind: r.kind ?? null, set: r.set_no ?? null, muscle: r.muscle ?? null }));
  return { events, restrictions: restrictionsByKey(events, now) };
}

export async function listPain(db, user, now) {
  return history(db, user, now);
}

/** Stores one entry. The client's id makes retries idempotent (a repeated id is ignored). */
export async function logPain(db, user, body, now) {
  let input = body?.event;
  const at = Number(input?.at);
  // An entry from a phone whose clock runs fast is filed at our time. One older than the history keeps is checked like any
  // other and then let go: it would never be listed, and refusing it would stop that phone's later entries from syncing.
  if (input && typeof input === "object" && Number.isSafeInteger(at)) {
    if (at > now + 300 && at <= now + DAY) input = { ...input, at: now };
    else if (at < now - 365 * DAY) { checked(validatePainEvent, { ...input, at: now }, now); return { ok: true, kept: false, ...(await history(db, user, now)) }; }
  }
  const ev = checked(validatePainEvent, input, now);
  const today = await q(db, "SELECT count(*) AS n FROM ef_pain_events WHERE user_id=? AND created_at>=?", user, now - DAY).first();
  if (today.n >= MAX_PER_DAY) throw new BadRequest("Invalid pain event: too many entries today.");
  // A repeat of an entry this account already has (under either form of its id) is ignored, so a retry is harmless.
  await q(db,
    "INSERT OR IGNORE INTO ef_pain_events(id,user_id,exercise,exercise_key,area,severity,timing,note,occurred_at,created_at,kind,set_no,muscle) SELECT ?,?,?,?,?,?,?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM ef_pain_events WHERE user_id=? AND id=?)",
    stored(user, ev.id), user, ev.exercise, ev.key, ev.area, ev.severity, ev.timing, ev.note, ev.at, now, ev.kind, ev.set, ev.muscle, user, ev.id).run();
  return { ok: true, ...(await history(db, user, now)) };
}

/** Removes one of the player's own entries (e.g. logged by mistake). Other players' ids match nothing. */
export async function deletePain(db, user, body, now) {
  const id = typeof body?.id === "string" ? body.id : "";
  if (!/^[\w-]{8,64}$/.test(id)) throw new BadRequest("Invalid pain event: id.");
  await q(db, "DELETE FROM ef_pain_events WHERE user_id=? AND id IN (?,?)", user, id, stored(user, id)).run();
  return { ok: true, ...(await history(db, user, now)) };
}
