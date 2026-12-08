import {
  WEAPONS, CLASSES, ATTACKS, ENEMY_ATTACKS, CREATURES, COMPANIONS, COOP_ENCOUNTERS,
  STATUS, ZONES, RES_KEYS, BASE_WEAPON_XP, BASE_WIN_XP, BASE_DIFFICULTY_BONUS_XP
} from "./game-data.js";
import { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS } from "./status-config.js";
import { notify, item, itemName, countPlayerRelics } from "./game-helpers.js";
import { save, combat, setCombat, persist, runState, addItem } from "./state.js";
import { totals, inheritedBonuses, inheritedDomainBonuses } from "./formulas.js";
import { classLineage } from "./activities.js";
import { attackAvailability, classProgressionHistory, attackMasteryStats } from "./progression.js";
import { gainClassXp, gainMastery, advanceYear, die, log, refreshShop, completeAction, spendGold } from "./actions.js";
import {
  coopState, registerCoopHandlers, createPlayerSnapshot,
  sendCoopMessage, sendCoopState, sendCoopFinish, isCoopConnected
} from "./coop.js";
import { renderGame } from "./ui.js";

export { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS };

let stepTimer = null;

function clearStepTimer() {
  if (stepTimer) {
    clearTimeout(stepTimer);
    stepTimer = null;
  }
}

export function attachCombatGetters(c) {
  if (!c || typeof c !== "object") return c;
  if (!Object.getOwnPropertyDescriptor(c, "enemy")) {
    Object.defineProperty(c, "enemy", {
      get() {
        return this.enemies?.[0] || null;
      },
      enumerable: false,
      configurable: true
    });
  }
  return c;
}

function statusConfig(id) {
  return PLAYER_STATUS_EFFECTS[id] || ENEMY_STATUS_EFFECTS[id] || null;
}

/**
 * Calculates damage-over-time for a status using static damage if configured,
 * otherwise percentage of unit maxHp clamped to configured minimum damage.
 */
export function calculateStatusDotDamage(unit, config) {
  if (!unit || !config) return 0;
  if (Number.isFinite(config.damage)) {
    return Math.max(0, Math.round(config.damage));
  }
  if (Number.isFinite(config.damagePercent)) {
    const minDamage = Number.isFinite(config.minDamage) ? config.minDamage : 0;
    return Math.max(minDamage, Math.round(unit.maxHp * config.damagePercent));
  }
  return 0;
}

/**
 * Normalizes player/ally combat status entries into `{ id, duration, appliedThisTurn? }` objects.
 */
export function normalizePlayerStatuses(run) {
  if (!run) return [];
  if (!Array.isArray(run.statuses)) {
    run.statuses = [];
    return run.statuses;
  }
  const normalized = [];
  const seen = new Set();
  for (const entry of run.statuses) {
    const id = typeof entry === "string" ? entry : entry?.id;
    const config = statusConfig(id);
    if (!id || !config || seen.has(id)) continue;
    const duration = typeof entry === "object" && Number.isFinite(entry.duration)
      ? Math.max(0, Math.floor(entry.duration))
      : config.duration;
    if (duration <= 0) continue;
    seen.add(id);
    normalized.push({
      id,
      duration,
      ...(typeof entry === "object" && entry.appliedThisTurn ? { appliedThisTurn: true } : {})
    });
  }
  run.statuses = normalized;
  return normalized;
}

export function hasPlayerStatus(run, statusId) {
  return normalizePlayerStatuses(run).some(entry => entry.id === statusId && entry.duration > 0);
}

/**
 * Applies or refreshes status effects on the player/ally without stacking duplicates.
 */
export function applyPlayerStatuses(run, statusIds, defaultChance = 1) {
  if (!run || !statusIds?.length) return [];
  const statuses = normalizePlayerStatuses(run);
  const messages = [];

  for (const spec of statusIds) {
    const id = typeof spec === "string" ? spec : spec?.id;
    const config = statusConfig(id);
    if (!id || !config) continue;
    const chance = typeof spec === "object" && Number.isFinite(spec.chance) ? spec.chance : defaultChance;
    if (chance < 1 && Math.random() >= chance) continue;

    const duration = typeof spec === "object" && Number.isFinite(spec.duration)
      ? Math.max(1, Math.floor(spec.duration))
      : config.duration;
    const label = STATUS[id] || id;
    const existing = statuses.find(entry => entry.id === id);

    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      if (config.appliedOnPlayerPhase) existing.appliedThisTurn = true;
      messages.push(`${label} prolongée (${existing.duration} tours)`);
    } else {
      const next = { id, duration };
      if (config.appliedOnPlayerPhase) next.appliedThisTurn = true;
      statuses.push(next);
      messages.push(`${label} active (${duration} tours)`);
    }
  }
  return messages;
}

/**
 * Decrements player/ally combat status durations at the end of a round and removes expired effects.
 */
export function tickPlayerStatuses(run) {
  const statuses = normalizePlayerStatuses(run);
  const remaining = [];

  for (const entry of statuses) {
    if (entry.appliedThisTurn) {
      delete entry.appliedThisTurn;
      remaining.push(entry);
      continue;
    }
    entry.duration -= 1;
    if (entry.duration <= 0) {
      combat?.log.unshift(`Effet expiré sur ${run.name} : ${STATUS[entry.id] || entry.id}.`);
    } else {
      remaining.push(entry);
    }
  }

  run.statuses = remaining;
}

/**
 * Normalizes enemy status entries into `{ id, duration, appliedThisTurn? }` objects.
 */
export function normalizeEnemyStatuses(enemy) {
  if (!enemy) return [];
  if (!Array.isArray(enemy.statuses)) {
    enemy.statuses = [];
    return enemy.statuses;
  }
  const normalized = [];
  const seen = new Set();
  for (const entry of enemy.statuses) {
    const id = typeof entry === "string" ? entry : entry?.id;
    const config = statusConfig(id);
    if (!id || !config || seen.has(id)) continue;
    const duration = typeof entry === "object" && Number.isFinite(entry.duration)
      ? Math.max(0, Math.floor(entry.duration))
      : config.duration;
    if (duration <= 0) continue;
    seen.add(id);
    normalized.push({
      id,
      duration,
      ...(typeof entry === "object" && entry.appliedThisTurn ? { appliedThisTurn: true } : {})
    });
  }
  enemy.statuses = normalized;
  return normalized;
}

