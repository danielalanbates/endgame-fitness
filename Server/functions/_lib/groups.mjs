import { publicName } from "./names.mjs";
export async function groupAction(db, user, action, body) {
  const query = (sql,...args) => db.prepare(sql).bind(...args);
  const membership = await query("SELECT g.*,m.role FROM ef_group_members m JOIN ef_groups g ON g.id=m.group_id WHERE m.user_id=?",user).first();
  if (action === "status") {
    if (membership) {
      const {results: members} = await query("SELECT a.id,a.display_name AS name,m.role FROM ef_group_members m JOIN ef_accounts a ON a.id=m.user_id WHERE m.group_id=? AND NOT EXISTS (SELECT 1 FROM ef_blocks b WHERE (b.blocker=? AND b.blocked=a.id) OR (b.blocker=a.id AND b.blocked=?)) ORDER BY m.role DESC,a.display_name",membership.id,user,user).all();
      return {group:{...membership,members:members.map(m=>({...m,name:publicName(m.name,m.id)}))}};
    }
    const {results: open} = await db.prepare("SELECT g.id,g.name,g.motto,g.emblem,count(*) AS members FROM ef_groups g JOIN ef_group_members m ON m.group_id=g.id WHERE is_open=1 GROUP BY g.id HAVING count(*)<50 ORDER BY g.name LIMIT 100").all();
    return {group:null,open};
  }
  if (action === "leave") {
    await query("DELETE FROM ef_group_members WHERE user_id=?",user).run();
    return {ok:true};
  }
  if (membership) throw Error("Invalid action: leave your current group first.");
  if (action === "create") {
    const name = String(body.name || "").trim();
    if (name.length < 3 || name.length > 32) throw Error("Invalid group name: use 3–32 characters.");
    const id = crypto.randomUUID(), code = crypto.randomUUID().replaceAll("-","").slice(0,16).toUpperCase();
    await db.batch([
      query("INSERT INTO ef_groups(id,name,motto,emblem,is_open,invite_code) VALUES(?,?,?,?,?,?)",id,name,String(body.motto || "").slice(0,160),String(body.emblem || "").slice(0,16),body.open === true ? 1 : 0,code),
      query("INSERT INTO ef_group_members(user_id,group_id,role) VALUES(?,?,'owner')",user,id)
    ]);
    return {ok:true};
  }
  if (action === "join") {
    const result = await query("INSERT OR IGNORE INTO ef_group_members(user_id,group_id,role) SELECT ?,g.id,'member' FROM ef_groups g WHERE ((g.id=? AND g.is_open=1) OR g.invite_code=?) AND (SELECT count(*) FROM ef_group_members WHERE group_id=g.id)<50 LIMIT 1", user,String(body.id || ""),String(body.code || "").trim().toUpperCase()).run();
    if (!result.meta.changes) throw Error("Invalid invitation, full group, or existing membership.");
    return {ok:true};
  }
  throw Error("Invalid group action.");
}
