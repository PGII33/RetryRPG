import { CLASSES, ELEMENTS, WEAPONS, ITEMS, BASE_TRAIN_XP } from "./game-data.js";
import { save, qty } from "./state.js";
import { totals } from "./formulas.js";
import { classLineage, level } from "./progression.js";

export function isClassOrSubclassOf(classId, parentClassId) {
  return classLineage(classId).includes(parentClassId);
}

export const STUDIES = [
  {
    id: "general",
    name: "Études générales",
    description: "Lire, observer et structurer les connaissances.",
    cost: 10,
    gains: { knowledge: 0.25, magic: 0.25 },
    available: () => true
  },
  {
    id: "mana",
    name: "Étude sur le mana",
    description: "Comprendre les flux de mana et préparer les techniques arcaniques.",
    cost: 20,
    gains: { magic: 0.50, knowledge: 0.15 },
    available: r => isClassOrSubclassOf(r.classId, "mage") || isClassOrSubclassOf(r.classId, "savant")
  },
  ...Object.entries(ELEMENTS).map(([id, name]) => ({
    id: `element-${id}`,
    name: `Étude élémentaire : ${name}`,
    description: `Développer uniquement l'affinité ${name} et ses évolutions.`,
    element: id,
    cost: 15,
    gains: { magic: 0.3 },
    available: r => isClassOrSubclassOf(r.classId, "mage")
  }))
];

export const TRAINING = [
  {
    id: "physical",
    category: "Développement physique",
    name: "Développement physique",
    description: "Renforcer Force, Agilité et Constitution.",
    gains: { strength: 0.22, agility: 0.16, constitution: 0.22 }
  },
  ...Object.entries(WEAPONS).map(([id, name]) => ({
    id: `weapon-${id}`,
    category: "Techniques de combat",
    name: `S'entraîner : ${name}`,
    description: `Améliorer la maîtrise des ${name.toLowerCase()} et débloquer des techniques.`,
    weapon: id,
    gains: { strength: 0.1, agility: 0.1 }
  })),
  {
    id: "concentration",
    category: "Techniques magiques",
    name: "Concentration de mana",
    description: "Développer une technique qui améliore durablement la régénération du mana.",
    magicOnly: true,
    gains: { magic: 0.2, concentration: 1 }
  }
];

export function canChangeClass(id) {
  const target = CLASSES[id];
  const base = target?.parent;
  return Boolean(
    target &&
    id !== "none" &&
    save.run.classId !== id &&
    save.legacy.unlockedClasses.includes(id) &&
    (save.run.classId === "none" || (target.hidden && (!base || base === save.run.classId)))
  );
}

export function canUseClassItem(i) {
  const targetClassId = i?.classUnlock || i?.classWeapon;
  const target = CLASSES[targetClassId];
  if (!target || save.run.classId === targetClassId) return false;
  if (!target.hidden) {
    return save.run.classId === "none" && save.legacy.unlockedClasses.includes(targetClassId);
  }
  return !target.parent || save.run.classId === target.parent;
}

export function elementalStudyGain(classId, element) {
  return BASE_TRAIN_XP + (CLASSES[classId]?.element === element ? BASE_TRAIN_XP : 0);
}

export function availableStudies() {
  return STUDIES.filter(study => study.available(save.run));
}

export function availableTraining() {
  const classId = save.run.classId;
  return TRAINING.filter(activity => {
    if (activity.id === "physical") return true;
    if (activity.weapon) {
      return activity.weapon === "unarmed" || hasEquippableWeapon(activity.weapon);
    }
    if (activity.magicOnly) {
      return isClassOrSubclassOf(classId, "mage");
    }
    return true;
  });
}

export function canEquipItem(equipmentItem) {
  if (!equipmentItem || equipmentItem.kind !== "equipment") return false;
  const stats = totals();
  return Object.entries(equipmentItem.req || {}).every(([k, v]) => (stats[k] || 0) >= v);
}

export function hasEquippableWeapon(weapon) {
  if (weapon === "unarmed") return true;
  const equippedIds = Object.values(save.run?.equipment || {});
  return ITEMS.some(
    i =>
      i.kind === "equipment" &&
      i.weapon === weapon &&
      (qty(i.id) > 0 || equippedIds.includes(i.id)) &&
      canEquipItem(i)
  );
}

/** Valeur atteinte et valeur exigée par le prérequis de statistique ou d'affinité d'une zone. */
export function zoneProgress(zone, run = save.run) {
  if (!zone.req) return { current: 0, required: 0 };
  const current = zone.req.stat
    ? totals()[zone.req.stat]
    : level(run.elementMastery[zone.req.element]?.xp || 0);
  return { current, required: zone.req.value };
}

export function isZoneLocked(zone, run = save.run) {
  const { current, required } = zoneProgress(zone, run);
  return current < required;
}

/** Statistiques gagnées à chaque exploration, quelle que soit la zone. */
export const EXPLORE_GAINS = { agility: 0.2, luck: 0.15 };

/** Chance qu'une exploration tourne à l'embuscade : la zone l'augmente, l'Agilité la réduit. */
export function ambushChance(zone) {
  return Math.max(0.05, Math.min(0.35, 0.1 + 0.02 * zone.difficulty - 0.004 * (totals().agility || 0)));
}

/** Repos gratuit : récupération et chance de guérir la maladie en cours ou attrapée dans l'année. */
export const FREE_REST = { hp: 18, mana: 12, cureChance: 0.45 };

export const REST_OPTIONS = [
  {
    id: "cure",
    name: "Soin des maladies",
    description: "Suivre un traitement complet qui guérit à coup sûr une maladie active.",
    cost: 25,
    cureDisease: true
  },
  {
    id: "hp",
    name: "Soins revitalisants",
    description: "Bains médicinaux et soins intensifs axés uniquement sur la récupération physique.",
    cost: 35,
    hp: 70
  },
  {
    id: "mana",
    name: "Méditation arcanique",
    description: "Retraite silencieuse dédiée uniquement à la recharge complète des réserves de mana.",
    cost: 45,
    mana: 80
  },
  {
    id: "both",
    name: "Cure régénérante",
    description: "Séjour complet combinant soins corporels et méditation profonde.",
    cost: 55,
    hp: 50,
    mana: 60
  }
];
