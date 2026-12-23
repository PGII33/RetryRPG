import { JOBS, GAMBLER_BETS, MASTERY_LEVELS } from "./game-data.js";
import { item } from "./catalog.js";
import { fmtBonuses, fmtGold, fmtNumber } from "./format.js";
import { countAlchemistIngredients, countBlacksmithMaterials, itemBonuses, itemName, itemUpgradeLevel } from "./game-helpers.js";
import { save, qty } from "./state.js";
import { isShopRenewalAge } from "./stock.js";
import { estimatedWork, totals } from "./formulas.js";
import { level, masteryText } from "./progression.js";
import {
  ALCHEMIST_POTIONS, ARCHIVE_GAINS, FARM_HARVESTS, FARM_RECIPES, JOB_STAT_GAIN, SCHOLAR_ARCHIVES, alchemistHarvest, blacksmithHarvest,
  farmHarvest, forgeUpgradeCost, forgeUpgradePlan, gamblerBetAmount, gamblerChanceAdjective, gamblerWinChance,
  maxArchiveReads, maxDishes, maxPotions
} from "./jobs.js";

const BASE_WORK_TEXTS = {
  farmer: ["Gagner de l'or", "Travailler la terre pour récolter et vendre les produits agricoles."],
  gambler: ["Petites combines", "Petits travaux et jeux de rue sans risque pour un gain modeste garanti."]
};

function baseWorkActivity(r) {
  const earnings = fmtGold(estimatedWork(), "or");
  const [name, description] = BASE_WORK_TEXTS[r.jobId]
    || [`Travail de ${JOBS[r.jobId].name}`, `Rendement estimé : ${earnings}.`];
  const job = JOBS[r.jobId];
  return { name, description, action: "work", price: `+${fmtGold(estimatedWork())}`, xp: r.jobXP, gains: job.stat ? { [job.stat]: JOB_STAT_GAIN } : {}, extra: `${earnings} · maîtrise ${masteryText({ xp: r.jobXP })}` };
}

function recipeActivity(recipe, rank) {
  const dish = item(recipe.id);
  const maxTimes = maxDishes(recipe);
  const locked = rank < recipe.rank;
  const stock = Object.entries(recipe.ingredients)
    .map(([id, count]) => `${item(id).name} ×${count} (stock : ${fmtNumber(qty(id))})`)
    .join(", ");
  return {
    name: recipe.name,
    description: `${dish.description} Se vend ${fmtGold(dish.sell, "or")}.`,
    action: `work:farmer:cook:${recipe.id}`,
    instant: true,
    maxTimes: locked ? 0 : maxTimes,
    extra: `${locked ? `Rang ${MASTERY_LEVELS[recipe.rank]} requis · ` : ""}${stock} · Instantané`,
    disabled: locked || maxTimes < 1
  };
}

function farmerActivities(r) {
  const rank = level(r.jobXP);
  return [
    ...FARM_HARVESTS.map(harvest => ({
      name: harvest.name,
      description: harvest.description,
      action: `work:farmer:gather:${harvest.id}`,
      extra: `Récolte estimée : +${fmtNumber(farmHarvest())} ingrédient(s) · ${harvest.produce.map(id => `${item(id).name} : ${fmtNumber(qty(id))}`).join(" · ")}`
    })),
    ...FARM_RECIPES.map(recipe => recipeActivity(recipe, rank))
  ];
}

function merchantActivities(r) {
  const renewsNextYear = isShopRenewalAge(r.age + 1);
  const maxValue = fmtGold(Math.floor(estimatedWork() + (totals().luck || 0)));
  return [{
    name: "Négocier des marchandises",
    description: `Obtenir un ou plusieurs objets aléatoires d'une valeur d'achat maximale de ${maxValue} (travail + chance), en privilégiant les objets de valeur.`,
    action: "work:merchant:items",
    extra: `Valeur d'achat max : ${maxValue}`
  }, {
    name: "Réapprovisionner le commerce",
    description: "Consacrer un an à remplacer tous les articles du commerce par un nouveau stock, sans attendre le prochain renouvellement. Les contrats de mercenaires ne changent pas.",
    action: "work:merchant:restock",
    extra: renewsNextYear ? "Renouvellement gratuit dès l'an prochain" : "Stock du commerce renouvelé · 1 an",
    disabled: renewsNextYear
  }];
}

function gamblerActivities(r) {
  const gold = r.gold || 0;
  return Object.entries(GAMBLER_BETS).map(([id, cfg]) => {
    const bet = gamblerBetAmount(gold, cfg);
    const canAfford = gold >= bet && bet > 0;
    return {
      name: cfg.label,
      description: `${cfg.description} (Gain ×${cfg.multiplier}, XP ×${cfg.multiplier} en cas de victoire)`,
      action: `work:gambler:${id}`,
      price: fmtGold(bet),
      extra: canAfford
        ? `Mise : ${fmtGold(bet)} (min. ${fmtGold(cfg.minBet)}) · Chance : ${gamblerChanceAdjective(gamblerWinChance(cfg))}`
        : `Mise requise : ${fmtGold(bet)} · Or insuffisant`,
      disabled: !canAfford
    };
  });
}

