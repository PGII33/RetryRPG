import { JOBS, ITEMS, MASTERY_DOMAINS, BASE_JOB_XP, GAMBLER_BETS } from "./game-data.js";
import { item } from "./catalog.js";
import { fmtGold } from "./format.js";
import { notify, warn } from "./feedback.js";
import { countBlacksmithMaterials, itemName, itemUpgradeLevel } from "./game-helpers.js";
import { save, addItem, grantRunItem, qty, removeItem } from "./state.js";
import { isShopRenewalAge } from "./stock.js";
import { estimatedWork, totals } from "./formulas.js";
import {
  ALCHEMIST_POTIONS, FORGE_MATERIALS, SCHOLAR_ARCHIVES, alchemistHarvest, blacksmithHarvest,
  forgeUpgradeCost, gamblerBetAmount, gamblerWinChance
} from "./jobs.js";
import { gainJobXp, gainMastery } from "./gains.js";
import { consumeAlchemistIngredients, refreshShop, spendGold } from "./economy.js";
import { completeAction } from "./lifecycle.js";

const JOB_PLURALS = {
  farmer: "fermiers",
  merchant: "marchands",
  gambler: "parieurs",
  scholar: "érudits",
  blacksmith: "forgerons",
  alchemist: "alchimistes"
};

function finishJobWork(text, gains = {}, { xpMultiplier = 1, instant = false } = {}) {
  save.run.workActions++;
  const jobXp = gainJobXp(BASE_JOB_XP * xpMultiplier);
  const xpSuffix = jobXp ? ` · +${jobXp} XP de métier` : "";
  return completeAction(`${text}${xpSuffix}.`, gains, !instant);
}

function summarizeNames(names) {
  const counts = new Map();
  names.forEach(name => counts.set(name, (counts.get(name) || 0) + 1));
  return [...counts].map(([name, count]) => `${name} * ${count}`).join(", ");
}

function basicWork(r) {
  const job = JOBS[r.jobId];
  const earnings = estimatedWork();
  r.gold += earnings;
  save.legacy.goldEarned += earnings;
  return finishJobWork(`Travail de ${job.name} : +${fmtGold(earnings, "or")}`, job.stat ? { [job.stat]: 0.2 } : {});
}

function bakeBread() {
  addItem("bread");
  return finishJobWork("Travail de Fermier : Pain produit et ajouté à l'inventaire", { constitution: 0.2 }, { xpMultiplier: 2 });
}

/** Tire des marchandises jusqu'à épuisement du budget, en privilégiant les objets de valeur. */
function rollTradeItems() {
  let budget = Math.floor(estimatedWork() + (totals().luck || 0));
  const eligible = ITEMS.filter(i => i.price > 0 && i.kind !== "special" && !i.craft_only);
  const gained = [];
  while (budget > 0) {
    const affordable = eligible.filter(i => i.price <= budget);
    if (!affordable.length) break;
    const maxPrice = Math.max(...affordable.map(i => i.price));
    const candidates = affordable.filter(i => i.price >= maxPrice * 0.65);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    gained.push(chosen);
    budget -= chosen.price;
  }
  return gained;
}

function tradeGoods() {
  const items = rollTradeItems();
  if (!items.length) {
    return finishJobWork("Commerce de Marchand : aucune marchandise abordable trouvée", { luck: 0.2 });
  }
  items.forEach(entry => grantRunItem(entry.id));
  const summary = summarizeNames(items.map(entry => itemName(entry.id)));
  const value = items.reduce((sum, entry) => sum + entry.price, 0);
  return finishJobWork(`Commerce de Marchand : ${summary} obtenu(s) (valeur d'achat : ${fmtGold(value)})`, { luck: 0.2 });
}

function restockShop(r) {
  if (isShopRenewalAge(r.age + 1)) return warn("Le commerce se renouvellera gratuitement dès l'an prochain.");
  refreshShop(false);
  return finishJobWork("Réassort de Marchand : tous les articles du commerce ont été renouvelés", { luck: 0.2 });
}

function placeBet(r, betId) {
  const cfg = GAMBLER_BETS[betId];
  if (!cfg) return warn("Type de pari inconnu.");
  const bet = gamblerBetAmount(r.gold || 0, cfg);
  if (bet <= 0 || (r.gold || 0) < bet) {
    return warn(`Vous n'avez pas assez d'or pour ce pari (${fmtGold(bet)} requis).`);
  }
  if (Math.random() < gamblerWinChance(cfg)) {
    const netGain = Math.round(bet * (cfg.multiplier - 1));
    r.gold += netGain;
    save.legacy.goldEarned += netGain;
    return finishJobWork(
      `${cfg.label} réussi ! Gain : +${fmtGold(netGain, "or")} (${fmtGold(Math.round(bet * cfg.multiplier))} au total)`,
      { luck: 0.2 },
      { xpMultiplier: cfg.multiplier }
    );
  }
  spendGold(bet);
  r.workActions++;
  return completeAction(`${cfg.label} perdu... Vous perdez ${fmtGold(bet, "or")}.`, { luck: 0.2 });
}

function gatherMaterials() {
  const found = Array.from({ length: blacksmithHarvest() }, () => (Math.random() < 0.25 ? "ember" : "ore"));
  found.forEach(id => grantRunItem(id));
  return finishJobWork(`Prospection de Forgeron : ${summarizeNames(found.map(id => item(id).name))} obtenu(s)`, { strength: 0.2 });
}

