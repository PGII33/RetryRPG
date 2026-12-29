import { ENEMY_STATUS_EFFECTS } from "./status-config.js";
import { totals } from "./formulas.js";
import { hasEnemyStatus } from "./combat-statuses.js";
import { syncPlayerAllyFromRun } from "./combat-units.js";

export function effectiveUnitSpeed(unit, side) {
  let spd = unit.speed || 8;
  if (side === "ally" && unit.isPlayer) {
    spd = totals().attackSpeed;
  }
  if (hasEnemyStatus(unit, "slow")) {
    spd *= ENEMY_STATUS_EFFECTS.slow.speedMultiplier;
  }
  return spd;
}

export function buildTurnQueue(c) {
  if (!c) return [];
  syncPlayerAllyFromRun(c);
  const entries = [];
  (c.allies || []).forEach((ally, index) => {
    if (ally.hp > 0) {
      const spd = effectiveUnitSpeed(ally, "ally");
      const jitter = (Math.random() - 0.5) * 0.25;
      entries.push({ side: "ally", index, uid: ally.uid, speed: spd, sortKey: spd + jitter });
    }
  });
  (c.enemies || []).forEach((enemy, index) => {
    if (enemy.hp > 0) {
      const spd = effectiveUnitSpeed(enemy, "enemy");
      const jitter = (Math.random() - 0.5) * 0.25;
      entries.push({ side: "enemy", index, uid: enemy.uid, speed: spd, sortKey: spd + jitter });
    }
  });
  const ambushed = c.ambush && c.turn === 1;
  entries.sort((a, b) => {
    if (ambushed && a.side !== b.side) return a.side === "enemy" ? -1 : 1;
    if (b.sortKey !== a.sortKey) return b.sortKey - a.sortKey;
    if (a.side !== b.side) return a.side === "ally" ? -1 : 1;
    return a.index - b.index;
  });
  c.turnQueue = entries;
  c.queueIndex = 0;
  return entries;
}
