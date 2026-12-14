import { WEAPONS, RES_KEYS } from "./game-data.js";
import { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS } from "./status-config.js";
import { countPlayerRelics } from "./game-helpers.js";
import { save } from "./state.js";
import { totals, inheritedBonuses, inheritedDomainBonuses } from "./formulas.js";
import { attackAvailability, attackMasteryStats } from "./progression.js";
import { hasPlayerStatus, hasEnemyStatus } from "./combat-statuses.js";

export function allyTotals(ally) {
  if (ally.isPlayer) return totals();
  if (ally.isGuest && ally.snapshot?.totals) return ally.snapshot.totals;
  return {
    strength: ally.power || 8,
    magicPower: ally.magicPower || 4,
    defense: ally.defense || 5,
    attackSpeed: ally.speed || 10,
    evasion: 6,
    accuracy: 85,
    crit: 5,
    critDamage: 150,
    luck: 3,
    maxMana: ally.maxMana || 30,
    slashRes: 0,
    pierceRes: 0,
    bluntRes: 0,
    fireRes: 0,
    iceRes: 0,
    windRes: 0,
    earthRes: 0,
    magicResistance: 0
  };
}

export function computeAttackStatsForAlly(ally, a) {
  if (ally.isPlayer) {
    const r = save.run;
    const inherited = inheritedBonuses();
    const stats = attackMasteryStats(r, a);
    const cost = Math.max(0, Math.ceil(stats.mana * (1 - (inherited.manaEfficiency || 0) / 100)));
    return {
      stats,
      cost,
      inherited,
      weaponLegacy: inheritedDomainBonuses(a.weapon),
      elementLegacy: inheritedDomainBonuses(a.element),
      check: attackAvailability(r, a, cost)
    };
  }
  if (ally.isGuest && ally.snapshot) {
    const det = ally.snapshot.attackDetails?.[a.id] || {
      power: a.power || 0,
      accuracy: a.accuracy || 95,
      mana: a.mana || 0,
      levelLabel: "",
      available: true
    };
    const weaponOk = !a.weapon || (ally.snapshot.equippedWeapons || []).includes(a.weapon);
    const manaOk = ally.mana >= det.mana;
    const reasons = [];
    if (!weaponOk) reasons.push(`Arme requise : ${WEAPONS[a.weapon] || a.weapon}`);
    if (!manaOk) reasons.push(`Mana insuffisant (${det.mana} requis)`);
    return {
      stats: { power: det.power, accuracy: det.accuracy, mana: det.mana, levelLabel: det.levelLabel || "" },
      cost: det.mana,
      inherited: { damage: ally.snapshot.inheritedDamage || 0, manaEfficiency: 0 },
      weaponLegacy: {},
      elementLegacy: {},
      check: { available: weaponOk && manaOk, reasons }
    };
  }
  // Companion / Elemental
  const cost = a.mana || 0;
  const available = ally.mana >= cost;
  const scaledPower = ally.isElemental
    ? Math.round((a.power || 0) * (1 + (ally.affinityLevel || 0) * 0.15))
    : (a.power || 0);
  return {
    stats: { power: scaledPower, accuracy: a.accuracy || 92, mana: cost, levelLabel: "" },
    cost,
    inherited: { damage: 0, manaEfficiency: 0 },
    weaponLegacy: {},
    elementLegacy: {},
    check: { available, reasons: available ? [] : [`Mana insuffisant (${cost} requis)`] }
  };
}