export function hasEnemyStatus(enemy, statusId) {
  return normalizeEnemyStatuses(enemy).some(entry => entry.id === statusId && entry.duration > 0);
}

/**
 * Applies or refreshes status effects on an enemy, avoiding duplicate entries.
 */
export function applyEnemyStatuses(enemy, statusSpecs, defaultChance = 1) {
  if (!enemy || !statusSpecs?.length) return [];
  const statuses = normalizeEnemyStatuses(enemy);
  const appliedIds = new Set();
  const messages = [];

  for (const spec of statusSpecs) {
    const id = typeof spec === "string" ? spec : spec?.id;
    const config = statusConfig(id);
    if (!id || !config || appliedIds.has(id)) continue;
    appliedIds.add(id);

    const chance = typeof spec === "object" && Number.isFinite(spec.chance) ? spec.chance : defaultChance;
    if (chance < 1 && Math.random() >= chance) continue;

    const duration = typeof spec === "object" && Number.isFinite(spec.duration)
      ? Math.max(1, Math.floor(spec.duration))
      : config.duration;
    const existing = statuses.find(entry => entry.id === id);
    const label = STATUS[id] || id;
    const turnUnit = duration > 1 ? "tours" : "tour";

    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      if (config.appliedOnPlayerPhase) existing.appliedThisTurn = true;
      messages.push(`Effet prolongé : ${label} (${existing.duration} ${existing.duration > 1 ? "tours" : "tour"})`);
    } else {
      const next = { id, duration };
      if (config.appliedOnPlayerPhase) next.appliedThisTurn = true;
      statuses.push(next);
      messages.push(`Effet appliqué : ${label} (${duration} ${turnUnit})`);
    }
  }
  return messages;
}

/**
 * Processes start-of-turn status effects (DoT damage and action prevention) for an enemy or ally.
 */
export function processEnemyTurnStatuses(unit) {
  const statuses = normalizeEnemyStatuses(unit);
  let stunned = false;

  for (const entry of statuses) {
    const config = statusConfig(entry.id);
    if (!config) continue;

    if (config.damage != null || config.damagePercent != null) {
      const dmg = calculateStatusDotDamage(unit, config);
      unit.hp = Math.max(0, unit.hp - dmg);
      combat?.log.unshift(`${unit.name} subit ${dmg} dégâts (${STATUS[entry.id] || entry.id}).`);
      if (unit.hp <= 0) {
        combat?.log.unshift(`${unit.name} succombe à ses effets de statut.`);
        return { diedFromStatus: true, stunned };
      }
    }

    if (config.preventsAction) {
      stunned = true;
    }
  }

  return { diedFromStatus: false, stunned };
}

/**
 * Decrements enemy status durations at the end of a round and removes expired effects.
 */
export function tickEnemyStatuses(enemy) {
  const statuses = normalizeEnemyStatuses(enemy);
  const remaining = [];

  for (const entry of statuses) {
    if (entry.appliedThisTurn) {
      delete entry.appliedThisTurn;
      remaining.push(entry);
      continue;
    }
    entry.duration -= 1;
    if (entry.duration <= 0) {
      combat?.log.unshift(`Effet expiré sur ${enemy.name} : ${STATUS[entry.id] || entry.id}.`);
    } else {
      remaining.push(entry);
    }
  }

  enemy.statuses = remaining;
}

export function instantiateCreature(creatureId, index = 0, hpScale = 1) {
  const tpl = CREATURES[creatureId];
  if (!tpl) {
    return {
      id: creatureId || "unknown",
      uid: `enemy-${index}`,
      name: creatureId || "Créature",
      hp: 55,
      maxHp: 55,
      defense: 4,
      speed: 8,
      power: 6,
      res: { slash: 0, pierce: 0, blunt: 0, fire: 0, ice: 0, wind: 0, earth: 0, magic: 0 },
      attacks: ["bite"],
      statuses: []
    };
  }
  const scaledHp = Math.round(tpl.hp * hpScale);
  return {
    id: tpl.id,
    uid: `enemy-${index}`,
    name: tpl.name,
    hp: scaledHp,
    maxHp: scaledHp,
    defense: tpl.defense,
    speed: tpl.speed,
    power: tpl.power,
    res: { ...tpl.res },
    attacks: [...tpl.attacks],
    statuses: []
  };
}

export function enemiesForZone(zone) {
  if (Array.isArray(zone.encounters) && zone.encounters.length) {
    const group = zone.encounters[Math.floor(Math.random() * zone.encounters.length)];
    return group.map((cid, idx) => instantiateCreature(cid, idx));
  }
  const fallbackName = zone.enemy[Math.floor(Math.random() * zone.enemy.length)];
  const hp = 42 + zone.difficulty * 18;
  return [{
    id: `zone-${zone.id}`,
    uid: "enemy-0",
    name: fallbackName,
    hp,
    maxHp: hp,
    defense: 4 + zone.difficulty * 2,
    speed: 8 + zone.difficulty,
    power: 5 + zone.difficulty * 2,
    res: {
      slash: zone.difficulty * 2,
      pierce: zone.difficulty,
      blunt: Math.max(0, zone.difficulty - 2),
      fire: zone.difficulty % 3 === 0 ? 28 : 5,
      ice: zone.difficulty % 4 === 0 ? 25 : 5,
      wind: 5,
      earth: zone.difficulty % 2 ? 18 : 4,
      magic: zone.difficulty * 2
    },
    attacks: ["bite"],
    statuses: []
  }];
}

export function enemyFor(zone) {
  return enemiesForZone(zone)[0];
}

function buildPlayerAlly(run) {
  const tot = totals();
  const auto = Boolean(run.allyAutoModes?.player);
  return {
    id: "player",
    uid: "ally-0",
    isPlayer: true,
    name: run.name || "Héros",
    hp: run.hp,
    maxHp: run.maxHp,
    mana: run.mana,
    maxMana: Math.ceil(tot.maxMana),
    speed: tot.attackSpeed,
    defense: tot.defense,
    power: tot.strength,
    magicPower: tot.magicPower,
    attacks: run.equippedAttacks,
    auto,
    statuses: normalizePlayerStatuses(run)
  };
}

