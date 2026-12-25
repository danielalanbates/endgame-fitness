// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved. · https://batesai.org · help@batesai.org
// How an account save is kept in ef_state.data. D1 refuses a value over 2,000,000 bytes, which plain JSON reaches at about 750
// workouts, so a big save is gzipped ("gz1:" + base64) and a small one stays readable JSON. Every read goes through unpackState.
import { BadRequest } from "./errors.mjs";
const MARK = "gz1:", PACK_OVER = 1_400_000, MAX_STORED = 1_900_000;
const through = async (bytes, stream) => new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer());

/** Sizes are bytes, not characters: text outside ASCII takes two to four bytes a character. A save that is still too big once packed is refused here, with a reason, instead of by the database without one. */
export async function packState(state, over = PACK_OVER, max = MAX_STORED) {
  const text = JSON.stringify(state), bytes = new TextEncoder().encode(text);
  if (bytes.length <= over) return text;
  const z = await through(bytes, new CompressionStream("gzip"));
  let bin = "";
  for (let i = 0; i < z.length; i += 32768) bin += String.fromCharCode(...z.subarray(i, i + 32768));
  const packed = MARK + btoa(bin);
  if (packed.length > max) throw new BadRequest("Payload too large: this save is bigger than the account can hold.");
  return packed;
}
/** The saved state, or null when there is none or it cannot be read. */
export async function unpackState(data) {
  if (typeof data !== "string" || !data) return null;
  if (!data.startsWith(MARK)) return JSON.parse(data);
  const bin = atob(data.slice(MARK.length)), z = Uint8Array.from(bin, c => c.charCodeAt(0));
  return JSON.parse(new TextDecoder().decode(await through(z, new DecompressionStream("gzip"))));
}

// Workouts as rows (8.13.0, item 2 of the 8.4.0 backend list). A save's finished workouts, each with its
// port.sessionsMeta entry, are kept one per row in ef_workouts; ef_state.data keeps everything else. The rows count
// only while ef_state.rows_write equals ef_state.write_id, which the same batch sets. A save written by a build that
// knew nothing of rows changes write_id and not rows_write, so it is read whole from ef_state.data, as before.
const isObj = (x) => x && typeof x === "object" && !Array.isArray(x);
const ROW_CHUNK = 900_000; // bytes of row JSON per statement, well under D1's 2,000,000-byte value limit

