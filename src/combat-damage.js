import { WEAPONS, RES_KEYS } from "./game-data.js";
import { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS } from "./status-config.js";
import { countPlayerRelics } from "./catalog.js";
import { save } from "./state.js";
import { totals, inheritedBonuses, inheritedDomainBonuses, lifeExpectancy } from "./formulas.js";
import { allyAttackPower, archiveMasteryTotalLevel, attackAvailability, attackMasteryStats, computeLifeExpectancyBonus, hasClassInHistory, scaledAllyCost } from "./progression.js";
import { hasPlayerStatus, hasEnemyStatus } from "./combat-statuses.js";

export function allyTotals(ally) {
  if (ally.isPlayer) return totals();
  if (ally.isGuest && ally.snapshot?.totals) return ally.snapshot.totals;
  return {
    strength: ally.power || 8,
    magicPower: ally.magicPower || 4,
    defense: ally.defense || 5,
    knowledge: 0,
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
    darknessRes: 0,
    poisonRes: 0,
    magicResistance: 0
  };
}

export function computeAttackStatsForAlly(ally, a, run = save.run) {
  const blindPenalty = hasPlayerStatus(ally, "blind")
    ? (PLAYER_STATUS_EFFECTS.blind?.accuracyPenalty ?? 25)
    : 0;
  const applyBlind = s => (blindPenalty ? { ...s, accuracy: Math.max(0, (s.accuracy ?? 95) - blindPenalty) } : s);

  if (ally.isPlayer) {
    const r = run;
    const inherited = inheritedBonuses();
    const stats = applyBlind(attackMasteryStats(r, a));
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
    const weaponOk = !a.weapon || a.weapon === "unarmed" || (ally.snapshot.equippedWeapons || []).includes(a.weapon);
    const manaOk = ally.mana >= det.mana;
    const hpCostAmount = a.hpCost ? Math.max(1, Math.round((ally.maxHp || 100) * a.hpCost)) : 0;
    const hpOk = !hpCostAmount || ally.hp > hpCostAmount;
    const reasons = [];
    if (!weaponOk) reasons.push(`Arme requise : ${WEAPONS[a.weapon] || a.weapon}`);
    if (!manaOk) reasons.push(`Mana insuffisant (${det.mana} requis)`);
    if (!hpOk) reasons.push(`PV insuffisants (${hpCostAmount + 1} PV requis)`);
    return {
      stats: applyBlind({ power: det.power, accuracy: det.accuracy, mana: det.mana, levelLabel: det.levelLabel || "" }),
      cost: det.mana,
      inherited: { damage: ally.snapshot.inheritedDamage || 0, manaEfficiency: 0 },
      weaponLegacy: {},
      elementLegacy: {},
      check: { available: weaponOk && manaOk && hpOk, reasons }
    };
  }
  const cost = scaledAllyCost(a.mana || 0, run);
  const manaOk = ally.mana >= cost;
  const hpCostAmount = a.hpCost ? Math.max(1, Math.round((ally.maxHp || 100) * a.hpCost)) : 0;
  const hpOk = !hpCostAmount || ally.hp > hpCostAmount;
  const available = manaOk && hpOk;
  const reasons = [];
  if (!manaOk) reasons.push(`Mana insuffisant (${cost} requis)`);
  if (!hpOk) reasons.push(`PV insuffisants (${hpCostAmount + 1} PV requis)`);
  return {
    stats: applyBlind({ power: allyAttackPower(ally, a, run), accuracy: a.accuracy || 92, mana: cost, levelLabel: "" }),
    cost,
    inherited: { damage: 0, manaEfficiency: 0 },
    weaponLegacy: {},
    elementLegacy: {},
    check: { available, reasons }
  };
}

/** Chances de toucher (en %) d'un allié ; une cible déséquilibrée est plus facile à atteindre. */
export function allyHitChance(ally, target, { stats, weaponLegacy }) {
  const offBalance = hasEnemyStatus(target, "offBalance") ? ENEMY_STATUS_EFFECTS.offBalance.accuracyBonus : 0;
  return stats.accuracy + ((allyTotals(ally).accuracy || 80) - 80) + (weaponLegacy.accuracy || 0) + offBalance;
}