function buildCompanionAlly(compId, index, run) {
  const c = COMPANIONS.find(x => x.id === compId);
  if (!c) return null;
  const savedAuto = run.allyAutoModes?.[c.id];
  return {
    id: c.id,
    uid: `ally-${index}`,
    isCompanion: true,
    name: c.name,
    role: c.role,
    hp: c.hp,
    maxHp: c.maxHp,
    mana: c.mana,
    maxMana: c.maxMana,
    speed: c.speed,
    defense: c.defense,
    power: c.power,
    magicPower: c.magicPower,
    attacks: [...c.attacks],
    auto: typeof savedAuto === "boolean" ? savedAuto : c.auto,
    statuses: []
  };
}

function buildGuestAlly(snapshot) {
  return {
    id: "player-2",
    uid: "ally-1",
    isGuest: true,
    name: snapshot.name || "Joueur 2",
    hp: snapshot.hp,
    maxHp: snapshot.maxHp,
    mana: snapshot.mana,
    maxMana: snapshot.maxMana,
    speed: snapshot.totals?.attackSpeed || 10,
    defense: snapshot.totals?.defense || 5,
    power: snapshot.totals?.strength || 8,
    magicPower: snapshot.totals?.magicPower || 5,
    attacks: snapshot.equippedAttacks?.length ? [...snapshot.equippedAttacks] : ["punch"],
    auto: Boolean(snapshot.auto),
    statuses: [],
    snapshot
  };
}

function syncPlayerAllyFromRun(c) {
  const r = save.run;
  const p = c?.allies?.[0];
  if (!r || !p || !p.isPlayer) return;
  const tot = totals();
  p.hp = r.hp;
  p.maxHp = r.maxHp;
  p.mana = r.mana;
  p.maxMana = Math.ceil(tot.maxMana);
  p.speed = tot.attackSpeed;
  p.defense = tot.defense;
  p.power = tot.strength;
  p.magicPower = tot.magicPower;
  p.statuses = normalizePlayerStatuses(r);
}

function syncRunFromPlayerAlly(c) {
  const r = save.run;
  const p = c?.allies?.[0];
  if (!r || !p || !p.isPlayer) return;
  r.hp = p.hp;
  r.mana = p.mana;
  r.statuses = p.statuses;
}

function syncGuestRunFromRemoteCombat(remoteCombat) {
  const r = save.run;
  const guestAlly = remoteCombat?.allies?.[1];
  if (!r || !guestAlly) return;
  r.hp = Math.max(0, Math.min(r.maxHp, guestAlly.hp));
  r.mana = Math.max(0, guestAlly.mana);
  r.statuses = Array.isArray(guestAlly.statuses)
    ? guestAlly.statuses.map(s => (typeof s === "object" ? { ...s } : s))
    : [];
  r.allyAutoModes ||= { player: false };
  r.allyAutoModes.guest = Boolean(guestAlly.auto);
}

function effectiveUnitSpeed(unit, side) {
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
  entries.sort((a, b) => {
    if (b.sortKey !== a.sortKey) return b.sortKey - a.sortKey;
    if (a.side !== b.side) return a.side === "ally" ? -1 : 1;
    return a.index - b.index;
  });
  c.turnQueue = entries;
  c.queueIndex = 0;
  return entries;
}

function firstLivingEnemyIndex(c) {
  const idx = (c?.enemies || []).findIndex(e => e.hp > 0);
  return idx >= 0 ? idx : 0;
}

function ensureValidSelectedTarget(c) {
  if (!c?.enemies?.length) return 0;
  if (!c.enemies[c.selectedTarget] || c.enemies[c.selectedTarget].hp <= 0) {
    c.selectedTarget = firstLivingEnemyIndex(c);
  }
  return c.selectedTarget;
}

function allEnemiesDead(c) {
  return (c?.enemies || []).every(e => e.hp <= 0);
}

function allAlliesDead(c) {
  return (c?.allies || []).every(a => a.hp <= 0);
}

function allyTotals(ally) {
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
    slashRes: 0, pierceRes: 0, bluntRes: 0,
    fireRes: 0, iceRes: 0, windRes: 0, earthRes: 0, magicResistance: 0
  };
}

function computeAttackStatsForAlly(ally, a) {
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
  // Companion
  const cost = a.mana || 0;
  const available = ally.mana >= cost;
  return {
    stats: { power: a.power || 0, accuracy: a.accuracy || 92, mana: cost, levelLabel: "" },
    cost,
    inherited: { damage: 0, manaEfficiency: 0 },
    weaponLegacy: {},
    elementLegacy: {},
    check: { available, reasons: available ? [] : [`Mana insuffisant (${cost} requis)`] }
  };
}

