import { MASTERY_LEVELS, MASTERY_XP, MASTERY_DOMAINS, WEAPONS, ELEMENTS, CLASSES, ATTACKS, CLASS_STARTING_EQUIPMENT, TECHNIQUE_IDS, ARCHIVE_TECHNIQUE_IDS } from "./game-data.js";
import { fmtNumber } from "./format.js";
import { item, countPlayerRelics } from "./catalog.js";

export const DEFAULT_RANK_CURVE = [1, 2, 3, 4, 5, 6, 7];
export const HERITAGE_RANK_VALUES = { class: DEFAULT_RANK_CURVE };
/** XP de maîtrise à partir de laquelle la technique associée à une arme ou un élément est apprise. */
export const MASTERY_TECHNIQUE_XP = 8;
export const MASTERY_TECHNIQUES = {
  sword: "slash",
  spear: "pierce",
  hammer: "smash",
  bow: "shot",
  catalyst: "wind",
  fire: "fire",
  ice: "ice",
  wind: "wind",
  earth: "earth",
  darkness: "darkness"
};
export const CLASS_EVOLUTION_STATS = {
  knight: [{ strength: 0.5 }, { strength: 0.5, constitution: 0.5 }],
  lancer: [{ strength: 0.5 }, { strength: 0.5, agility: 0.5 }],
  hammerer: [{ strength: 0.5 }, { strength: 0.5, constitution: 0.5 }],
  reaver: [{ strength: 0.5 }, { strength: 0.5, agility: 0.5 }],
  bloodBerserker: [{ strength: 0.5 }, { strength: 0.5, constitution: 0.5 }],
  dragonSlayer: [{ strength: 0.5 }, { strength: 0.5, constitution: 0.5 }],
  colossus: [{ constitution: 0.5 }, { constitution: 0.5, strength: 0.5 }],
  citadel: [{ constitution: 0.5 }, { constitution: 0.5, strength: 0.5 }],
  monk: [{ constitution: 0.5 }, { constitution: 0.5, agility: 0.5 }],
  archer: [{ agility: 0.5 }, { agility: 0.5, strength: 0.5 }],
  rogue: [{ agility: 0.5 }, { agility: 0.5, luck: 0.5 }],
  relicHunter: [{ agility: 0.5 }, { agility: 0.5, knowledge: 0.5 }],
  venomancer: [{ agility: 0.5 }, { agility: 0.5, constitution: 0.5 }],
  fireMage: [{ magic: 0.5 }, { magic: 0.5, luck: 0.5 }],
  evoker: [{ magic: 0.5 }, { magic: 0.5, knowledge: 0.5 }],
  iceMage: [{ magic: 0.5 }, { magic: 0.5, constitution: 0.5 }],
  windMage: [{ magic: 0.5 }, { magic: 0.5, agility: 0.5 }],
  earthMage: [{ magic: 0.5 }, { magic: 0.5, constitution: 0.5 }],
  darkMage: [{ magic: 0.5 }, { magic: 0.5, knowledge: 0.5 }],
  chronomancer: [{ magic: 0.5 }, { magic: 0.5, knowledge: 0.5 }],
  primordial: [{ magic: 0.5 }, { magic: 0.5, knowledge: 0.5 }],
  archivist: [{ knowledge: 0.5 }, { knowledge: 0.5, magic: 0.5 }],
  strategist: [{ knowledge: 0.5 }, { knowledge: 0.5, constitution: 0.5 }],
  engineer: [{ knowledge: 0.5 }, { knowledge: 0.5, strength: 0.5 }],
  richman: [{ luck: 0.5 }, { luck: 0.5, strength: 0.5 }],
  fateProdigy: [{ luck: 0.5 }, { luck: 0.5, magic: 0.5 }],
  fortuneOracle: [{ luck: 0.5 }, { luck: 0.5, knowledge: 0.5 }],
  chaosHarlequin: [{ luck: 0.5 }, { luck: 0.5, agility: 0.5 }]
};

export function masteryDomain(id) {
  return MASTERY_DOMAINS[id] || { label: id, source: "Autres", passive: {} };
}

export function level(xp) {
  return Math.max(
    0,
    Math.min(
      MASTERY_LEVELS.length - 1,
      MASTERY_XP.reduce((n, threshold) => (xp >= threshold ? n + 1 : n), 0) - 1
    )
  );
}

export function masteryText(data) {
  return `${MASTERY_LEVELS[level(data.xp)]} (${fmtNumber(data.xp)} XP)`;
}

export function heritageRankValue(id, rank) {
  if (rank <= 0) return 0;
  const values = HERITAGE_RANK_VALUES[id] || DEFAULT_RANK_CURVE;
  return values[Math.max(0, Math.min(values.length - 1, rank - 1))];
}

