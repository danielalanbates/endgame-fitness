// Gym Party server actions (Server/migrations/0005_gym_party.sql). Polling transport.
// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
import { PARTY_CAP, partyHP, hitDamage, newCode, normalizeCode, validCode } from "./gym-party.mjs";
import { decodeCard } from "./player-card.mjs";

const IDLE = 600, MAX_AGE = 6 * 3600, KEEP_CLOSED = 86400;
const MONDAY = 345600, WEEK = 604800;
const BOSSES = [["ironjaw", "Ironjaw the Plate Hoarder", "🏋️"], ["cardio_wraith", "The Cardio Wraith", "🏃"], ["chalk_golem", "Chalk Golem", "✋"], ["squat_rack_curler", "The Squat-Rack Curler", "💪"], ["doms_dragon", "DOMS, the Two-Day Dragon", "🔥"], ["plateau_titan", "Plateau Titan", "⛰️"], ["mirror_lich", "The Mirror Lich", "✨"], ["rest_day_hydra", "Rest-Day Hydra", "⚡"]];
export const bossForWeek = t => BOSSES[((Math.floor((t - MONDAY) / WEEK) % 8) + 8) % 8];

export class PartyError extends Error { constructor(message, status = 400) { super(message); this.status = status; } }

async function verifiedCard(card, name) {
  if (card == null || card === "") return null;
  let decoded;
  try { decoded = await decodeCard(String(card).slice(0, 4000)); } catch (e) { throw new PartyError(e.message); }
  if (decoded.n.trim().toLowerCase() !== String(name).trim().toLowerCase()) throw new PartyError("That player card belongs to someone else.");
  return String(card).slice(0, 4000);
}

async function housekeeping(db, now) {
  await db.prepare("UPDATE ef_parties SET closed_at=? WHERE closed_at IS NULL AND created_at<?").bind(now, now - MAX_AGE).run();
  await db.prepare("DELETE FROM ef_parties WHERE closed_at IS NOT NULL AND closed_at<?").bind(now - KEEP_CLOSED).run();
}

async function partyState(db, code, now, since = 0) {
  const p = await db.prepare("SELECT * FROM ef_parties WHERE code=?").bind(code).first();
  if (!p || p.closed_at) throw new PartyError("No party with that code.", 404);
  const { results: members } = await db.prepare("SELECT user_id AS userId,name,card,joined_at AS joinedAt FROM ef_party_members WHERE code=? AND last_seen>=? ORDER BY joined_at").bind(code, now - IDLE).all();
  const { results: hits } = p.raid_id
    ? await db.prepare("SELECT id,seq,player,exercise,damage,at FROM ef_party_hits WHERE code=? AND raid_id=? AND seq>? ORDER BY seq DESC LIMIT 500").bind(code, p.raid_id, Number(since) || 0).all()
    : { results: [] };
  return {
    code, seq: p.seq, members,
    boss: p.raid_id ? { raidId: p.raid_id, bossId: p.boss_id, name: p.boss_name, symbol: p.boss_symbol, hp: p.boss_hp, damage: p.boss_damage, defeatedAt: p.defeated_at } : null,
    hits,
  };
}
async function requireMember(db, code, user, now) {
  const m = await db.prepare("SELECT m.user_id FROM ef_party_members m JOIN ef_parties p ON p.code=m.code WHERE m.code=? AND m.user_id=? AND p.closed_at IS NULL").bind(code, user.id).first();
  if (!m) throw new PartyError("Join the party first.", 403);
  await db.prepare("UPDATE ef_party_members SET last_seen=? WHERE code=? AND user_id=?").bind(now, code, user.id).run();
}