function executeAllyAttack(allyIndex, a, targetIndex) {
  const c = combat;
  if (!c || c.finished || !a) return false;
  const ally = c.allies[allyIndex];
  if (!ally || ally.hp <= 0) return false;
  syncPlayerAllyFromRun(c);

  const r = save.run;
  const tot = allyTotals(ally);
  const { stats, cost, inherited, weaponLegacy, elementLegacy, check } = computeAttackStatsForAlly(ally, a);
  if (!check.available) {
    if (ally.isPlayer) notify(check.reasons[0] || "Attaque indisponible.");
    return false;
  }

  ally.mana = Math.max(0, ally.mana - cost);
  if (ally.isPlayer) {
    r.mana = ally.mana;
  }

  const levelTag = (ally.isPlayer && !a.classId && (a.weapon || a.element)) ? ` (${stats.levelLabel})` : "";
  const actorPrefix = c.allies.length > 1 ? `${ally.name} · ` : "";
  let line = `Tour ${c.turn} : ${actorPrefix}${a.name}${levelTag}.`;

  if (a.goldCost && ally.isPlayer) {
    spendGold(a.goldCost);
    line += ` (-${a.goldCost} or)`;
  }
  if (ally.isPlayer && a.classId && (classLineage(r.classId).includes(a.classId) || classProgressionHistory(r).includes(a.classId))) {
    const classXp = gainClassXp(0.25, classLineage(r.classId).includes(a.classId) ? null : a.classId);
    line += ` +${classXp} XP de classe.`;
    log(`Attaque de ${CLASSES[a.classId].name} : +${classXp} XP de classe.`);
  }

  c.actingId = ally.uid;

  if (a.type === "heal") {
    const livingAllies = c.allies.filter(u => u.hp > 0);
    const targetAlly = livingAllies.slice().sort((x, y) => (x.hp / x.maxHp) - (y.hp / y.maxHp))[0] || ally;
    const heal = 16 + (tot.magicPower || 0) * 0.4;
    targetAlly.hp = Math.min(targetAlly.maxHp, targetAlly.hp + heal);
    if (targetAlly.isPlayer) r.hp = targetAlly.hp;
    c.lastTargetId = targetAlly.uid;
    line += targetAlly.uid === ally.uid
      ? ` Soin de ${Math.round(heal)} PV.`
      : ` Soigne ${targetAlly.name} de ${Math.round(heal)} PV.`;
  } else if (a.type === "buff") {
    const msgs = applyPlayerStatuses(ally, ["guard"]);
    if (ally.isPlayer) syncRunFromPlayerAlly(c);
    c.lastTargetId = ally.uid;
    line += ` ${msgs.length ? msgs.join(", ") : "Protection active"}.`;
  } else {
    const idx = Number.isInteger(targetIndex) && c.enemies[targetIndex]?.hp > 0
      ? targetIndex
      : ensureValidSelectedTarget(c);
    const e = c.enemies[idx];
    if (!e || e.hp <= 0) return false;
    c.lastTargetId = e.uid;
    normalizeEnemyStatuses(e);

    if (Math.random() * 100 > stats.accuracy + ((tot.accuracy || 80) - 80) + (weaponLegacy.accuracy || 0)) {
      line += ` ${e.name} esquive l'attaque.`;
    } else {
      const relicBonus = a.relicScaling
        ? (ally.isPlayer ? countPlayerRelics(r) : (ally.snapshot?.relicsCount || 0)) * a.relicScaling
        : 0;
      const goldSource = ally.isPlayer ? (r.gold || 0) : (ally.snapshot?.gold || 0);
      const goldBonus = a.goldScaling ? Math.min(40, goldSource * a.goldScaling) : 0;
      let damage = stats.power +
        (a.type === "magic" ? (tot.magicPower || 0) + (elementLegacy.magicPower || 0) : (tot.strength || 0) * 0.7) +
        (a.luckScaling ? (tot.luck || 0) * a.luckScaling : 0) +
        relicBonus +
        goldBonus +
        (weaponLegacy.damage || 0) +
        (inherited.damage || 0);

      if (ally.hp < ally.maxHp * 0.3) {
        damage *= 1.15;
        line += " Berserker augmente les dégâts.";
      }
      if (hasEnemyStatus(ally, "slow")) {
        damage *= ENEMY_STATUS_EFFECTS.slow.damageMultiplier;
      }
      if (e.hp < e.maxHp * 0.25) {
        damage *= 1.12;
        line += " Prédateur profite de la faiblesse.";
      }
      if (hasEnemyStatus(e, "defenseDown")) {
        damage *= ENEMY_STATUS_EFFECTS.defenseDown.damageMultiplier;
        line += " Défense réduite augmente les dégâts.";
      }
      const resist = e.res?.[a.damage] || 0;
      damage *= Math.max(0.1, 1 - resist / 100);
      const critChance = (tot.crit || 0) + (a.luckCritBonus ? (tot.luck || 0) * 0.5 + a.luckCritBonus : 0);
      const critical = Math.random() * 100 < critChance;
      if (critical) damage *= (tot.critDamage || 150) / 100;
      damage = Math.max(1, Math.round(damage));

      const effectiveEnemySpeed = hasEnemyStatus(e, "slow")
        ? e.speed * ENEMY_STATUS_EFFECTS.slow.speedMultiplier
        : e.speed;
      const doubleHitChance = Math.max(0, Math.min(0.45, ((tot.attackSpeed || 8) - effectiveEnemySpeed) * 0.025));
      const doubleHit = Math.random() < doubleHitChance;
      const bonusHitDamage = doubleHit ? Math.max(1, Math.round(damage * 0.5)) : 0;
      const totalDamage = damage + bonusHitDamage;

      e.hp = Math.max(0, e.hp - totalDamage);
      const resLabel = resist < 0 ? `${resist}% vulnérabilité` : `${resist}% résistance appliquée`;
      line += ` ${e.name} subit ${damage} dégâts${critical ? " critiques" : ""}${doubleHit ? ` + ${bonusHitDamage} (double frappe)` : ""} (${resLabel}).`;

      if (ally.isPlayer && a.weapon) {
        const masteryGain = gainMastery("weaponMastery", a.weapon, BASE_WEAPON_XP);
        log(`Attaque avec ${WEAPONS[a.weapon]} : +${masteryGain} XP de compétence.`);
      }
      if (e.hp > 0 && a.status?.length) {
        const statusMessages = applyEnemyStatuses(e, a.status, a.statusChance ?? 1);
        if (statusMessages.length) line += ` ${statusMessages.join(", ")}.`;
      }
      if (e.hp > 0 && a.randomStatus?.length) {
        const picked = a.randomStatus[Math.floor(Math.random() * a.randomStatus.length)];
        const statusMessages = applyEnemyStatuses(e, [picked], a.statusChance ?? 1);
        if (statusMessages.length) line += ` ${statusMessages.join(", ")}.`;
      }
      if (e.hp <= 0) {
        line += ` ${e.name} est vaincu !`;
        ensureValidSelectedTarget(c);
      }
    }
  }

  c.log.unshift(line);
  if (ally.isPlayer) syncRunFromPlayerAlly(c);
  if (allEnemiesDead(c)) {
    finishCombat(true);
    return true;
  }
  return true;
}

