import { WEAPONS, ELEMENTS, CLASSES, BASE_ELEMENT_XP, BASE_WEAPON_XP } from "./game-data.js";
import { ENEMY_STATUS_EFFECTS } from "./status-config.js";
import { fmtGold } from "./format.js";
import { warn } from "./feedback.js";
import { save, combat } from "./state.js";
import { lifeExpectancy } from "./formulas.js";
import { classLineage, classProgressionHistory, level } from "./progression.js";
import { gainClassXp, gainMastery, log } from "./gains.js";
import { spendGold } from "./economy.js";
import { checkAgingMortality } from "./lifecycle.js";
import {
  applyEnemyStatuses, applyPlayerStatuses, hasEnemyStatus, normalizeEnemyStatuses, processEnemyTurnStatuses
} from "./combat-statuses.js";
import {
  allAlliesDead, allEnemiesDead, ensureValidSelectedTarget, syncPlayerAllyFromRun, syncRunFromPlayerAlly
} from "./combat-units.js";
import {
  allyTotals, calculateAllyDamage, calculateCitadelThorns, calculateEnemyDamage, computeAttackStatsForAlly
} from "./combat-damage.js";
import { chooseEnemyAttack } from "./combat-ai.js";

let onFinishCombat = null;

/** `combat.js` enregistre ici la conclusion du combat, ce qui évite un import circulaire. */
export function registerFinishCombat(callback) {
  onFinishCombat = callback;
}

export function triggerFinishCombat(win) {
  onFinishCombat?.(win);
}

export function applyCitadelThorns(c, attacker, targetAlly, isGuarded, run = save.run) {
  const thorns = calculateCitadelThorns(targetAlly, isGuarded, run);
  if (!thorns || !attacker || attacker.hp <= 0) return "";
  attacker.hp = Math.max(0, attacker.hp - thorns);
  let msg = ` Riposte de Citadelle : ${attacker.name} subit ${thorns} dégâts${isGuarded ? " (Protection)" : ""}.`;
  if (attacker.hp <= 0) {
    msg += ` ${attacker.name} est vaincu !`;
    ensureValidSelectedTarget(c);
  }
  return msg;
}

/** Prélève les coûts d'une attaque et renvoie leur résumé pour le journal de combat. */
function payAttackCosts(ally, a, manaCost) {
  const r = save.run;
  let line = "";
  ally.mana = Math.max(0, ally.mana - manaCost);
  if (ally.isPlayer) r.mana = ally.mana;
  if (a.goldCost && ally.isPlayer) {
    spendGold(a.goldCost);
    line += ` (-${fmtGold(a.goldCost, "or")})`;
  }
  if (a.hpCost) {
    const hpCost = Math.max(1, Math.round((ally.maxHp || 100) * a.hpCost));
    ally.hp = Math.max(1, ally.hp - hpCost);
    if (ally.isPlayer) r.hp = ally.hp;
    line += ` (-${hpCost} PV)`;
  }
  if (a.ageCost && ally.isPlayer) {
    r.age += a.ageCost;
    line += ` (+${a.ageCost} an${a.ageCost > 1 ? "s" : ""} d'âge)`;
  }
  return line;
}

function gainAttackClassXp(ally, a) {
  const r = save.run;
  if (!ally.isPlayer || !a.classId) return "";
  const inLineage = classLineage(r.classId).includes(a.classId);
  if (!inLineage && !classProgressionHistory(r).includes(a.classId)) return "";
  const classXp = gainClassXp(0.25, inLineage ? null : a.classId);
  log(`Attaque de ${CLASSES[a.classId].name} : +${classXp} XP de classe.`);
  return ` +${classXp} XP de classe.`;
}

/** Chaque attaque d'un élémentaire fait progresser l'affinité correspondante du personnage. */
function gainElementalXp(ally) {
  if (!ally.isElemental) return "";
  const gained = gainMastery("elementMastery", ally.element, BASE_ELEMENT_XP);
  log(`Attaque de ${ally.name} : +${gained} XP de ${ELEMENTS[ally.element]}.`);
  return ` +${gained} XP de ${ELEMENTS[ally.element]}.`;
}

function healWeakestAlly(c, ally, magicPower) {
  const target = c.allies
    .filter(u => u.hp > 0)
    .sort((x, y) => (x.hp / x.maxHp) - (y.hp / y.maxHp))[0] || ally;
  const heal = 16 + magicPower * 0.4;
  target.hp = Math.min(target.maxHp, target.hp + heal);
  if (target.isPlayer) save.run.hp = target.hp;
  c.lastTargetId = target.uid;
  return target.uid === ally.uid
    ? ` Soin de ${Math.round(heal)} PV.`
    : ` Soigne ${target.name} de ${Math.round(heal)} PV.`;
}

