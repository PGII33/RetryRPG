import { STATUS } from "./game-data.js";
import { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS } from "./status-config.js";
import { save, combat } from "./state.js";
import { level } from "./progression.js";
import { totals } from "./formulas.js";
import { gainMastery } from "./actions.js";

export { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS };

function statusConfig(id) {
  return PLAYER_STATUS_EFFECTS[id] || ENEMY_STATUS_EFFECTS[id] || null;
}

function normalizeEntityStatuses(entity) {
  if (!entity) return [];
  if (!Array.isArray(entity.statuses)) {
    entity.statuses = [];
    return entity.statuses;
  }
  const normalized = [];
  const seen = new Set();
  for (const entry of entity.statuses) {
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
      ...(typeof entry === "object" && Number.isFinite(entry.level)
        ? { level: Math.max(1, Math.min(7, Math.floor(entry.level))) }
        : {}),
      ...(typeof entry === "object" && entry.appliedThisTurn ? { appliedThisTurn: true } : {})
    });
  }
  entity.statuses = normalized;
  return normalized;
}

function tickEntityStatuses(entity) {
  const statuses = normalizeEntityStatuses(entity);
  const remaining = [];

  for (const entry of statuses) {
    if (entry.appliedThisTurn) {
      delete entry.appliedThisTurn;
      remaining.push(entry);
      continue;
    }
    entry.duration -= 1;
    if (entry.duration <= 0) {
      combat?.log.unshift(`Effet expiré sur ${entity.name} : ${STATUS[entry.id] || entry.id}.`);
    } else {
      remaining.push(entry);
    }
  }

  entity.statuses = remaining;
}

/**
 * Calculates damage-over-time for a status using static damage if configured,
 * otherwise percentage of unit maxHp clamped to configured minimum damage.
 */
export function calculateStatusDotDamage(unit, config, entry = null) {
  if (!unit || !config) return 0;
  if (Number.isFinite(config.damage)) {
    return Math.max(0, Math.round(config.damage));
  }
  if (Number.isFinite(config.damagePercent)) {
    const minDamage = Number.isFinite(config.minDamage) ? config.minDamage : 0;
    const poisonLevel = entry?.id === "poison"
      ? Math.max(1, Math.min(7, Math.floor(entry.level || 1)))
      : 1;
    const pct = entry?.id === "poison"
      ? config.damagePercent + (poisonLevel - 1) * 0.02
      : config.damagePercent;
    let dmg = Math.max(minDamage, Math.round(unit.maxHp * pct));
    if (entry?.id === "poison" && unit.isPlayer && save.run) {
      const rank = level(save.run.techniqueMastery?.poisonResistance?.xp || 0);
      const totPoisonRes = totals().poisonRes || 0;
      const inheritedOrEquip = Math.max(0, totPoisonRes - rank);
      const reduction = Math.min(0.75, rank * 0.1 + inheritedOrEquip * 0.02);
      if (reduction > 0) {
        dmg = Math.max(1, Math.round(dmg * (1 - reduction)));
      }
    }
    return dmg;
  }
  return 0;
}

/**
 * Normalizes player/ally combat status entries into { id, duration, appliedThisTurn? } objects.
 */
export function normalizePlayerStatuses(run) {
  return normalizeEntityStatuses(run);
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
    const incomingLevel = typeof spec === "object" && Number.isFinite(spec.level)
      ? Math.max(1, Math.min(7, Math.floor(spec.level)))
      : null;
    const levelTag = id === "poison" && incomingLevel ? ` niv. ${incomingLevel}` : "";
    const label = `${STATUS[id] || id}${levelTag}`;
    const existing = statuses.find(entry => entry.id === id);

    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      if (incomingLevel !== null) existing.level = Math.max(existing.level || 1, incomingLevel);
      if (config.appliedOnPlayerPhase) existing.appliedThisTurn = true;
      messages.push(`${label} prolongée (${existing.duration} tours)`);
    } else {
      const next = { id, duration };
      if (incomingLevel !== null) next.level = incomingLevel;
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
  tickEntityStatuses(run);
}

/**
 * Normalizes enemy status entries into { id, duration, appliedThisTurn? } objects.
 */
export function normalizeEnemyStatuses(enemy) {
  return normalizeEntityStatuses(enemy);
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
    const incomingLevel = typeof spec === "object" && Number.isFinite(spec.level)
      ? Math.max(1, Math.min(7, Math.floor(spec.level)))
      : null;
    const existing = statuses.find(entry => entry.id === id);
    const levelTag = id === "poison" && incomingLevel ? ` niv. ${incomingLevel}` : "";
    const label = `${STATUS[id] || id}${levelTag}`;
    const turnUnit = duration > 1 ? "tours" : "tour";

    if (existing) {
      existing.duration = Math.max(existing.duration, duration);
      if (incomingLevel !== null) existing.level = Math.max(existing.level || 1, incomingLevel);
      if (config.appliedOnPlayerPhase) existing.appliedThisTurn = true;
      messages.push(`Effet prolongé : ${label} (${existing.duration} ${existing.duration > 1 ? "tours" : "tour"})`);
    } else {
      const next = { id, duration };
      if (incomingLevel !== null) next.level = incomingLevel;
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
      const dmg = calculateStatusDotDamage(unit, config, entry);
      unit.hp = Math.max(0, unit.hp - dmg);
      const levelTag = entry.id === "poison" && entry.level ? ` niv. ${entry.level}` : "";
      combat?.log.unshift(`${unit.name} subit ${dmg} dégâts (${STATUS[entry.id] || entry.id}${levelTag}).`);
      if (entry.id === "poison" && unit.isPlayer && save.run?.techniqueMastery?.poisonResistance) {
        gainMastery("techniqueMastery", "poisonResistance", 1);
      }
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
  tickEntityStatuses(enemy);
}