/** Dégâts d'une frappe avant tout tirage aléatoire (chaos, critique, double frappe de vitesse). */
export function baseAllyDamage(ally, target, attack, attackContext, run = save.run) {
  const { stats, inherited, weaponLegacy, elementLegacy } = attackContext;
  const tot = allyTotals(ally);
  const notes = [];

  const relicBonus = attack.relicScaling
    ? (ally.isPlayer ? countPlayerRelics(run) : (ally.snapshot?.relicsCount || 0)) * attack.relicScaling
    : 0;
  const goldSource = ally.isPlayer ? (run?.gold || 0) : (ally.snapshot?.gold || 0);
  const goldBonus = attack.goldScaling ? Math.min(40, goldSource * attack.goldScaling) : 0;
  const defenseBonus = attack.defenseScaling ? (tot.defense || 0) * attack.defenseScaling : 0;
  const knowledgeBonus = attack.knowledgeScaling ? (tot.knowledge || 0) * attack.knowledgeScaling : 0;
  const archiveBonus = attack.archiveMasteryScaling
    ? (ally.isPlayer ? archiveMasteryTotalLevel(run) : (ally.snapshot?.archiveMasteryLevel || 0)) * attack.archiveMasteryScaling
    : 0;
  const lifeExpBonus = attack.lifeExpectancyScaling
    ? computeLifeExpectancyBonus(
        ally.isPlayer ? lifeExpectancy() : (ally.snapshot?.lifeExpectancy || 30),
        ally.isPlayer ? (run?.age || 16) : (ally.snapshot?.age || 16)
      )
    : 0;

  let damage =
    stats.power +
    (attack.type === "magic" ? (tot.magicPower || 0) + (elementLegacy.magicPower || 0) : (tot.strength || 0) * 0.7) +
    (attack.luckScaling ? (tot.luck || 0) * attack.luckScaling : 0) +
    relicBonus +
    goldBonus +
    defenseBonus +
    knowledgeBonus +
    archiveBonus +
    lifeExpBonus +
    (weaponLegacy.damage || 0) +
    (inherited.damage || 0);

  if (attack.guardDamageMult && attack.guardDamageMult > 1 && hasPlayerStatus(ally, "guard")) {
    damage *= attack.guardDamageMult;
    notes.push(`Protection amplifie la frappe (×${attack.guardDamageMult}).`);
  }
  const hpMult = attack.hpDamageMult || (attack.hpCost ? +(1 + attack.hpCost * 4).toFixed(2) : 1);
  if (hpMult > 1) {
    damage *= hpMult;
    notes.push(`Sacrifice vital (×${hpMult}).`);
  }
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

  const rawResist = target.res?.[attack.damage] || 0;
  const resist = (rawResist > 0 && attack.ignoreDefense)
    ? Math.round(rawResist * (1 - attack.ignoreDefense))
    : rawResist;
  damage *= Math.max(0.1, 1 - resist / 100);
  damage /= attack.hits || 1; // La puissance d'une attaque multiple se répartit entre ses frappes

  return { damage, rawResist, resist, notes };
}

export function calculateAllyDamage(ally, target, attack, attackContext, run = save.run) {
  const tot = allyTotals(ally);
  const base = baseAllyDamage(ally, target, attack, attackContext, run);
  const { rawResist, resist, notes } = base;
  let { damage } = base;

  if (Array.isArray(attack.chaosVariance) && attack.chaosVariance.length === 2) {
    const [minMult, maxMult] = attack.chaosVariance;
    const luckShift = Math.min(0.4, (tot.luck || 0) * 0.01);
    const effectiveMin = Math.min(maxMult, minMult + luckShift);
    const mult = +(effectiveMin + Math.random() * (maxMult - effectiveMin)).toFixed(2);
    damage *= mult;
    notes.push(`Chaos ×${mult}.`);
  }

  const critChance = (tot.crit || 0) +
    (attack.luckCritBonus ? (tot.luck || 0) * 0.5 + attack.luckCritBonus : 0) +
    (hasEnemyStatus(target, "offBalance") ? ENEMY_STATUS_EFFECTS.offBalance.critBonus : 0);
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
  const resLabel = resist < 0
    ? `${resist}% vulnérabilité`
    : (rawResist > 0 && attack.ignoreDefense)
      ? `${resist}% résistance appliquée (perce-défense)`
      : `${resist}% résistance appliquée`;

  return { damage, bonusHitDamage, totalDamage, critical, doubleHit, resist, resLabel, notes };
}

export function calculateEnemyDamage(enemy, ally, attack, zoneDifficulty = 1) {
  const tot = allyTotals(ally);
  const isSlowed = hasEnemyStatus(enemy, "slow");
  const isBlinded = hasEnemyStatus(enemy, "blind");
  const blindPenalty = isBlinded ? (ENEMY_STATUS_EFFECTS.blind?.accuracyPenalty ?? 25) : 0;
  const accuracy = Math.max(0, (attack.accuracy ?? 92) - blindPenalty);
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

  return { damageTaken, isSlowed, isGuarded, isBlinded, accuracy };
}

export function calculateCitadelThorns(ally, isGuarded = false, run = save.run) {
  if (!ally?.isPlayer || !hasClassInHistory(run, "citadel")) return 0;
  const tot = allyTotals(ally);
  const base = Math.max(1, (tot.defense || 0) * 0.6 + Math.max(0, tot.earthRes || 0) * 0.4);
  const guarded = isGuarded || hasPlayerStatus(ally, "guard");
  return Math.max(1, Math.round(base * (guarded ? 1.75 : 1)));
}