export function heritageProgress(id, run) {
  if (!run) return { xp: 0, level: 0 };
  if (WEAPONS[id]) return { xp: run.weaponMastery?.[id]?.xp || 0, level: level(run.weaponMastery?.[id]?.xp || 0) };
  if (ELEMENTS[id]) return { xp: run.elementMastery?.[id]?.xp || 0, level: level(run.elementMastery?.[id]?.xp || 0) };
  if (CLASSES[id] && id !== "none") {
    const xp = run.classXPById?.[id] ?? (run.classId === id ? run.classXP || 0 : 0);
    return { xp, level: level(xp) };
  }
  if (id === "class") return { xp: 0, level: 0 };
  if (id === "concentration") {
    const conc = run.techniqueMastery?.concentration;
    const xp = typeof conc === "object" ? (conc?.xp || 0) : (conc || 0) * 5;
    return { xp, level: level(xp) };
  }
  if (TECHNIQUE_IDS.includes(id)) {
    const xp = run.techniqueMastery?.[id]?.xp || 0;
    return { xp, level: level(xp) };
  }
  const jobXp = run.jobId === id ? run.jobXP || 0 : 0;
  return { xp: jobXp, level: level(jobXp) };
}

export function classHeritageValues(id, rank) {
  const result = { lifeExpectancy: +(rank * 0.5).toFixed(2) };
  const main = CLASSES[id]?.stat;
  const increments = CLASS_EVOLUTION_STATS[id] || [];
  if (!increments.length && main && rank > 0) {
    result[main] = +(0.5 + Math.max(0, rank - 1)).toFixed(2);
  }
  for (let rankIndex = 0; rankIndex < rank; rankIndex++) {
    const values = increments[Math.min(rankIndex, increments.length - 1)];
    if (!values) continue;
    Object.entries(values).forEach(([key, value]) => {
      result[key] = +((result[key] || 0) + value).toFixed(2);
    });
  }
  return result;
}

export function heritageAcquired(id, rank) {
  if (CLASSES[id] && id !== "none") return classHeritageValues(id, rank);
  const multiplier = heritageRankValue(id, rank);
  return Object.fromEntries(
    Object.entries(masteryDomain(id).passive).map(([key, value]) => [key, +(value * multiplier).toFixed(2)])
  );
}

export function learnAttack(run, id) {
  if (run.learned.includes(id)) return;
  run.learned.push(id);
  const slot = run.equippedAttacks.findIndex(value => !value);
  if (slot >= 0) run.equippedAttacks[slot] = id;
}

export function classLineage(id) {
  const lineage = [];
  let current = id;
  while (current && current !== "none" && CLASSES[current]) {
    lineage.unshift(current);
    current = CLASSES[current].parent;
  }
  return lineage;
}

export function classProgressionHistory(run) {
  if (!run) return [];
  const history = Array.isArray(run.classHistory) ? [...run.classHistory] : [];
  const seedClasses = [...history, ...(run.classId && run.classId !== "none" ? [run.classId] : [])];
  for (const classId of seedClasses) {
    classLineage(classId).forEach(id => {
      if (!history.includes(id)) history.push(id);
    });
  }
  return history;
}

export function ensureClassAttack(run) {
  const history = classProgressionHistory(run);
  ATTACKS.filter(a => a.classId && history.includes(a.classId))
    .forEach(attack => learnAttack(run, attack.id));
}

export function hasEquippedWeapon(run, weaponType) {
  if (!weaponType || weaponType === "unarmed") return true;
  return Object.values(run?.equipment || {}).some(itemId => item(itemId)?.weapon === weaponType);
}

/**
 * Evaluates class progression, weapon equipment, and mana prerequisites for an attack.
 */
export function attackAvailability(run, attack, effectiveManaCost = null) {
  if (!run || !attack) {
    return { available: false, reasons: ["Attaque indisponible."], missingClass: null, missingWeapon: null, insufficientMana: false, manaCost: 0 };
  }
  const reasons = [];
  let missingClass = null;
  let missingWeapon = null;
  let insufficientMana = false;
  const manaCost = effectiveManaCost ?? (attack.mana || 0);

  if (attack.classId && !classProgressionHistory(run).includes(attack.classId)) {
    missingClass = CLASSES[attack.classId]?.name || attack.classId;
    reasons.push(`Classe requise : ${missingClass}`);
  }
  if (attack.weapon && !hasEquippedWeapon(run, attack.weapon)) {
    missingWeapon = WEAPONS[attack.weapon] || attack.weapon;
    reasons.push(`Arme requise : ${missingWeapon}`);
  }
  if ((run.mana || 0) < manaCost) {
    insufficientMana = true;
    reasons.push(`Mana insuffisant (${manaCost} requis)`);
  }
  if (attack.goldCost && (run.gold || 0) < attack.goldCost) {
    reasons.push(`Or insuffisant (${attack.goldCost} po requis)`);
  }
  if (attack.hpCost) {
    const hpCostAmount = Math.max(1, Math.round((run.maxHp || 100) * attack.hpCost));
    if ((run.hp || 0) <= hpCostAmount) {
      reasons.push(`PV insuffisants (${hpCostAmount + 1} PV requis)`);
    }
  }

  return { available: reasons.length === 0, reasons, missingClass, missingWeapon, insufficientMana, manaCost };
}