async function digest(text) {
  const d = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  return Array.from(d.subarray(0, 16), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * { blob, rows }: `blob` is the save with players[0].sessions emptied and the moved sessionsMeta entries taken out
 * (the key goes when nothing is left in it); `rows` is one { id, ord, finished, v, h } per workout. The input is not changed.
 */
export async function splitState(state) {
  const player = state?.players?.[0];
  if (!player || !Array.isArray(player.sessions)) return { blob: state, rows: [] };
  const meta = isObj(player.port?.sessionsMeta) ? player.port.sessionsMeta : null, moved = new Set(), rows = [];
  for (let ord = 0; ord < player.sessions.length; ord++) {
    const s = player.sessions[ord], m = meta && Object.hasOwn(meta, s.id) ? meta[s.id] : undefined;
    if (m !== undefined) moved.add(s.id);
    const v = JSON.stringify(m === undefined ? { s } : { s, m });
    rows.push({ id: s.id, ord, finished: Number.isFinite(s.finished) ? s.finished : null, v, h: await digest(v) });
  }
  const out = { ...player, sessions: [] };
  if (meta && moved.size) {
    const left = Object.fromEntries(Object.entries(meta).filter(([k]) => !moved.has(k)));
    const { sessionsMeta, ...port } = player.port;
    out.port = Object.keys(left).length ? { ...port, sessionsMeta: left } : port;
  }
  return { blob: { ...state, players: [out, ...state.players.slice(1)] }, rows };
}

/** The save put back together from its blob and its rows (each { v }, in `ord` order). */
export function joinState(blob, rows) {
  const player = blob?.players?.[0];
  if (!player) return blob;
  const sessions = [], pairs = [];
  for (const r of rows) {
    const { s, m } = JSON.parse(r.v);
    sessions.push(s);
    if (m !== undefined) pairs.push([s.id, m]);
  }
  const meta = Object.fromEntries(pairs); // own keys even for an id like "__proto__"
  const out = { ...player, sessions: [...sessions, ...(Array.isArray(player.sessions) ? player.sessions : [])] };
  if (Object.keys(meta).length) {
    const port = isObj(player.port) ? player.port : {};
    out.port = { ...port, sessionsMeta: { ...(isObj(port.sessionsMeta) ? port.sessionsMeta : {}), ...meta } };
  }
  return { ...blob, players: [out, ...blob.players.slice(1)] };
}

/**
 * The statements that bring an account's rows in line with `rows`, each run only if the save that wrote `writeId`
 * landed (put them in the same batch, after the save). `known` is id -> "h:ord" of the rows already held, so a
 * workout that has not changed is not written again. Rows no longer in the save are removed.
 */
export function rowStatements(db, userId, writeId, rows, known = new Map()) {
  const landed = "EXISTS(SELECT 1 FROM ef_state WHERE user_id=? AND write_id=?)";
  const changed = rows.filter((r) => known.get(r.id) !== r.h + ":" + r.ord), out = [];
  for (let i = 0; i < changed.length;) {
    const chunk = [];
    let size = 0;
    while (i < changed.length && (!chunk.length || size + changed[i].v.length < ROW_CHUNK)) { size += changed[i].v.length; chunk.push(changed[i++]); }
    out.push(db.prepare(`INSERT INTO ef_workouts(user_id,id,ord,finished,h,v)
      SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.ord'),json_extract(value,'$.finished'),json_extract(value,'$.h'),json_extract(value,'$.v')
      FROM json_each(?) WHERE ${landed}
      ON CONFLICT(user_id,id) DO UPDATE SET ord=excluded.ord,finished=excluded.finished,h=excluded.h,v=excluded.v`)
      .bind(userId, JSON.stringify(chunk.map(({ id, ord, finished, h, v }) => ({ id, ord, finished, h, v }))), userId, writeId));
  }
  out.push(db.prepare(`DELETE FROM ef_workouts WHERE user_id=? AND id NOT IN (SELECT value FROM json_each(?)) AND ${landed}`)
    .bind(userId, JSON.stringify(rows.map((r) => r.id)), userId, writeId));
  return out;
}

/** id -> "h:ord" for the rows an account holds now. */
export async function knownRows(db, userId) {
  const { results } = await db.prepare("SELECT id,h,ord FROM ef_workouts WHERE user_id=?").bind(userId).all();
  return new Map(results.map((r) => [r.id, r.h + ":" + r.ord]));
}

/**
 * Whole saves for `ids`: id -> { state, revision }, from ef_state rows read with `data,revision,write_id,rows_write`.
 * Saves whose workouts live in rows get them back from ef_workouts in one read. An unreadable save reads as null.
 */
export async function joinRows(db, stateRows) {
  const split = stateRows.filter((r) => r.rows_write && r.rows_write === r.write_id).map((r) => r.user_id), byUser = new Map();
  if (split.length) {
    const { results } = await db.prepare("SELECT user_id,v FROM ef_workouts WHERE user_id IN (SELECT value FROM json_each(?)) ORDER BY user_id,ord")
      .bind(JSON.stringify(split)).all();
    for (const r of results) { if (!byUser.has(r.user_id)) byUser.set(r.user_id, []); byUser.get(r.user_id).push(r); }
  }
  const out = new Map();
  for (const r of stateRows) {
    let state = null;
    try {
      state = await unpackState(r.data);
      if (state && r.rows_write && r.rows_write === r.write_id) state = joinState(state, byUser.get(r.user_id) || []);
    } catch (e) { console.error("save unreadable", e?.message || e); state = null; }
    out.set(r.user_id, { state, revision: r.revision });
  }
  return out;
}
