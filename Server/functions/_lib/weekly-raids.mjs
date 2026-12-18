// weekly-raids.mjs — past weekly raid rewards. Copyright © 2026 Daniel Bates / Bates LLC. All rights reserved.
// Raid bosses were removed in 7.60.0 (Community now centres on friends). Nothing writes new raid hits any more, but the
// rewards players already earned (ef_raid_rewards) still load into their save, so no one loses XP, titles or auras.
import { BOSS_CATALOG } from "./raid-rules.mjs";

export async function raidRewards(db,user) {
  const {results} = await db.prepare("SELECT owner,week,boss,won FROM ef_raid_rewards WHERE user_id=? ORDER BY week DESC").bind(user).all();
  return results.map(r=>{
    const boss=BOSS_CATALOG.find(b=>b.id===r.boss);
    if (!boss) return null;
    return {id:r.owner+"|"+r.week,week:r.week,title:boss.reward_title,aura:boss.reward_cosmetic,xp:r.won?boss.reward_xp:0};
  }).filter(Boolean);
}