export function startingEquipmentForClass(classId) {
  return CLASS_STARTING_EQUIPMENT[classId] || CLASS_STARTING_EQUIPMENT.none || null;
}

export function grantStartingEquipment(run) {
  if (!run) return null;
  const itemId = startingEquipmentForClass(run.classId);
  const equipmentItem = item(itemId);
  if (!equipmentItem) return null;

  run.inventory ||= {};
  run.equipment ||= {};
  run.inventory[itemId] = (run.inventory[itemId] || 0) + 1;

  if (equipmentItem.kind === "equipment" && equipmentItem.slot && !run.equipment[equipmentItem.slot]) {
    const meetsReq = Object.entries(equipmentItem.req || {}).every(([k, v]) => (run.stats?.[k] || 0) >= v);
    if (meetsReq) {
      run.equipment[equipmentItem.slot] = itemId;
    }
  }
  return equipmentItem;
}

export function attackMasteryStats(run, attack) {
  if (!attack) return { masteryLevel: 0, levelLabel: MASTERY_LEVELS[0], power: 0, accuracy: 0, mana: 0 };

  const hasSkillMastery = !attack.classId && Boolean(attack.weapon || attack.element);
  const xp = hasSkillMastery
    ? (attack.weapon
      ? (run?.weaponMastery?.[attack.weapon]?.xp || 0)
      : (run?.elementMastery?.[attack.element]?.xp || 0))
    : 0;

  const masteryLevel = hasSkillMastery ? level(xp) : 0;
  // Progression calée sur les niveaux de maîtrise (0 à 7) uniquement pour les techniques (sans classId)
  const power = Math.round((attack.power || 0) * (1 + masteryLevel * 0.25));
  const accuracy = Math.min(100, (attack.accuracy || 0) + masteryLevel);
  const mana = (hasSkillMastery && attack.element)
    ? Math.max(0, (attack.mana || 0) - Math.floor(masteryLevel / 2))
    : (attack.mana || 0);

  return { masteryLevel, levelLabel: MASTERY_LEVELS[masteryLevel], power, accuracy, mana };
}

export function computeLifeExpectancyBonus(lifeExp = 30, age = 16) {
  const remaining = Math.max(0, (lifeExp || 30) - (age || 16));
  return +((lifeExp || 30) * 0.2 + remaining * 0.35).toFixed(2);
}

export function hasClassInHistory(run, classId) {
  return Boolean(classId && classProgressionHistory(run).includes(classId));
}

export function archiveMasteryTotalLevel(run) {
  if (!run) return 0;
  return ARCHIVE_TECHNIQUE_IDS.reduce(
    (sum, id) => sum + level(run.techniqueMastery?.[id]?.xp || 0),
    0
  );
}

export function classPassiveBonuses(run) {
  const out = {};
  if (hasClassInHistory(run, "colossus")) {
    out.bluntRes = (out.bluntRes || 0) + 10;
  }
  return out;
}

export function allyCostMultiplier(run) {
  return hasClassInHistory(run, "strategist") ? 0.75 : 1;
}

export function scaledAllyCost(cost, run) {
  const base = Number(cost) || 0;
  if (base <= 0) return 0;
  return Math.max(0, Math.round(base * allyCostMultiplier(run)));
}

export function effectiveAttackPower(run, attack, statsTotals = null, lifeExp = null) {
  const base = attackMasteryStats(run, attack).power;
  if (!run || !attack) return base;
  const luck = statsTotals?.luck ?? (run.stats?.luck || 0);
  const luckBonus = attack.luckScaling ? luck * attack.luckScaling : 0;
  const relicBonus = attack.relicScaling ? countPlayerRelics(run) * attack.relicScaling : 0;
  const goldBonus = attack.goldScaling ? Math.min(40, (run.gold || 0) * attack.goldScaling) : 0;
  const defense = statsTotals?.defense ?? (run.stats?.constitution || 0);
  const defenseBonus = attack.defenseScaling ? defense * attack.defenseScaling : 0;
  const knowledge = statsTotals?.knowledge ?? (run.stats?.knowledge || 0);
  const knowledgeBonus = attack.knowledgeScaling ? knowledge * attack.knowledgeScaling : 0;
  const archiveBonus = attack.archiveMasteryScaling
    ? archiveMasteryTotalLevel(run) * attack.archiveMasteryScaling
    : 0;
  const lifeExpBonus = attack.lifeExpectancyScaling
    ? computeLifeExpectancyBonus(lifeExp ?? 30, run.age ?? 16)
    : 0;
  return +(base + luckBonus + relicBonus + goldBonus + defenseBonus + knowledgeBonus + archiveBonus + lifeExpBonus).toFixed(2);
}

