import { ITEMS } from "./game-data.js";
import { totals } from "./formulas.js";
import { qty } from "./state.js";

/** Règles de métier partagées par l'affichage (`work-activities.js`) et l'exécution (`work.js`). */

/** Gains de chaque lecture d'archive. */
export const ARCHIVE_GAINS = { knowledge: 0.25, magic: 0.2 };

/** Gain annuel dans la statistique du métier exercé. */
export const JOB_STAT_GAIN = 0.2;

export const SCHOLAR_ARCHIVES = [
  {
    id: "read",
    name: "Lecture d'archives arcaniques",
    description: "Étudier des manuscrits rares. Améliore le Savoir, restaure le mana et développe l'Expansion de mana (+10 mana max / rang en héritage).",
    title: "Lecture arcanique",
    techId: "manaExpansion",
    cost: 20,
    restoreMana: 15
  },
  {
    id: "mana-heart",
    name: "Archive du cœur de mana",
    description: "Déchiffrer les traités de vitalité éthérée. Développe le Cœur de mana (+5 PV max / rang en héritage).",
    title: "Archive du cœur de mana",
    techId: "manaHeart",
    cost: 20,
    restoreHp: 15
  },
  {
    id: "arcane-resonance",
    name: "Archive de la résonance arcanique",
    description: "Analyser les harmoniques des sorts anciens. Développe la Résonance arcanique (+1 puissance magique / rang en héritage).",
    title: "Archive de la résonance arcanique",
    techId: "arcaneResonance",
    cost: 30,
    restoreMana: 15
  },
  {
    id: "time-mastery",
    name: "Archive du maître du temps",
    description: "Consulter les chroniques temporelles interdites. Développe la Maîtrise du temps (+0.5 an d'espérance de vie / rang en héritage).",
    title: "Archive du maître du temps",
    techId: "timeMastery",
    cost: 40,
    restoreHp: 10,
    restoreMana: 10
  }
];

export const ALCHEMIST_POTIONS = [
  { id: "hp", itemId: "greater-health-potion", name: "Préparer un élixir de soin avancé", label: "Potion de soin avancée", effect: "+60 PV", ingredients: 2 },
  { id: "mana", itemId: "greater-mana-potion", name: "Préparer un élixir de mana avancé", label: "Potion de mana avancée", effect: "+40 mana", ingredients: 3 }
];

/** Récoltes annuelles du Fermier : chaque produit est tiré au hasard dans `produce`. */
export const FARM_HARVESTS = [
  { id: "fields", name: "Cultiver les champs", description: "Semer et moissonner pour obtenir de la farine et du sucre.", produce: ["flour", "sugar"] },
  { id: "animals", name: "S'occuper des bêtes", description: "Soigner le poulailler et l'étable pour obtenir des œufs et du lait.", produce: ["egg", "milk"] }
];

/** Recettes du Fermier ; `rank` est le rang de métier requis. L'identifiant est celui du plat obtenu. */
export const FARM_RECIPES = [
  { id: "bread", name: "Cuire du pain", rank: 0, ingredients: { flour: 2 } },
  { id: "omelette", name: "Préparer une omelette", rank: 0, ingredients: { egg: 2 } },
  { id: "pancakes", name: "Préparer des crêpes", rank: 1, ingredients: { flour: 1, egg: 1, milk: 1 } },
  { id: "cake", name: "Cuire un gâteau", rank: 2, ingredients: { flour: 1, egg: 1, milk: 1, sugar: 1 } },
  { id: "feast", name: "Organiser un festin", rank: 3, ingredients: { flour: 2, egg: 2, milk: 2, sugar: 2 } }
];

/** Matériaux de forge, du plus courant au plus rare, dans leur ordre de consommation. */
export const FORGE_MATERIALS = [
  ...["ore", "ember"].map(id => ITEMS.find(entry => entry.id === id)).filter(Boolean),
  ...ITEMS.filter(entry => entry.kind === "material" && entry.id !== "ore" && entry.id !== "ember")
];

export function forgeUpgradeCost(currentLevel) {
  return { materials: 1 + currentLevel, gold: 10 * (currentLevel + 1) };
}

/** Enchaîne les améliorations payables, dans la limite de `limit`, et renvoie leur nombre et leur coût total. */
export function forgeUpgradePlan(currentLevel, materials, gold, limit = Infinity) {
  const plan = { count: 0, materials: 0, gold: 0 };
  while (plan.count < limit) {
    const next = forgeUpgradeCost(currentLevel + plan.count);
    if (plan.materials + next.materials > materials || plan.gold + next.gold > gold) break;
    plan.count++;
    plan.materials += next.materials;
    plan.gold += next.gold;
  }
  return plan;
}

export function maxArchiveReads(archive, gold) {
  return Math.floor(gold / archive.cost);
}

export function maxPotions(potion, ingredients) {
  return Math.floor(ingredients / potion.ingredients);
}

/** Nombre de plats réalisables avec les ingrédients en stock. */
export function maxDishes(recipe) {
  return Math.min(...Object.entries(recipe.ingredients).map(([id, count]) => Math.floor(qty(id) / count)));
}

export function farmHarvest(stats = totals()) {
  return Math.max(1, 1 + Math.floor(((stats.luck || 0) + (stats.constitution || 0)) / 4));
}

export function blacksmithHarvest(stats = totals()) {
  return Math.max(1, 1 + Math.floor(((stats.luck || 0) + (stats.strength || 0)) / 5));
}

export function alchemistHarvest(stats = totals()) {
  return Math.max(1, 1 + Math.floor(((stats.luck || 0) + (stats.knowledge || 0)) / 4));
}

export function gamblerBetAmount(gold, bet) {
  if (bet.betRatio >= 1) return Math.max(bet.minBet, gold);
  return Math.max(bet.minBet, Math.floor(gold * bet.betRatio));
}

export function gamblerWinChance(bet, luck = totals().luck || 0) {
  return Math.min(bet.maxCap, Math.max(0.05, bet.baseChance + luck * 0.02));
}

export function gamblerChanceAdjective(chance) {
  if (chance < 0.15) return "Infime";
  if (chance < 0.30) return "Faible";
  if (chance < 0.45) return "Moyenne";
  if (chance < 0.60) return "Favorable";
  if (chance < 0.75) return "Bonne";
  if (chance < 0.90) return "Très bonne";
  return "Excellente";
}