function consumeForgeMaterials(count) {
  let remaining = count;
  const consumed = [];
  FORGE_MATERIALS.forEach(material => {
    const used = Math.min(remaining, qty(material.id));
    if (used <= 0) return;
    removeItem(material.id, used);
    consumed.push(`${used} ${material.name}`);
    remaining -= used;
  });
  return consumed;
}

function upgradeEquipment(r, itemId) {
  const equipment = item(itemId);
  const owned = qty(itemId) > 0 || Object.values(r.equipment || {}).includes(itemId);
  if (equipment?.kind !== "equipment" || !owned) {
    return warn("Équipement introuvable ou non possédé.");
  }
  const lvl = itemUpgradeLevel(itemId);
  const cost = forgeUpgradeCost(lvl);
  if (countBlacksmithMaterials() < cost.materials) return warn(`Matériaux insuffisants (${cost.materials} requis).`);
  if ((r.gold || 0) < cost.gold) return warn(`Vous n'avez pas assez d'or (${fmtGold(cost.gold)} nécessaires).`);

  const consumed = consumeForgeMaterials(cost.materials);
  spendGold(cost.gold);
  save.legacy.itemUpgrades ||= {};
  save.legacy.itemUpgrades[itemId] = lvl + 1;
  return finishJobWork(
    `Forge : ${equipment.name} amélioré en ${itemName(itemId)} (-${fmtGold(cost.gold, "or")}, -${consumed.join(", ")})`,
    { strength: 0.25 },
    { instant: true }
  );
}

function readArchive(r, archiveId) {
  const archive = SCHOLAR_ARCHIVES.find(entry => entry.id === archiveId);
  if (!archive) return warn("Archive inconnue.");
  const { cost, techId, title, restoreHp = 0, restoreMana = 0 } = archive;
  if ((r.gold || 0) < cost) return warn(`Vous n'avez pas assez d'or (${fmtGold(cost)} nécessaires).`);
  spendGold(cost);
  if (restoreHp > 0) r.hp = Math.min(r.maxHp, r.hp + restoreHp);
  if (restoreMana > 0) r.mana = Math.min(totals().maxMana, r.mana + restoreMana);
  const gained = gainMastery("techniqueMastery", techId, 2);
  return finishJobWork(
    `${title} : -${fmtGold(cost, "or")} · +${gained} XP en ${MASTERY_DOMAINS[techId]?.label || techId}`,
    { knowledge: 0.25, magic: 0.2 },
    { instant: true }
  );
}

function gatherIngredients() {
  const pool = ITEMS.filter(i => i.kind === "ingredient");
  const found = Array.from({ length: alchemistHarvest() }, () => pool[Math.floor(Math.random() * pool.length)]);
  found.forEach(entry => grantRunItem(entry.id));
  return finishJobWork(`Recherche d'ingrédients : ${summarizeNames(found.map(entry => entry.name))} récolté(s)`, { knowledge: 0.2, luck: 0.1 });
}

function brewCure(r) {
  if (!r.diseases.length) return warn("Vous ne souffrez d'aucune maladie à soigner.");
  const [ingredient] = consumeAlchemistIngredients(1);
  if (!ingredient) return warn("Aucun ingrédient disponible pour préparer le remède (1 requis).");
  const cured = r.diseases.shift();
  notify(`Remède efficace : ${cured.name} est guérie !`, "success");
  return finishJobWork(`Remède alchimique (ingrédients) : ${cured.name} guérie instantanément (-1 ${ingredient})`, { knowledge: 0.2 }, { instant: true });
}

function brewPotion(r, potionId) {
  const potion = ALCHEMIST_POTIONS.find(entry => entry.id === potionId);
  if (!potion) return warn("Élixir inconnu.");
  if (!consumeAlchemistIngredients(potion.ingredients).length) {
    return warn(`Ingrédients insuffisants (${potion.ingredients} ingrédients requis).`);
  }
  addItem(potion.itemId);
  return finishJobWork(
    `Alchimie : ${potion.label} préparée instantanément (-${potion.ingredients} ingrédients · ${potion.effect})`,
    { knowledge: 0.2 },
    { instant: true }
  );
}

/** Actions de travail : `[préfixe ou identifiant exact, métier requis, exécution(run, argument)]`. */
const WORK_ACTIONS = [
  ["work:bread", "farmer", bakeBread],
  ["work:merchant:items", "merchant", tradeGoods],
  ["work:merchant:restock", "merchant", restockShop],
  ["work:gambler:", "gambler", placeBet],
  ["work:blacksmith:gather", "blacksmith", gatherMaterials],
  ["work:blacksmith:upgrade:", "blacksmith", upgradeEquipment],
  ["work:scholar:", "scholar", readArchive],
  ["work:alchemist:gather", "alchemist", gatherIngredients],
  ["work:alchemist:cure:ingredients", "alchemist", brewCure],
  ["work:alchemist:potion:", "alchemist", brewPotion]
];

/** Exécute une action `work` ou `work:<métier>:…`. */
export function performWork(r, actionId) {
  if (actionId === "work") return basicWork(r);
  const entry = WORK_ACTIONS.find(([key]) => (key.endsWith(":") ? actionId.startsWith(key) : actionId === key));
  if (!entry) return;
  const [key, jobId, execute] = entry;
  if (r.jobId !== jobId) return warn(`Cette activité est réservée aux ${JOB_PLURALS[jobId]}.`);
  return execute(r, actionId.slice(key.length));
}