function chooseAutoAttackForAlly(allyIndex) {
  const c = combat;
  const ally = c.allies[allyIndex];
  const livingEnemies = c.enemies.filter(e => e.hp > 0);
  const target = c.enemies[c.selectedTarget]?.hp > 0
    ? c.enemies[c.selectedTarget]
    : (livingEnemies[0] || c.enemies[0]);

  const rawIds = (ally.attacks || []).filter(Boolean);
  const pool = rawIds.length ? rawIds : ["punch"];
  const usable = pool
    .map(id => ATTACKS.find(a => a.id === id))
    .filter(a => a && computeAttackStatsForAlly(ally, a).check.available);

  const someoneHurt = c.allies.some(u => u.hp > 0 && u.hp < u.maxHp * 0.45);
  const healAtk = someoneHurt ? usable.find(x => x.type === "heal") : null;
  if (healAtk) return { attack: healAtk, targetIndex: c.enemies.indexOf(target) };

  const offensive = usable.filter(x => x.type !== "heal" && x.type !== "buff");
  if (offensive.length && target) {
    let best = { attack: offensive[0], targetIndex: c.enemies.indexOf(target), score: -Infinity };
    for (const atk of offensive) {
      const { stats } = computeAttackStatsForAlly(ally, atk);
      for (const e of livingEnemies) {
        const eIdx = c.enemies.indexOf(e);
        const mult = Math.max(0.1, 1 - (e.res?.[atk.damage] || 0) / 100);
        const score = stats.power * mult;
        if (score > best.score) {
          best = { attack: atk, targetIndex: eIdx, score };
        }
      }
    }
    return best;
  }

  return { attack: usable[0] || ATTACKS[0], targetIndex: c.enemies.indexOf(target) };
}

function executeEnemyTurn(enemyIndex) {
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
      finishCombat(true);
    }
    return;
  }
  if (statusTurn.stunned) {
    c.lastTargetId = e.uid;
    c.log.unshift(`${e.name} est étourdi et ne peut pas agir ce tour.`);
    return;
  }

  const attackPool = (e.attacks || [])
    .map(id => ENEMY_ATTACKS[id])
    .filter(Boolean);
  const livingEnemies = c.enemies.filter(u => u.hp > 0);
  const injuredEnemy = livingEnemies.find(u => u.hp < u.maxHp * 0.55);
  const healCandidates = attackPool.filter(a => a.type === "heal");
  let chosen = null;
  if (injuredEnemy && healCandidates.length && Math.random() < 0.45) {
    chosen = healCandidates[Math.floor(Math.random() * healCandidates.length)];
  } else {
    const nonHeal = attackPool.filter(a => a.type !== "heal");
    const candidates = nonHeal.length ? nonHeal : attackPool;
    chosen = candidates[Math.floor(Math.random() * candidates.length)] || ENEMY_ATTACKS.bite;
  }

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

    if (Math.random() * 100 > (chosen.accuracy ?? 92)) {
      c.log.unshift(`${e.name} utilise ${chosen.name} sur ${ally.name}, mais échoue !`);
      continue;
    }

    const dodgeChance = Math.max(0.02, Math.min(0.65, ((tot.evasion || 6) - effectiveEnemySpeed * 0.5) / 100));
    if (Math.random() < dodgeChance) {
      c.log.unshift(`${ally.name} esquive ${chosen.name} de ${e.name} !`);
      continue;
    }

    const rawBase = (e.power || (5 + (c.zone?.difficulty || 1) * 2)) + (chosen.power || 0);
    let enemyDamage = Math.max(1, Math.round(rawBase - (tot.defense || 0) * 0.18));

    const resKey = RES_KEYS[chosen.damage];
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

    ally.hp -= damageTaken;
    let statusMsg = "";
    if (ally.hp > 0 && chosen.status?.length) {
      const applied = applyPlayerStatuses(ally, chosen.status.map(id => ({ id, chance: chosen.statusChance ?? 1 })));
      if (applied.length) statusMsg = ` (${applied.join(", ")})`;
    }
    const targetPrefix = c.allies.length > 1 ? ` à ${ally.name}` : "";
    c.log.unshift(`${e.name} (${chosen.name}) inflige ${damageTaken} dégâts${targetPrefix}${isSlowed ? " (ralenti)" : ""}${isGuarded ? " (Garde)" : ""}${statusMsg}.`);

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
      finishCombat(false);
      return;
    }
  }
}

function tickAllRoundStatuses(c) {
  (c.enemies || []).forEach(e => {
    if (e.hp > 0) tickEnemyStatuses(e);
  });
  (c.allies || []).forEach(a => {
    if (a.hp > 0) {
      tickPlayerStatuses(a);
      if (a.isPlayer) syncRunFromPlayerAlly(c);
    }
  });
}

function advanceRoundEnd(c) {
  tickAllRoundStatuses(c);
  c.turn += 1;
  buildTurnQueue(c);
}

function isSimpleTrailingEnemy(c, fromManualAction) {
  return Boolean(
    fromManualAction &&
    c.allies.length === 1 &&
    c.enemies.length === 1 &&
    c.queueIndex === 1 &&
    c.turnQueue[0]?.side === "ally" &&
    c.turnQueue[1]?.side === "enemy" &&
    effectiveUnitSpeed(c.allies[0], "ally") >= effectiveUnitSpeed(c.enemies[0], "enemy")
  );
}

function processSingleTurnEntry(entry) {
  const c = combat;
  if (!c || c.finished) return "finished";

  if (entry.side === "enemy") {
    const e = c.enemies[entry.index];
    if (!e || e.hp <= 0) return "skip";
    executeEnemyTurn(entry.index);
    return c.finished ? "finished" : "acted";
  }

  const ally = c.allies[entry.index];
  if (!ally || ally.hp <= 0) return "skip";
  syncPlayerAllyFromRun(c);

  const statusTurn = processEnemyTurnStatuses(ally);
  if (ally.isPlayer) syncRunFromPlayerAlly(c);
  if (statusTurn.diedFromStatus) {
    if (allAlliesDead(c)) {
      finishCombat(false);
      return "finished";
    }
    return "acted";
  }
  if (statusTurn.stunned) {
    c.actingId = ally.uid;
    c.lastTargetId = ally.uid;
    c.log.unshift(`${ally.name} est étourdi et ne peut pas agir ce tour.`);
    return "acted";
  }

  if (ally.auto) {
    const { attack, targetIndex } = chooseAutoAttackForAlly(entry.index);
    executeAllyAttack(entry.index, attack, targetIndex);
    return c.finished ? "finished" : "acted";
  }

  return "manual";
}