/** Applique les altérations d'état d'une attaque réussie, y compris l'auto-empoisonnement. */
function applyAttackStatuses(ally, enemy, a) {
  const poisonLevel = a.selfPoison && ally.isPlayer
    ? Math.min(7, level(save.run.techniqueMastery?.poisonResistance?.xp || 0) + 1)
    : 1;
  const chance = a.statusChance ?? 1;
  let line = "";
  const inflict = specs => {
    const messages = applyEnemyStatuses(enemy, specs, chance);
    if (messages.length) line += ` ${messages.join(", ")}.`;
  };
  if (enemy.hp > 0 && a.status?.length) {
    inflict(a.selfPoison
      ? a.status.map(status => (status === "poison" ? { id: "poison", level: poisonLevel } : status))
      : a.status);
  }
  if (enemy.hp > 0 && a.randomStatus?.length) {
    inflict([a.randomStatus[Math.floor(Math.random() * a.randomStatus.length)]]);
  }
  if (a.selfPoison) {
    const messages = applyPlayerStatuses(ally, [{ id: "poison", level: poisonLevel }]);
    if (messages.length) line += ` Auto-poison : ${messages.join(", ")}.`;
  }
  return line;
}

function strikeEnemy(c, ally, enemy, a, attackContext, tot) {
  const r = save.run;
  const { stats, weaponLegacy } = attackContext;
  c.lastTargetId = enemy.uid;
  normalizeEnemyStatuses(enemy);

  if (Math.random() * 100 > stats.accuracy + ((tot.accuracy || 80) - 80) + (weaponLegacy.accuracy || 0)) {
    return ` ${enemy.name} esquive l'attaque.`;
  }

  const hit = calculateAllyDamage(ally, enemy, a, attackContext, r);
  let line = hit.notes.length ? ` ${hit.notes.join(" ")}` : "";
  enemy.hp = Math.max(0, enemy.hp - hit.totalDamage);
  line += ` ${enemy.name} subit ${hit.damage} dégâts${hit.critical ? " critiques" : ""}${hit.doubleHit ? ` + ${hit.bonusHitDamage} (double frappe)` : ""} (${hit.resLabel}).`;

  if (ally.isPlayer && a.weapon) {
    const masteryGain = gainMastery("weaponMastery", a.weapon, BASE_WEAPON_XP);
    log(`Attaque avec ${WEAPONS[a.weapon]} : +${masteryGain} XP de compétence.`);
  }
  if (a.goldGain && ally.isPlayer) {
    const bonusGold = Math.max(1, Math.round(a.goldGain + (tot.luck || 0) * 0.5));
    r.gold = (r.gold || 0) + bonusGold;
    save.legacy.goldEarned = (save.legacy.goldEarned || 0) + bonusGold;
    line += ` (+${fmtGold(bonusGold, "or")})`;
  }
  line += applyAttackStatuses(ally, enemy, a);
  if (enemy.hp <= 0) {
    line += ` ${enemy.name} est vaincu !`;
    ensureValidSelectedTarget(c);
  }
  return line;
}

/** Exécute l'attaque d'un allié. Renvoie `false` si elle est impossible. */
export function executeAllyAttack(allyIndex, a, targetIndex) {
  const c = combat;
  if (!c || c.finished || !a) return false;
  const ally = c.allies[allyIndex];
  if (!ally || ally.hp <= 0) return false;
  syncPlayerAllyFromRun(c);

  const tot = allyTotals(ally);
  const attackContext = computeAttackStatsForAlly(ally, a);
  const { stats, cost, check } = attackContext;
  if (!check.available) {
    if (ally.isPlayer) warn(check.reasons[0] || "Attaque indisponible.");
    return false;
  }

  const isOffensive = a.type !== "heal" && a.type !== "buff";
  const enemy = isOffensive
    ? c.enemies[Number.isInteger(targetIndex) && c.enemies[targetIndex]?.hp > 0 ? targetIndex : ensureValidSelectedTarget(c)]
    : null;
  if (isOffensive && !(enemy?.hp > 0)) return false;

  const levelTag = (ally.isPlayer && !a.classId && (a.weapon || a.element)) ? ` (${stats.levelLabel})` : "";
  const actorPrefix = c.allies.length > 1 ? `${ally.name} · ` : "";
  let line = `Tour ${c.turn} : ${actorPrefix}${a.name}${levelTag}.`;
  line += payAttackCosts(ally, a, cost);
  line += gainAttackClassXp(ally, a);
  line += gainElementalXp(ally);
  c.actingId = ally.uid;

  if (a.type === "heal") {
    line += healWeakestAlly(c, ally, tot.magicPower || 0);
  } else if (a.type === "buff") {
    const messages = applyPlayerStatuses(ally, ["guard"]);
    if (ally.isPlayer) syncRunFromPlayerAlly(c);
    c.lastTargetId = ally.uid;
    line += ` ${messages.join(", ") || "Protection active"}.`;
  } else {
    line += strikeEnemy(c, ally, enemy, a, attackContext, tot);
  }

  c.log.unshift(line);
  if (ally.isPlayer) syncRunFromPlayerAlly(c);
  if (a.ageCost && ally.isPlayer && save.run.age > lifeExpectancy() && checkAgingMortality()) return true;
  if (allEnemiesDead(c)) triggerFinishCombat(true);
  return true;
}