/** user: {id, display_name}. body: parsed JSON (or query for state). */
export async function partyAction(db, user, action, body, now = Math.floor(Date.now() / 1000), random) {
  await housekeeping(db, now);
  const name = String(body.name || user.display_name || "Player").trim().slice(0, 60) || "Player";
  if (action === "create") {
    const card = await verifiedCard(body.card, name);
    for (let attempt = 0; attempt < 8; attempt++) {
      const code = newCode(random);
      const clash = await db.prepare("SELECT code FROM ef_parties WHERE code=?").bind(code).first();
      if (clash) continue;
      await db.batch([
        db.prepare("INSERT INTO ef_parties(code,created_by,created_at) VALUES(?,?,?)").bind(code, user.id, now),
        db.prepare("INSERT INTO ef_party_members(code,user_id,name,card,joined_at,last_seen) VALUES(?,?,?,?,?,?)").bind(code, user.id, name, card, now, now),
      ]);
      return { party: await partyState(db, code, now) };
    }
    throw new PartyError("Couldn't make a party code. Try again.", 503);
  }
  const code = normalizeCode(body.code);
  if (!validCode(code)) throw new PartyError("No party with that code.", 404);
  if (action === "join") {
    const p = await db.prepare("SELECT closed_at FROM ef_parties WHERE code=?").bind(code).first();
    if (!p || p.closed_at) throw new PartyError("No party with that code.", 404);
    const card = await verifiedCard(body.card, name);
    const already = await db.prepare("SELECT user_id FROM ef_party_members WHERE code=? AND user_id=?").bind(code, user.id).first();
    if (!already) {
      await db.prepare("DELETE FROM ef_party_members WHERE code=? AND last_seen<?").bind(code, now - IDLE).run();
      const { n } = await db.prepare("SELECT count(*) AS n FROM ef_party_members WHERE code=?").bind(code).first();
      if (n >= PARTY_CAP) throw new PartyError("That party is full.", 409);
      await db.prepare("INSERT INTO ef_party_members(code,user_id,name,card,joined_at,last_seen) VALUES(?,?,?,?,?,?)").bind(code, user.id, name, card, now, now).run();
    } else {
      await db.prepare("UPDATE ef_party_members SET name=?,card=COALESCE(?,card),last_seen=? WHERE code=? AND user_id=?").bind(name, card, now, code, user.id).run();
    }
    return { party: await partyState(db, code, now) };
  }
  if (action === "state") {
    await requireMember(db, code, user, now);
    return { party: await partyState(db, code, now, body.since) };
  }
  if (action === "summon") {
    await requireMember(db, code, user, now);
    const { n } = await db.prepare("SELECT count(*) AS n FROM ef_party_members WHERE code=? AND last_seen>=?").bind(code, now - IDLE).first();
    const [bossId, bossName, symbol] = bossForWeek(now);
    await db.prepare("UPDATE ef_parties SET raid_id=?,boss_id=?,boss_name=?,boss_symbol=?,boss_hp=?,boss_damage=0,defeated_at=NULL WHERE code=?")
      .bind(crypto.randomUUID(), bossId, bossName, symbol, partyHP(n), code).run();
    return { party: await partyState(db, code, now) };
  }
  if (action === "hit") {
    await requireMember(db, code, user, now);
    const weight = Number(body.weight), reps = Number(body.reps);
    if (!Number.isFinite(weight) || weight < 0 || weight > 1500) throw new PartyError("Weight must be 0–1500 lb.");
    if (!Number.isInteger(reps) || reps < 1 || reps > 100) throw new PartyError("Reps must be 1–100.");
    const exercise = String(body.exercise || "").trim().slice(0, 80) || "Set";
    const id = String(body.id || "").slice(0, 64);
    if (!/^[A-Za-z0-9-]{8,64}$/.test(id)) throw new PartyError("Bad hit id.");
    const p = await db.prepare("SELECT * FROM ef_parties WHERE code=?").bind(code).first();
    if (!p.raid_id) throw new PartyError("Summon a boss first.", 409);
    const dup = await db.prepare("SELECT id FROM ef_party_hits WHERE code=? AND raid_id=? AND id=?").bind(code, p.raid_id, id).first();
    if (!dup && !p.defeated_at) {
      const last = await db.prepare("SELECT max(at) AS at FROM ef_party_hits WHERE code=? AND user_id=?").bind(code, user.id).first();
      if (last?.at != null && last.at >= now) throw new PartyError("One set per second, please.", 429);
      const me = await db.prepare("SELECT name FROM ef_party_members WHERE code=? AND user_id=?").bind(code, user.id).first();
      const damage = hitDamage(weight, reps);
      await db.batch([
        db.prepare("UPDATE ef_parties SET seq=seq+1 WHERE code=?").bind(code),
        db.prepare("INSERT OR IGNORE INTO ef_party_hits(code,raid_id,id,seq,user_id,player,exercise,damage,at) SELECT ?,?,?,seq,?,?,?,?,? FROM ef_parties WHERE code=?")
          .bind(code, p.raid_id, id, user.id, me.name, exercise, damage, now, code),
        db.prepare("UPDATE ef_parties SET boss_damage=(SELECT COALESCE(sum(damage),0) FROM ef_party_hits WHERE code=? AND raid_id=?) WHERE code=?").bind(code, p.raid_id, code),
        db.prepare("UPDATE ef_parties SET defeated_at=? WHERE code=? AND defeated_at IS NULL AND boss_damage>=boss_hp").bind(now, code),
      ]);
    }
    return { party: await partyState(db, code, now) };
  }
  if (action === "leave") {
    await db.prepare("DELETE FROM ef_party_members WHERE code=? AND user_id=?").bind(code, user.id).run();
    const { n } = await db.prepare("SELECT count(*) AS n FROM ef_party_members WHERE code=? AND last_seen>=?").bind(code, now - IDLE).first();
    if (!n) await db.prepare("UPDATE ef_parties SET closed_at=? WHERE code=?").bind(now, code).run();
    return { ok: true };
  }
  throw new PartyError("Not found", 404);
}