function scholarActivities(r) {
  return SCHOLAR_ARCHIVES.map(archive => {
    const { id, name, description, cost, techId } = archive;
    const canAfford = (r.gold || 0) >= cost;
    const mastery = masteryText({ xp: r.techniqueMastery?.[techId]?.xp || 0 });
    return {
      name,
      description,
      action: `work:scholar:${id}`,
      price: fmtGold(cost),
      gains: ARCHIVE_GAINS,
      xp: r.techniqueMastery?.[techId]?.xp || 0,
      instant: true,
      maxTimes: maxArchiveReads(archive, r.gold || 0),
      extra: canAfford
        ? `Coût : ${fmtGold(cost, "or")} · ${fmtBonuses(ARCHIVE_GAINS)} · ${mastery} · Instantané`
        : `Coût : ${fmtGold(cost, "or")} · Or insuffisant · Instantané`,
      disabled: !canAfford
    };
  });
}

function upgradeActivity(id, gold, materials) {
  const lvl = itemUpgradeLevel(id);
  const cost = forgeUpgradeCost(lvl);
  const missing = [];
  if (materials < cost.materials) missing.push(`matériaux insuffisants (${fmtNumber(materials)}/${fmtNumber(cost.materials)})`);
  if (gold < cost.gold) missing.push(`or insuffisant (${fmtGold(gold)}/${fmtGold(cost.gold)})`);
  return {
    name: `Améliorer : ${itemName(id)}`,
    description: `Bonus actuels : ${fmtBonuses(itemBonuses(id, lvl))} → Rang +${lvl + 1} : ${fmtBonuses(itemBonuses(id, lvl + 1))}`,
    action: `work:blacksmith:upgrade:${id}`,
    price: fmtGold(cost.gold),
    instant: true,
    maxTimes: forgeUpgradePlan(lvl, materials, gold).count,
    extra: `Coût : ${fmtNumber(cost.materials)} matériau(x), ${fmtGold(cost.gold, "or")} · ${missing.join(", ") || `Rang actuel : +${lvl}`} · Instantané`,
    disabled: missing.length > 0
  };
}

function blacksmithActivities(r) {
  const materials = countBlacksmithMaterials();
  const gather = {
    name: "Rechercher des matériaux",
    description: "Prospecter les filons et les forges abandonnées pour récupérer du minerai de fer ou de la braise.",
    action: "work:blacksmith:gather",
    extra: `Récolte estimée : +${fmtNumber(blacksmithHarvest())} matériau(x) · Stock : ${fmtNumber(materials)}`
  };
  const equipmentIds = [...new Set([
    ...Object.values(r.equipment || {}),
    ...Object.keys(r.inventory || {}).filter(id => qty(id) > 0)
  ])].filter(id => item(id)?.kind === "equipment");

  if (!equipmentIds.length) {
    return [gather, {
      name: "Forger un équipement",
      description: "Aucun équipement équipé ou dans l'inventaire à améliorer.",
      action: "work:blacksmith:upgrade:none",
      extra: "Équipez ou obtenez un équipement pour le renforcer · Instantané",
      instant: true,
      disabled: true
    }];
  }
  return [gather, ...equipmentIds.map(id => upgradeActivity(id, r.gold || 0, materials))];
}

function alchemistActivities(r) {
  const stock = countAlchemistIngredients();
  const hasDisease = Boolean(r.diseases?.length);
  let cureInfo = "Aucune maladie active";
  if (hasDisease) {
    cureInfo = stock >= 1
      ? `Coût : 1 ingrédient (Stock : ${fmtNumber(stock)}) · Instantané`
      : "Coût : 1 ingrédient · Ingrédient manquant";
  }
  return [
    {
      name: "Rechercher des ingrédients",
      description: "Explorer les environs pour récolter des ingrédients alchimiques selon votre Chance et votre Savoir.",
      action: "work:alchemist:gather",
      extra: `Récolte estimée : +${fmtNumber(alchemistHarvest())} ingrédient(s) · Stock : ${fmtNumber(stock)}`
    },
    {
      name: "Remède contre la maladie (ingrédients)",
      description: "Utiliser 1 ingrédient pour soigner instantanément une maladie sans passer d'année.",
      action: "work:alchemist:cure:ingredients",
      instant: true,
      extra: cureInfo,
      disabled: !hasDisease || stock < 1
    },
    ...ALCHEMIST_POTIONS.map(potion => ({
      name: potion.name,
      description: `Préparer instantanément une ${potion.label} (${potion.effect}) à partir de ${potion.ingredients} ingrédients.`,
      action: `work:alchemist:potion:${potion.id}`,
      instant: true,
      maxTimes: maxPotions(potion, stock),
      extra: `Coût : ${potion.ingredients} ingrédients (Stock : ${fmtNumber(stock)}) · Instantané`,
      disabled: stock < potion.ingredients
    }))
  ];
}

const JOB_ACTIVITIES = {
  farmer: farmerActivities,
  merchant: merchantActivities,
  gambler: gamblerActivities,
  scholar: scholarActivities,
  blacksmith: blacksmithActivities,
  alchemist: alchemistActivities
};

/** Liste les actions de travail proposées au personnage selon son métier. */
export function availableWorkActivities() {
  const r = save.run;
  if (!r || !JOBS[r.jobId]) return [];
  return [baseWorkActivity(r), ...(JOB_ACTIVITIES[r.jobId]?.(r) || [])];
}