export function executeEnemyTurn(enemyIndex) {
  const c = combat;
  if (!c || c.finished) return;
  const e = c.enemies[enemyIndex];
  if (!e || e.hp <= 0) return;

  syncPlayerAllyFromRun(c);
  normalizeEnemyStatuses(e);
  c.actingId = e.uid;

  const statusTurn = processEnemyTurnStatuses(e);
  if (statusTurn.diedFromStatus) {
    ensureValidSelectedTarget(c);
    if (allEnemiesDead(c)) {
      triggerFinishCombat(true);
    }
    return;
  }
  if (statusTurn.stunned) {
    c.lastTargetId = e.uid;
    c.log.unshift(`${e.name} est étourdi et ne peut pas agir ce tour.`);
    return;
  }

  const chosen = chooseEnemyAttack(c, e);
  const livingEnemies = c.enemies.filter(u => u.hp > 0);

  if (chosen.type === "heal") {
    const targets = chosen.target === "all"
      ? livingEnemies
      : [livingEnemies.slice().sort((x, y) => (x.hp / x.maxHp) - (y.hp / y.maxHp))[0]];
    const amount = chosen.power || 14;
    targets.forEach(t => {
      t.hp = Math.min(t.maxHp, t.hp + amount);
    });
    c.lastTargetId = targets[0]?.uid || e.uid;
    c.log.unshift(`${e.name} utilise ${chosen.name} et restaure ${amount} PV.`);
    return;
  }

  if (chosen.type === "buff") {
    const targets = chosen.target === "all" ? livingEnemies : [e];
    targets.forEach(t => applyEnemyStatuses(t, ["guard"]));
    c.lastTargetId = targets[0]?.uid || e.uid;
    c.log.unshift(`${e.name} utilise ${chosen.name} (Protection active).`);
    return;
  }

  const livingAllies = c.allies.filter(a => a.hp > 0);
  if (!livingAllies.length) return;
  const targets = chosen.target === "all"
    ? livingAllies
    : [livingAllies[Math.floor(Math.random() * livingAllies.length)]];

  const isSlowed = hasEnemyStatus(e, "slow");
  const effectiveEnemySpeed = isSlowed ? e.speed * ENEMY_STATUS_EFFECTS.slow.speedMultiplier : e.speed;

  for (const ally of targets) {
    if (ally.hp <= 0) continue;
    c.lastTargetId = ally.uid;
    const tot = allyTotals(ally);

    const { damageTaken, isGuarded, isBlinded, accuracy } = calculateEnemyDamage(e, ally, chosen, c.zone?.difficulty || 1);

    if (Math.random() * 100 > accuracy) {
      c.log.unshift(`${e.name} utilise ${chosen.name} sur ${ally.name}${isBlinded ? " (aveuglé)" : ""}, mais échoue !`);
      continue;
    }

    const dodgeChance = Math.max(0.02, Math.min(0.65, ((tot.evasion || 6) - effectiveEnemySpeed * 0.5) / 100));
    if (Math.random() < dodgeChance) {
      c.log.unshift(`${ally.name} esquive ${chosen.name} de ${e.name} !`);
      continue;
    }

    ally.hp -= damageTaken;
    let statusMsg = "";
    if (ally.hp > 0 && chosen.status?.length) {
      const applied = applyPlayerStatuses(ally, chosen.status.map(id => ({ id, chance: chosen.statusChance ?? 1 })));
      if (applied.length) statusMsg = ` (${applied.join(", ")})`;
    }
    const thornsMsg = damageTaken > 0
      ? applyCitadelThorns(c, e, ally, isGuarded, save.run)
      : "";
    const targetPrefix = c.allies.length > 1 ? ` à ${ally.name}` : "";
    c.log.unshift(`${e.name} (${chosen.name}) inflige ${damageTaken} dégâts${targetPrefix}${isSlowed ? " (ralenti)" : ""}${isGuarded ? " (Garde)" : ""}${statusMsg}.${thornsMsg}`);

    if (ally.isPlayer && ally.hp <= 0 && Math.random() < 0.12) {
      ally.hp = 1;
      c.log.unshift("Dernier souffle : vous survivez à l'attaque mortelle.");
    } else if (ally.hp <= 0) {
      ally.hp = 0;
      if (c.allies.length > 1) {
        c.log.unshift(`${ally.name} est hors de combat !`);
      }
    }
    if (ally.isPlayer) syncRunFromPlayerAlly(c);
    if (allAlliesDead(c)) {
      triggerFinishCombat(false);
      return;
    }
    if (allEnemiesDead(c)) {
      triggerFinishCombat(true);
      return;
    }
    if (e.hp <= 0) {
      break;
    }
  }
}
