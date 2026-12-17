import {
  CLASSES, JOBS, ELEMENTS, WEAPONS, ITEMS, BASE_TRAIN_XP, GAMBLER_BETS
} from "./game-data.js";
import { save, qty } from "./state.js";
import { totals, estimatedWork } from "./formulas.js";
import { masteryText } from "./progression.js";
import {
  countAlchemistIngredients, countBlacksmithMaterials, estimatedAlchemistHarvest, fmtGold, fmtNumber, gamblerBetAmount,
  item, itemName, itemBonuses, itemUpgradeLevel, fmtBonuses
} from "./game-helpers.js";

export function isClassOrSubclassOf(classId, parentClassId) {
  let currentId = classId;
  while (currentId) {
    if (currentId === parentClassId) return true;
    const currentClass = CLASSES[currentId];
    if (!currentClass) return false;
    currentId = currentClass.parent;
  }
  return false;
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
    gains: { knowledge: 0.3 },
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

export function classLineage(id) {
  const lineage = [];
  let current = id;
  while (current && current !== "none" && CLASSES[current]) {
    lineage.unshift(current);
    current = CLASSES[current].parent;
  }
  return lineage;
}

export function classEvolutionBase(id) {
  return CLASSES[id]?.parent || null;
}

export function canChangeClass(id) {
  const target = CLASSES[id];
  const base = classEvolutionBase(id);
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

export function hasWeaponInInventory(weapon) {
  return ITEMS.some(i => i.kind === "equipment" && i.weapon === weapon && qty(i.id) > 0);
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

export function gamblerChanceAdjective(chance) {
  if (chance < 0.15) return "Infime";
  if (chance < 0.30) return "Faible";
  if (chance < 0.45) return "Moyenne";
  if (chance < 0.60) return "Favorable";
  if (chance < 0.75) return "Bonne";
  if (chance < 0.90) return "Très bonne";
  return "Excellente";
}

export function merchantTradeItems() {
  const r = save.run;
  if (!r) return [];
  const luck = totals().luck || 0;
  let budget = Math.floor(estimatedWork() + luck);
  const eligibleItems = ITEMS.filter(i => i.price > 0 && i.kind !== "special" && !i.craft_only);
  const gained = [];

  while (budget > 0) {
    const affordable = eligibleItems.filter(i => i.price <= budget);
    if (!affordable.length) break;

    const maxPrice = Math.max(...affordable.map(i => i.price));
    const topCandidates = affordable.filter(i => i.price >= maxPrice * 0.65);
    const chosen = topCandidates[Math.floor(Math.random() * topCandidates.length)];

    gained.push(chosen);
    budget -= chosen.price;
  }
  return gained;
}

export function availableWorkActivities() {
  const r = save.run;
  if (!r) return [];
  const jobId = r.jobId || "none";
  const job = JOBS[jobId];
  if (!job) return [];

  const list = [];
  const workGold = estimatedWork();
  const masteryInfo = masteryText({ xp: r.jobXP });

  // Option commune : Gagner de l'or
  const goldTitle = jobId === "farmer" ? "Gagner de l'or" : jobId === "gambler" ? "Petites combines" : `Travail de ${job.name}`;
  const goldDesc = jobId === "farmer"
    ? "Travailler la terre pour récolter et vendre les produits agricoles."
    : jobId === "gambler"
      ? "Petits travaux et jeux de rue sans risque pour un gain modeste garanti."
      : `Rendement estimé : ${fmtGold(workGold, "or")}.`;

  list.push({
    name: goldTitle,
    description: goldDesc,
    action: "work",
    extra: `${fmtGold(workGold, "or")} · maîtrise ${masteryInfo}`
  });

  // Fermier : Produire du pain
  if (jobId === "farmer") {
    list.push({
      name: "Produire du pain",
      description: "Cuire du pain. Régénère la vie et peut se vendre.",
      action: "work:bread",
      extra: `Pain x1 · se vend ${fmtGold(10)} · régénère 20 PV`
    });
  }

  // Marchand : Obtenir des marchandises
  if (jobId === "merchant") {
    const luck = totals().luck || 0;
    const maxVal = Math.floor(workGold + luck);
    list.push({
      name: "Négocier des marchandises",
      description: `Obtenir un ou plusieurs objets aléatoires d'une valeur d'achat maximale de ${fmtGold(maxVal)} (travail + chance), en privilégiant les objets de valeur.`,
      action: "work:merchant:items",
      extra: `Valeur d'achat max : ${fmtGold(maxVal)}`
    });
  }

  if (jobId === "gambler") {
    const luck = totals().luck || 0;
    const gold = r.gold || 0;

    Object.entries(GAMBLER_BETS).forEach(([key, cfg]) => {
      const bet = gamblerBetAmount(gold, cfg);
      const canAfford = gold >= bet && bet > 0;
      const chance = Math.min(cfg.maxCap, Math.max(0.05, cfg.baseChance + luck * 0.02));
      const adj = gamblerChanceAdjective(chance);

      list.push({
        name: cfg.label,
        description: `${cfg.description} (Gain ×${cfg.multiplier}, XP ×${cfg.multiplier} en cas de victoire)`,
        action: `work:gambler:${key}`,
        extra: canAfford
          ? `Mise : ${fmtGold(bet)} (min. ${fmtGold(cfg.minBet)}) · Chance : ${adj}`
          : `Mise requise : ${fmtGold(bet)} · Or insuffisant`,
        disabled: !canAfford
      });
    });
  }

  // Érudit : Lecture d'archives arcaniques
  if (jobId === "scholar") {
    const gold = r.gold || 0;
    const archives = [
      {
        name: "Lecture d'archives arcaniques",
        description: "Étudier des manuscrits rares. Améliore le Savoir, restaure le mana et développe l'Expansion de mana (+10 mana max / rang en héritage).",
        action: "work:scholar:read",
        cost: 20,
        techId: "manaExpansion"
      },
      {
        name: "Archive du cœur de mana",
        description: "Déchiffrer les traités de vitalité éthérée. Développe le Cœur de mana (+5 PV max / rang en héritage).",
        action: "work:scholar:mana-heart",
        cost: 20,
        techId: "manaHeart"
      },
      {
        name: "Archive de la résonance arcanique",
        description: "Analyser les harmoniques des sorts anciens. Développe la Résonance arcanique (+1 puissance magique / rang en héritage).",
        action: "work:scholar:arcane-resonance",
        cost: 30,
        techId: "arcaneResonance"
      },
      {
        name: "Archive du maître du temps",
        description: "Consulter les chroniques temporelles interdites. Développe la Maîtrise du temps (+0.5 an d'espérance de vie / rang en héritage).",
        action: "work:scholar:time-mastery",
        cost: 40,
        techId: "timeMastery"
      }
    ];

    archives.forEach(({ name, description, action, cost, techId }) => {
      const xp = r.techniqueMastery?.[techId]?.xp || 0;
      list.push({
        name,
        description,
        action,
        instant: true,
        extra: gold >= cost
          ? `Coût : ${fmtGold(cost, "or")} · Savoir +0.25 · Magie +0.2 · ${masteryText({ xp })} · Instantané`
          : `Coût : ${fmtGold(cost, "or")} · Or insuffisant · Instantané`,
        disabled: gold < cost
      });
    });
  }

  // Forgeron : Recherche de matériaux + Améliorer un équipement instantanément
  if (jobId === "blacksmith") {
    const gold = r.gold || 0;
    const totalMat = countBlacksmithMaterials();
    const harvestCount = Math.max(1, 1 + Math.floor(((totals().luck || 0) + (totals().strength || 0)) / 5));

    list.push({
      name: "Rechercher des matériaux",
      description: "Prospecter les filons et les forges abandonnées pour récupérer du minerai de fer ou de la braise.",
      action: "work:blacksmith:gather",
      extra: `Récolte estimée : +${fmtNumber(harvestCount)} matériau(x) · Stock : ${fmtNumber(totalMat)}`
    });

    const equipmentIds = [...new Set([
      ...Object.values(r.equipment || {}),
      ...Object.keys(r.inventory || {}).filter(id => qty(id) > 0)
    ])].filter(id => item(id)?.kind === "equipment");

    if (!equipmentIds.length) {
      list.push({
        name: "Forger un équipement",
        description: "Aucun équipement équipé ou dans l'inventaire à améliorer.",
        action: "work:blacksmith:upgrade:none",
        extra: "Équipez ou obtenez un équipement pour le renforcer · Instantané",
        instant: true,
        disabled: true
      });
    } else {
      equipmentIds.forEach(id => {
        const lvl = itemUpgradeLevel(id);
        const matCost = 1 + lvl;
        const goldCost = 10 * (lvl + 1);
        const canAfford = totalMat >= matCost && gold >= goldCost;
        const currentBonus = fmtBonuses(itemBonuses(id, lvl));
        const nextBonus = fmtBonuses(itemBonuses(id, lvl + 1));
        const missing = [];
        if (totalMat < matCost) missing.push(`matériaux insuffisants (${fmtNumber(totalMat)}/${fmtNumber(matCost)})`);
        if (gold < goldCost) missing.push(`or insuffisant (${fmtGold(gold)}/${fmtGold(goldCost)})`);

        list.push({
          name: `Améliorer : ${itemName(id)}`,
          description: `Bonus actuels : ${currentBonus} → Rang +${lvl + 1} : ${nextBonus}`,
          action: `work:blacksmith:upgrade:${id}`,
          instant: true,
          extra: canAfford
            ? `Coût : ${fmtNumber(matCost)} matériau(x), ${fmtGold(goldCost, "or")} · Rang actuel : +${lvl} · Instantané`
            : `Coût : ${fmtNumber(matCost)} matériau(x), ${fmtGold(goldCost, "or")} · ${missing.join(", ")} · Instantané`,
          disabled: !canAfford
        });
      });
    }
  }

  // Alchimiste : Recherche d'ingrédients, guérison et création de potions
  if (jobId === "alchemist") {
    const hasDisease = Boolean(r.diseases?.length);
    const totalIngredients = countAlchemistIngredients();
    const harvestCount = estimatedAlchemistHarvest(totals());

    list.push({
      name: "Rechercher des ingrédients",
      description: "Explorer les environs pour récolter des ingrédients alchimiques selon votre Chance et votre Savoir.",
      action: "work:alchemist:gather",
      extra: `Récolte estimée : +${fmtNumber(harvestCount)} ingrédient(s) · Stock : ${fmtNumber(totalIngredients)}`
    });

    list.push({
      name: "Remède contre la maladie (ingrédients)",
      description: "Utiliser 1 ingrédient pour soigner instantanément une maladie sans passer d'année.",
      action: "work:alchemist:cure:ingredients",
      instant: true,
      extra: hasDisease
        ? (totalIngredients >= 1 ? `Coût : 1 ingrédient (Stock : ${fmtNumber(totalIngredients)}) · Instantané` : "Coût : 1 ingrédient · Ingrédient manquant")
        : "Aucune maladie active",
      disabled: !hasDisease || totalIngredients < 1
    });

    list.push({
      name: "Préparer un élixir de soin avancé",
      description: "Préparer instantanément une Potion de soin avancée (+60 PV) à partir de 2 ingrédients.",
      action: "work:alchemist:potion:hp",
      instant: true,
      extra: `Coût : 2 ingrédients (Stock : ${fmtNumber(totalIngredients)}) · Instantané`,
      disabled: totalIngredients < 2
    });

    list.push({
      name: "Préparer un élixir de mana avancé",
      description: "Préparer instantanément une Potion de mana avancée (+40 mana) à partir de 3 ingrédients.",
      action: "work:alchemist:potion:mana",
      instant: true,
      extra: `Coût : 3 ingrédients (Stock : ${fmtNumber(totalIngredients)}) · Instantané`,
      disabled: totalIngredients < 3
    });
  }

  return list;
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