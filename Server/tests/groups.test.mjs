import test from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {readFileSync} from "node:fs";
import {groupAction} from "../functions/_lib/groups.mjs";

test("closed group requires invitation and transfers ownership on account deletion", async () => {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec("PRAGMA foreign_keys=ON; CREATE TABLE ef_accounts(id TEXT PRIMARY KEY, display_name TEXT); INSERT INTO ef_accounts VALUES ('a','Ada'),('b','Bea')");
  sqlite.exec(readFileSync(new URL("../migrations/0003_guilds.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../migrations/0010_groups.sql",import.meta.url),"utf8"));
  sqlite.exec("CREATE TABLE ef_blocks(blocker TEXT NOT NULL, blocked TEXT NOT NULL)"); // from 0007; the member list leaves out blocked players
  function prepare(sql,args=[]) {
    return {bind:(...a)=>prepare(sql,a),first:()=>sqlite.prepare(sql).get(...args),all:()=>({results:sqlite.prepare(sql).all(...args)}),run:()=>({meta:sqlite.prepare(sql).run(...args)})};
  }
  const db={prepare,batch:statements=>{
    sqlite.exec("BEGIN");
    try { statements.forEach(stmt=>stmt.run()); sqlite.exec("COMMIT"); }
    catch(e) { sqlite.exec("ROLLBACK"); throw e; }
  }};
  await groupAction(db,"a","create",{name:"The Dragons"});
  const {group} = await groupAction(db,"a","status",{});
  assert.equal(group.members.length,1);
  assert.deepEqual((await groupAction(db,"b","status",{})).open,[]);
  await assert.rejects(groupAction(db,"b","join",{id:group.id}));
  await groupAction(db,"b","join",{code:group.invite_code.toLowerCase()});
  sqlite.exec("DELETE FROM ef_accounts WHERE id='a'");
  assert.equal((await groupAction(db,"b","status",{})).group.role,"owner");
  await groupAction(db,"b","leave",{});
  assert.equal(sqlite.prepare("SELECT count(*) AS n FROM ef_groups").get().n,0);
  sqlite.close();
});