/** Multiplicateur des PV, de la Défense et des puissances des élémentaires invoqués par un Évocateur. */
export function summonPowerMultiplier(run) {
  return hasClassInHistory(run, "evoker") ? 1.3 : 1;
}

/** Puissance d'une technique lancée par un mercenaire ou un élémentaire. */
export function allyAttackPower(ally, attack, run) {
  const base = attack.power || 0;
  if (!ally.isElemental) return base;
  return Math.round(base * (1 + (ally.affinityLevel || 0) * 0.15) * summonPowerMultiplier(run));
}

export function elementalStats(elemental, run = null) {
  if (!elemental) return null;
  const xp = run?.elementMastery?.[elemental.element]?.xp || 0;
  const affinityLevel = level(xp);
  const summonBoost = summonPowerMultiplier(run);
  const scale = (1 + affinityLevel * 0.25) * summonBoost;
  const hp = Math.round(elemental.baseHp * scale);
  const mana = Math.round(elemental.baseMana * (1 + affinityLevel * 0.15));
  const rawCombatManaCost = Math.round(elemental.baseCombatMana * (1 + affinityLevel * 0.35));
  return {
    affinityLevel,
    affinityLabel: MASTERY_LEVELS[affinityLevel],
    attacks: elemental.attacks.filter(([, rank]) => rank <= affinityLevel).map(([id]) => id),
    nextAttack: elemental.attacks.find(([, rank]) => rank > affinityLevel) || null,
    unlockedReq: affinityLevel >= (elemental.reqLevel || 1),
    hp,
    maxHp: hp,
    mana,
    maxMana: mana,
    speed: elemental.baseSpeed + affinityLevel,
    defense: Math.round(elemental.baseDefense * (1 + affinityLevel * 0.2) * summonBoost),
    power: Math.round(elemental.basePower * scale),
    magicPower: Math.round(elemental.baseMagicPower * scale),
    unlockManaCost: Math.round(elemental.baseUnlockMana * (1 + Math.max(0, affinityLevel - 1) * 0.25)),
    combatManaCost: scaledAllyCost(rawCombatManaCost, run)
  };
}

export function skillLevelBonuses(run) {
  const out = {};
  if (!run) return out;
  const addPassives = (ids, masteries) => ids.forEach(id => {
    const lvl = level(masteries?.[id]?.xp || 0);
    if (lvl <= 0) return;
    Object.entries(MASTERY_DOMAINS[id]?.passive || {}).forEach(([key, value]) => {
      out[key] = +((out[key] || 0) + value * lvl).toFixed(2);
    });
  });
  addPassives(Object.keys(WEAPONS), run.weaponMastery);
  addPassives(Object.keys(ELEMENTS), run.elementMastery);
  return out;
}

/** Techniques transmises comme les armes et affinités : un niveau de départ, sans bonus passif permanent. */
export const STARTING_TECHNIQUE_IDS = ["poisonResistance"];

export function hasInheritedStartingLevel(id) {
  return Boolean(WEAPONS[id] || ELEMENTS[id] || STARTING_TECHNIQUE_IDS.includes(id));
}

export function inheritedStartingLevel(bestRank) {
  return Math.max(0, Math.min(MASTERY_LEVELS.length - 1, (Number(bestRank) || 0) - 3));
}

export function applyHeritageStartingMasteries(run, legacy) {
  if (!run || !legacy?.heritageDomains) return [];
  const applied = [];
  const inheritMasteries = (ids, masteries) => {
    ids.forEach(id => {
      const startLevel = inheritedStartingLevel(legacy.heritageDomains[id]?.lastLevel || 0);
      if (startLevel <= 0) return;
      const xp = MASTERY_XP[startLevel] || 0;
      masteries[id] = { xp };
      if (xp >= MASTERY_TECHNIQUE_XP && MASTERY_TECHNIQUES[id]) learnAttack(run, MASTERY_TECHNIQUES[id]);
      applied.push({ id, label: masteryDomain(id).label, level: startLevel, xp });
    });
  };
  inheritMasteries(Object.keys(WEAPONS), run.weaponMastery);
  inheritMasteries(Object.keys(ELEMENTS), run.elementMastery);
  inheritMasteries(STARTING_TECHNIQUE_IDS, run.techniqueMastery);

  return applied;
}