export function calculateAllyDamage(ally, target, attack, attackContext, run = save.run) {
  const { stats, inherited, weaponLegacy, elementLegacy } = attackContext;
  const tot = allyTotals(ally);
  const notes = [];

  const relicBonus = attack.relicScaling
    ? (ally.isPlayer ? countPlayerRelics(run) : (ally.snapshot?.relicsCount || 0)) * attack.relicScaling
    : 0;
  const goldSource = ally.isPlayer ? (run?.gold || 0) : (ally.snapshot?.gold || 0);
  const goldBonus = attack.goldScaling ? Math.min(40, goldSource * attack.goldScaling) : 0;

  let damage =
    stats.power +
    (attack.type === "magic" ? (tot.magicPower || 0) + (elementLegacy.magicPower || 0) : (tot.strength || 0) * 0.7) +
    (attack.luckScaling ? (tot.luck || 0) * attack.luckScaling : 0) +
    relicBonus +
    goldBonus +
    (weaponLegacy.damage || 0) +
    (inherited.damage || 0);

  if (ally.hp < ally.maxHp * 0.3) {
    damage *= 1.15;
    notes.push("Berserker augmente les dégâts.");
  }
  if (hasEnemyStatus(ally, "slow")) {
    damage *= ENEMY_STATUS_EFFECTS.slow.damageMultiplier;
  }
  if (target.hp < target.maxHp * 0.25) {
    damage *= 1.12;
    notes.push("Prédateur profite de la faiblesse.");
  }
  if (hasEnemyStatus(target, "defenseDown")) {
    damage *= ENEMY_STATUS_EFFECTS.defenseDown.damageMultiplier;
    notes.push("Défense réduite augmente les dégâts.");
  }

  const resist = target.res?.[attack.damage] || 0;
  damage *= Math.max(0.1, 1 - resist / 100);

  const critChance = (tot.crit || 0) + (attack.luckCritBonus ? (tot.luck || 0) * 0.5 + attack.luckCritBonus : 0);
  const critical = Math.random() * 100 < critChance;
  if (critical) damage *= (tot.critDamage || 150) / 100;
  damage = Math.max(1, Math.round(damage));

  const effectiveEnemySpeed = hasEnemyStatus(target, "slow")
    ? target.speed * ENEMY_STATUS_EFFECTS.slow.speedMultiplier
    : target.speed;
  const doubleHitChance = Math.max(0, Math.min(0.45, ((tot.attackSpeed || 8) - effectiveEnemySpeed) * 0.025));
  const doubleHit = Math.random() < doubleHitChance;
  const bonusHitDamage = doubleHit ? Math.max(1, Math.round(damage * 0.5)) : 0;
  const totalDamage = damage + bonusHitDamage;
  const resLabel = resist < 0 ? `${resist}% vulnérabilité` : `${resist}% résistance appliquée`;

  return { damage, bonusHitDamage, totalDamage, critical, doubleHit, resist, resLabel, notes };
}

export function calculateEnemyDamage(enemy, ally, attack, zoneDifficulty = 1) {
  const tot = allyTotals(ally);
  const isSlowed = hasEnemyStatus(enemy, "slow");
  const rawBase = (enemy.power || (5 + zoneDifficulty * 2)) + (attack.power || 0);
  let enemyDamage = Math.max(1, Math.round(rawBase - (tot.defense || 0) * 0.18));

  const resKey = RES_KEYS[attack.damage];
  if (resKey && tot[resKey]) {
    enemyDamage = Math.max(1, Math.round(enemyDamage * Math.max(0.2, 1 - tot[resKey] / 100)));
  }
  if (isSlowed) {
    enemyDamage = Math.max(1, Math.round(enemyDamage * ENEMY_STATUS_EFFECTS.slow.damageMultiplier));
  }
  if (hasPlayerStatus(ally, "defenseDown")) {
    enemyDamage = Math.max(1, Math.round(enemyDamage * ENEMY_STATUS_EFFECTS.defenseDown.damageMultiplier));
  }
  const isGuarded = hasPlayerStatus(ally, "guard");
  const damageTaken = isGuarded
    ? Math.max(1, Math.round(enemyDamage * PLAYER_STATUS_EFFECTS.guard.damageMultiplier))
    : enemyDamage;

  return { damageTaken, isSlowed, isGuarded };
}