function advanceTurnQueue(fromManualAction = false) {
  const c = combat;
  if (!c || c.finished) return;
  clearStepTimer();

  const delay = Number.isFinite(c.stepDelayMs) ? c.stepDelayMs : 500;
  const runSync = delay <= 0 || isSimpleTrailingEnemy(c, fromManualAction);

  while (c && !c.finished) {
    if (!c.turnQueue || c.queueIndex >= c.turnQueue.length) {
      advanceRoundEnd(c);
    }

    const entry = c.turnQueue[c.queueIndex];
    if (!entry) break;
    const unit = entry.side === "ally" ? c.allies[entry.index] : c.enemies[entry.index];
    if (!unit || unit.hp <= 0) {
      c.queueIndex += 1;
      continue;
    }

    if (entry.side === "ally" && !unit.auto) {
      syncPlayerAllyFromRun(c);
      const statusTurn = processEnemyTurnStatuses(unit);
      if (unit.isPlayer) syncRunFromPlayerAlly(c);
      if (statusTurn.diedFromStatus) {
        if (allAlliesDead(c)) {
          finishCombat(false);
          return;
        }
        c.queueIndex += 1;
        continue;
      }
      if (statusTurn.stunned) {
        c.actingId = unit.uid;
        c.lastTargetId = unit.uid;
        c.log.unshift(`${unit.name} est étourdi et ne peut pas agir ce tour.`);
        c.queueIndex += 1;
        if (delay > 0 && !runSync) {
          c.isStepping = true;
          sendCoopState(c);
          renderGame();
          stepTimer = setTimeout(() => advanceTurnQueue(false), delay);
          return;
        }
        continue;
      }

      c.waitingForAllyIndex = entry.index;
      c.isStepping = false;
      c.actingId = unit.uid;
      persist();
      sendCoopState(c);
      renderGame();
      return;
    }

    if (!runSync) {
      c.isStepping = true;
      c.waitingForAllyIndex = null;
      sendCoopState(c);
      renderGame();
      stepTimer = setTimeout(() => {
        if (!combat || combat.finished) return;
        processSingleTurnEntry(entry);
        if (!combat || combat.finished) return;
        combat.queueIndex += 1;
        if (combat.queueIndex >= combat.turnQueue.length) {
          advanceRoundEnd(combat);
        }
        persist();
        sendCoopState(combat);
        renderGame();
        advanceTurnQueue(false);
      }, delay);
      return;
    }

    const res = processSingleTurnEntry(entry);
    if (res === "finished" || !combat || combat.finished) return;
    c.queueIndex += 1;
  }
}

export function startCombat(zoneId, force = false) {
  if (combat) return;
  const z = ZONES.find(x => x.id === zoneId);
  if (!z) return;
  const r = runState();
  const s = totals();

  const unlocked = r.unlockedCompanions || [];
  const validSelectedIds = (r.selectedCompanions || [])
    .filter(cid => unlocked.includes(cid))
    .slice(0, 2);
  r.selectedCompanions = validSelectedIds;
  const selectedConfigs = validSelectedIds
    .map(cid => COMPANIONS.find(c => c.id === cid))
    .filter(Boolean);
  const totalMercenaryCost = selectedConfigs.reduce((sum, c) => sum + (c.combatCost || 0), 0);

  if (force && (r.gold || 0) < totalMercenaryCost) {
    return notify(`Or insuffisant pour payer la solde de vos mercenaires (${totalMercenaryCost} po requis, ${r.gold || 0} po disponibles).`);
  }

  if (!r.discoveredZones.includes(z.id)) {
    r.discoveredZones.push(z.id);
    save.legacy.discoveries = [...new Set([...(save.legacy.discoveries || []), z.id])];
    refreshShop(false);
  }
  const chance = Math.max(0.05, Math.min(0.65, 0.18 + z.difficulty * 0.045 - s.agility * 0.012));
  if (!force && Math.random() >= chance) {
    r.explorations++;
    const reward = Math.random() < 0.5 ? z.reward[0] : null;
    if (reward) {
      addItem(reward);
      r.itemsFound++;
      if (item(reward).kind === "material") r.materials++;
      if (item(reward).kind === "ingredient") r.ingredients = (r.ingredients || 0) + 1;
    }
    const result = reward
      ? `Exploration de ${z.name} sans combat : ${itemName(reward)} x1 trouvé.`
      : `Exploration de ${z.name} sans combat : aucune ressource trouvée.`;
    return completeAction(result, { agility: 0.2, luck: 0.15 });
  }

  const paidCompanions = [];
  const unpaidNames = [];
  let paidTotal = 0;
  for (const comp of selectedConfigs) {
    const cost = comp.combatCost || 0;
    if ((r.gold || 0) >= cost) {
      spendGold(cost);
      paidTotal += cost;
      paidCompanions.push(comp);
    } else {
      unpaidNames.push(`${comp.name} (${cost} po)`);
    }
  }

  const enemies = enemiesForZone(z);
  const companions = paidCompanions
    .map((comp, idx) => buildCompanionAlly(comp.id, idx + 1, r))
    .filter(Boolean);
  const allies = [buildPlayerAlly(r), ...companions];

  const initialLogs = [
    `Entrée dans ${z.name}. Rencontre contre ${enemies.map(e => e.name).join(", ")} (${Math.round(chance * 100)}%).`
  ];
  if (paidTotal > 0) {
    initialLogs.unshift(`Solde des mercenaires versée : -${paidTotal} po.`);
    log(`Solde des mercenaires versée pour ${z.name} : -${paidTotal} po.`);
  }
  if (unpaidNames.length) {
    initialLogs.unshift(`Solde impayée : ${unpaidNames.join(", ")} refuse(nt) de combattre.`);
  }

  const combatObj = attachCombatGetters({
    zone: z,
    isCoop: false,
    coopEncounterId: null,
    allies,
    enemies,
    selectedTarget: 0,
    turn: 1,
    turnQueue: [],
    queueIndex: 0,
    waitingForAllyIndex: null,
    isStepping: false,
    stepDelayMs: 500,
    actingId: null,
    lastTargetId: null,
    log: initialLogs,
    finished: false
  });
  buildTurnQueue(combatObj);
  setCombat(combatObj);
  advanceTurnQueue(false);
}

