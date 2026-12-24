// Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// D1 handlers for /api/endgame/group/*: one group per player, open (listed, joined by id) or private (joined by invite code).
import { publicName } from "./names.mjs";
import { flaggedIds } from "./social-api.mjs";
import { BadRequest } from "./errors.mjs";
import { refused } from "./word-filter.mjs";
const newCode = () => crypto.randomUUID().replaceAll("-","").slice(0,16).toUpperCase();
export async function groupAction(db, user, action, body, epoch = Math.floor(Date.now() / 1000)) {
  const query = (sql,...args) => db.prepare(sql).bind(...args);
  const membership = await query("SELECT g.*,m.role FROM ef_group_members m JOIN ef_groups g ON g.id=m.group_id WHERE m.user_id=?",user).first();
  if (action === "status") {
    if (membership) {
      const {results: members} = await query("SELECT a.id,a.display_name AS name,a.public_name AS chosen,m.role FROM ef_group_members m JOIN ef_accounts a ON a.id=m.user_id WHERE m.group_id=? AND NOT EXISTS (SELECT 1 FROM ef_blocks b WHERE (b.blocker=? AND b.blocked=a.id) OR (b.blocker=a.id AND b.blocked=?)) ORDER BY m.role DESC",membership.id,user,user).all();
      // listed owner first, then by the name shown (never by the account name, which would give its order away)
      const shown = members.map(({chosen,...m})=>({...m,name:publicName(m.name,m.id,chosen)}));
      return {group:{...membership,members:shown.sort((a,b)=>(b.role==="owner")-(a.role==="owner")||a.name.localeCompare(b.name))}};
    }
    // A group whose owner is quarantined, or blocked by or blocking the viewer, is not offered.
    const {results} = await query("SELECT g.id,g.name,g.motto,g.emblem,count(*) AS members,(SELECT o.user_id FROM ef_group_members o WHERE o.group_id=g.id AND o.role='owner' LIMIT 1) AS owner FROM ef_groups g JOIN ef_group_members m ON m.group_id=g.id WHERE is_open=1 AND NOT EXISTS (SELECT 1 FROM ef_group_members o JOIN ef_blocks b ON (b.blocker=? AND b.blocked=o.user_id) OR (b.blocker=o.user_id AND b.blocked=?) WHERE o.group_id=g.id AND o.role='owner') GROUP BY g.id HAVING count(*)<50 ORDER BY g.name LIMIT 100",user,user).all();
    const flagged = await flaggedIds(db, epoch);
    // Nobody reads a group's words before they are listed: one with a refused word in them is left off the list.
    return {group:null,open:results.filter(g=>!flagged.has(g.owner)&&!refused(g.name)&&!refused(g.motto)).map(({owner,...g})=>g)};
  }
  // The owner can remove a member and can replace the invite code, so a code that got around stops working.
  if (action === "kick" || action === "rotate") {
    if (membership?.role !== "owner") throw new BadRequest("Invalid action: only the group's owner can do that.");
    if (action === "rotate") {
      const code = newCode();
      await query("UPDATE ef_groups SET invite_code=? WHERE id=?",code,membership.id).run();
      return {ok:true,invite_code:code};
    }
    const target = String(body.id || "");
    if (!target || target === user) throw new BadRequest("Invalid member.");
    const result = await query("DELETE FROM ef_group_members WHERE user_id=? AND group_id=? AND role<>'owner'",target,membership.id).run();
    if (!result.meta.changes) throw new BadRequest("Invalid member.");
    return {ok:true};
  }
  if (action === "leave") {
    await query("DELETE FROM ef_group_members WHERE user_id=?",user).run();
    return {ok:true};
  }
  if (membership) throw new BadRequest("Invalid action: leave your current group first.");
  if (action === "create") {
    const name = String(body.name || "").trim(), letters = [...name].length; // characters as the table counts them, so an emoji is one
    if (letters < 3 || letters > 32) throw new BadRequest("Invalid group name: use 3–32 characters.");
    if (refused(name)) throw new BadRequest("Invalid group name: pick a different name.");
    if (refused(body.motto)) throw new BadRequest("Invalid motto: pick different words for the motto.");
    // An account whose social actions are paused can still keep a private group; it cannot put text on the open list.
    if (body.open === true && (await flaggedIds(db, epoch)).has(user)) throw new BadRequest("Invalid action: open groups are paused on your account while reports are reviewed.");
    const id = crypto.randomUUID(), code = newCode();
    await db.batch([
      query("INSERT INTO ef_groups(id,name,motto,emblem,is_open,invite_code) VALUES(?,?,?,?,?,?)",id,name,String(body.motto || "").slice(0,160),String(body.emblem || "").slice(0,16),body.open === true ? 1 : 0,code),
      query("INSERT INTO ef_group_members(user_id,group_id,role) VALUES(?,?,'owner')",user,id)
    ]);
    return {ok:true};
  }
  if (action === "join") {
    const result = await query("INSERT OR IGNORE INTO ef_group_members(user_id,group_id,role) SELECT ?,g.id,'member' FROM ef_groups g WHERE ((g.id=? AND g.is_open=1) OR g.invite_code=?) AND (SELECT count(*) FROM ef_group_members WHERE group_id=g.id)<50 LIMIT 1", user,String(body.id || ""),String(body.code || "").trim().toUpperCase()).run();
    if (!result.meta.changes) throw new BadRequest("Invalid invitation, full group, or existing membership.");
    return {ok:true};
  }
  throw new BadRequest("Invalid group action.");
}