export function startCoopCombat(encounterId) {
  if (combat) return;
  if (coopState.role !== "host" || !isCoopConnected()) {
    return notify("Connexion Coop 2v2 requise pour lancer le combat.");
  }
  const enc = COOP_ENCOUNTERS.find(e => e.id === encounterId) || COOP_ENCOUNTERS[0];
  if (!enc) return;
  const r = runState();
  const allies = [buildPlayerAlly(r), buildGuestAlly(coopState.remoteSnapshot)];
  const enemies = enc.enemies.map((cid, idx) => instantiateCreature(cid, idx, enc.hpScale || 1));

  const combatObj = attachCombatGetters({
    zone: { id: enc.id, name: enc.name, difficulty: enc.difficulty, reward: enc.reward },
    isCoop: true,
    coopEncounterId: enc.id,
    allies,
    enemies,
    selectedTarget: 0,
    turn: 1,
    turnQueue: [],
    queueIndex: 0,
    waitingForAllyIndex: null,
    isStepping: false,
    stepDelayMs: 400,
    actingId: null,
    lastTargetId: null,
    log: [`Combat Coop 2v2 : ${enc.name} ! ${allies[0].name} et ${allies[1].name} affrontent ${enemies.map(e => e.name).join(" & ")}.`],
    finished: false
  });
  buildTurnQueue(combatObj);
  setCombat(combatObj);
  sendCoopState(combatObj);
  advanceTurnQueue(false);
}

export function selectTarget(index) {
  if (!combat || combat.finished) return;
  const idx = Number(index);
  if (!Number.isInteger(idx) || !combat.enemies[idx] || combat.enemies[idx].hp <= 0) return;
  combat.selectedTarget = idx;
  renderGame();
}

export function toggleCompanion(companionId) {
  if (combat) return;
  const r = runState();
  const comp = COMPANIONS.find(c => c.id === companionId);
  if (!r || !comp) return;
  if (!(r.unlockedCompanions || []).includes(companionId)) {
    return notify("Vous devez d'abord engager ce mercenaire dans le Commerce.");
  }
  r.selectedCompanions ||= [];
  if (r.selectedCompanions.includes(companionId)) {
    r.selectedCompanions = r.selectedCompanions.filter(id => id !== companionId);
  } else {
    if (r.selectedCompanions.length >= 2) {
      return notify("Vous pouvez emmener au maximum 2 alliés.");
    }
    r.selectedCompanions.push(companionId);
  }
  persist();
  renderGame();
}

export function toggleAllyAuto(allyId) {
  const r = runState();
  if (coopState.role === "guest" && combat?.isCoop) {
    if (allyId !== "player-2") return;
    const current = Boolean(combat.allies?.[1]?.auto);
    sendCoopMessage({ type: "TOGGLE_AUTO", auto: !current });
    return;
  }
  if (!combat) {
    if (!r) return;
    r.allyAutoModes ||= { player: false };
    const comp = COMPANIONS.find(c => c.id === allyId);
    const prev = typeof r.allyAutoModes[allyId] === "boolean"
      ? r.allyAutoModes[allyId]
      : (comp ? comp.auto : false);
    r.allyAutoModes[allyId] = !prev;
    persist();
    renderGame();
    return;
  }

  const allyIndex = combat.allies.findIndex(a => a.id === allyId);
  if (allyIndex < 0) return;
  const ally = combat.allies[allyIndex];
  ally.auto = !ally.auto;
  if (r && !ally.isGuest) {
    r.allyAutoModes ||= { player: false };
    r.allyAutoModes[ally.id] = ally.auto;
  }
  persist();
  sendCoopState(combat);
  renderGame();

  if (ally.auto && !combat.isStepping && combat.waitingForAllyIndex === allyIndex) {
    combat.waitingForAllyIndex = null;
    const { attack, targetIndex } = chooseAutoAttackForAlly(allyIndex);
    executeAllyAttack(allyIndex, attack, targetIndex);
    if (combat && !combat.finished) {
      combat.queueIndex += 1;
      advanceTurnQueue(false);
    }
  }
}

export function chooseAttack(id, targetIndex = null) {
  if (!combat || combat.finished || combat.isStepping) return;
  if (coopState.role === "guest" && combat.isCoop) {
    if (combat.waitingForAllyIndex !== 1) return;
    const tIdx = targetIndex ?? combat.selectedTarget ?? firstLivingEnemyIndex(combat);
    sendCoopMessage({ type: "ACTION", attackId: id, targetIndex: tIdx });
    return;
  }
  const activeIdx = Number.isInteger(combat.waitingForAllyIndex) ? combat.waitingForAllyIndex : 0;
  if (combat.isCoop && activeIdx !== 0) return;
  const a = ATTACKS.find(x => x.id === id);
  if (!a) return;
  if (Number.isInteger(targetIndex) && combat.enemies[targetIndex]?.hp > 0) {
    combat.selectedTarget = targetIndex;
  }
  resolveRound(a, activeIdx);
}

export function autoTurn() {
  if (!combat || combat.finished || combat.isStepping) return;
  if (coopState.role === "guest" && combat.isCoop) {
    if (combat.waitingForAllyIndex !== 1) return;
    const { attack, targetIndex } = chooseAutoAttackForAlly(1);
    const atk = attack || ATTACKS[0];
    const tIdx = Number.isInteger(targetIndex) ? targetIndex : (combat.selectedTarget ?? firstLivingEnemyIndex(combat));
    sendCoopMessage({ type: "ACTION", attackId: atk.id, targetIndex: tIdx });
    return;
  }
  const activeIdx = Number.isInteger(combat.waitingForAllyIndex) ? combat.waitingForAllyIndex : 0;
  if (combat.isCoop && activeIdx !== 0) return;
  const { attack, targetIndex } = chooseAutoAttackForAlly(activeIdx);
  if (Number.isInteger(targetIndex)) combat.selectedTarget = targetIndex;
  resolveRound(attack || ATTACKS[0], activeIdx);
}

export function resolveRound(a, allyIndex = null) {
  if (!a || !combat || combat.finished) return;
  const c = combat;
  const idx = Number.isInteger(allyIndex)
    ? allyIndex
    : (Number.isInteger(c.waitingForAllyIndex) ? c.waitingForAllyIndex : 0);

  if (!c.turnQueue?.length) {
    buildTurnQueue(c);
  }
  const ok = executeAllyAttack(idx, a, c.selectedTarget);
  if (!ok || !combat || combat.finished) return;

  c.waitingForAllyIndex = null;
  const currentEntry = c.turnQueue[c.queueIndex];
  if (currentEntry && currentEntry.side === "ally" && currentEntry.index === idx) {
    c.queueIndex += 1;
  } else {
    const matchIdx = c.turnQueue.findIndex((e, i) => i >= c.queueIndex && e.side === "ally" && e.index === idx);
    c.queueIndex = matchIdx >= 0 ? matchIdx + 1 : c.queueIndex + 1;
  }

  advanceTurnQueue(true);
}

export function finishCombat(win) {
  if (!combat || combat.finished) return;
  clearStepTimer();
  const c = combat;
  const r = save.run;
  const z = c.zone;
  const enemyNames = (c.enemies || []).map(e => e.name).join(", ");
  c.finished = true;
  c.waitingForAllyIndex = null;
  c.isStepping = false;
  (c.enemies || []).forEach(e => { e.statuses = []; });
  if (r) r.statuses = [];

  if (!win) {
    c.log.unshift(`Défaite dans ${z.name} contre ${enemyNames}.`);
    log(`Défaite dans ${z.name} contre ${enemyNames}.`);
    if (c.isCoop) {
      sendCoopState(c);
      sendCoopFinish({ win: false, encounterName: z.name, items: [], classXp: 0 });
    }
    return die("Vos blessures de combat sont mortelles.");
  }

  r.clearedZones ||= [];
  if (!c.isCoop && !r.clearedZones.includes(z.id)) {
    r.clearedZones.push(z.id);
  }
  const rewardPool = z.reward || ["old-gem"];
  const reward = rewardPool[Math.floor(Math.random() * rewardPool.length)];
  const gained = [];
  if (reward) {
    addItem(reward);
    r.itemsFound++;
    if (item(reward)?.kind === "material") r.materials++;
    if (item(reward)?.kind === "ingredient") r.ingredients = (r.ingredients || 0) + 1;
    gained.push(`${itemName(reward)} x1`);
  }
  const baseClassXp = +(BASE_WIN_XP + z.difficulty * BASE_DIFFICULTY_BONUS_XP).toFixed(2);
  const classXp = gainClassXp(baseClassXp);
  c.log.unshift(`Victoire dans ${z.name} contre ${enemyNames}.`);
  c.log.unshift(`Récompenses réellement obtenues : ${gained.join(", ")}${classXp ? ` · +${classXp} XP de classe` : ""}.`);
  log(`Combat remporté dans ${z.name} contre ${enemyNames} : ${gained.join(", ")}${classXp ? ` ; +${classXp} XP de classe` : ""}.`);
  if (c.isCoop) {
    sendCoopState(c);
    sendCoopFinish({ win: true, encounterName: z.name, items: reward ? [reward] : [], classXp: baseClassXp });
  }
  advanceYear();
  if (!save.run) return;
  setCombat(null);
  persist();
  renderGame();
}

registerCoopHandlers({
  onState(remoteCombat) {
    if (coopState.role !== "guest" || !remoteCombat) return;
    syncGuestRunFromRemoteCombat(remoteCombat);
    if (combat?.isCoop && Number.isInteger(combat.selectedTarget) && remoteCombat.enemies?.[combat.selectedTarget]?.hp > 0) {
      remoteCombat.selectedTarget = combat.selectedTarget;
    }
    attachCombatGetters(remoteCombat);
    setCombat(remoteCombat);
    persist();
    renderGame();
  },
  onGuestAction(msg) {
    if (coopState.role !== "host" || !combat || combat.finished || !combat.isCoop) return;
    if (combat.waitingForAllyIndex !== 1) return;
    const a = ATTACKS.find(x => x.id === msg.attackId);
    if (!a) return;
    if (Number.isInteger(msg.targetIndex) && combat.enemies[msg.targetIndex]?.hp > 0) {
      combat.selectedTarget = msg.targetIndex;
    }
    resolveRound(a, 1);
  },
  onGuestToggleAuto(msg) {
    if (coopState.role !== "host" || !combat || combat.finished || !combat.isCoop) return;
    const ally = combat.allies?.[1];
    if (!ally) return;
    ally.auto = Boolean(msg.auto);
    sendCoopState(combat);
    renderGame();
    if (ally.auto && !combat.isStepping && combat.waitingForAllyIndex === 1) {
      combat.waitingForAllyIndex = null;
      const { attack, targetIndex } = chooseAutoAttackForAlly(1);
      executeAllyAttack(1, attack, targetIndex);
      if (combat && !combat.finished) {
        combat.queueIndex += 1;
        advanceTurnQueue(false);
      }
    }
  },
  onFinish(info) {
    if (coopState.role !== "guest") return;
    const r = save.run;
    if (!r) return;
    if (info.win) {
      r.statuses = [];
      (info.items || []).forEach(id => {
        addItem(id);
        r.itemsFound++;
        if (item(id)?.kind === "material") r.materials++;
        if (item(id)?.kind === "ingredient") r.ingredients = (r.ingredients || 0) + 1;
      });
      const gainedNames = (info.items || []).map(id => `${itemName(id)} x1`).join(", ");
      const xp = info.classXp ? gainClassXp(info.classXp) : 0;
      log(`Coop 2v2 remportée (${info.encounterName}) : ${gainedNames}${xp ? ` ; +${xp} XP de classe` : ""}.`);
      notify(`Victoire Coop ! ${gainedNames}`);
      const updatedSnap = createPlayerSnapshot();
      if (updatedSnap) sendCoopMessage({ type: "HELLO", snapshot: updatedSnap });
      setCombat(null);
      persist();
      renderGame();
    } else {
      setCombat(null);
      return die(`Défaite mortelle en Coop 2v2 (${info.encounterName}).`);
    }
  },
  onStatusChange() {
    if (!combat) renderGame();
  }
});