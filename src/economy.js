import { GAME_CONFIG, ELEMENTS, CLASSES, ITEMS, COMPANIONS } from "./game-data.js";
import { companionById, elementalById, item } from "./catalog.js";
import { fmtGold, statName } from "./format.js";
import { warn } from "./feedback.js";
import { countAlchemistIngredients, itemName } from "./game-helpers.js";
import { save, combat, persist, runState, qty, removeItem, grantRunItem } from "./state.js";
import { eligibleShopItems, normalizeShopStock, rollCompanionShopStock, rollShopStock } from "./stock.js";
import { totals } from "./formulas.js";
import { elementalStats, scaledAllyCost } from "./progression.js";
import { canEquipItem, canUseClassItem } from "./activities.js";
import { gainStat, log, unlockChecks } from "./gains.js";
import { chooseClass } from "./character.js";
import { renderGame } from "./render.js";

export { eligibleShopItems };

export function spendGold(amount) {
  if (!save.run || amount <= 0) return;
  save.run.gold = Math.max(0, (save.run.gold || 0) - amount);
  save.run.goldSpent = (save.run.goldSpent || 0) + amount;
}

export function shopItemCount() {
  return GAME_CONFIG.BASE_SHOP_SLOTS + (save.run.discoveredZones?.length || 0);
}

export function refreshShop(notifyPlayer = true) {
  if (!save.run) return;
  save.run.shopStock = rollShopStock(shopItemCount());
  if (notifyPlayer) log("Le commerce se renouvelle pour les cinq prochaines années.");
}

export function addShopItem(count = 1) {
  if (!save.run || count <= 0) return;
  save.run.shopStock = normalizeShopStock(save.run.shopStock, 0);
  save.run.shopStock.push(...rollShopStock(count));
}

/** Marque une zone comme découverte et enrichit le commerce lors de la première visite. */
export function discoverZone(zone, run = save.run) {
  if (run.discoveredZones.includes(zone.id)) return;
  run.discoveredZones.push(zone.id);
  save.legacy.discoveries = [...new Set([...(save.legacy.discoveries || []), zone.id])];
  addShopItem(1);
}

export function buy(slotOrId) {
  if (combat || !save.run) return;
  save.run.shopStock = normalizeShopStock(save.run.shopStock, 0);

  const isIndex =
    typeof slotOrId === "number" ||
    (typeof slotOrId === "string" && /^\d+$/.test(slotOrId));
  const slotIndex = isIndex
    ? Number(slotOrId)
    : save.run.shopStock.findIndex(entry => entry.id === slotOrId && !entry.sold);

  const slot = save.run.shopStock[slotIndex];
  if (!slot || slot.sold) return;

  const i = item(slot.id);
  if (!i || save.run.gold < i.price) return;

  spendGold(i.price);
  grantRunItem(slot.id, 1, { countAsFound: false });
  slot.sold = true;
  log(`Achat : ${itemName(slot.id)} x1.`);
  persist();
  renderGame();
}

/** Achète un équipement du stock et le porte aussitôt. */
export function buyAndEquip(slotIndex) {
  const slot = Number(slotIndex);
  const equipment = item(save.run?.shopStock?.[slot]?.id);
  if (!equipment || !canEquipItem(equipment)) return warn("Prérequis statistiques non atteint.");
  buy(slot);
  if (save.run.shopStock[slot].sold && save.run.equipment[equipment.slot] !== equipment.id) equip(equipment.id);
}

export function eligibleShopCompanions(run = save.run) {
  const unlocked = run?.unlockedCompanions || [];
  return COMPANIONS.filter(c => !unlocked.includes(c.id));
}

export function refreshCompanionShop(notifyPlayer = true) {
  if (!save.run) return;
  save.run.companionShopStock = rollCompanionShopStock(save.run.unlockedCompanions || []);
  if (notifyPlayer) {
    log(
      save.run.companionShopStock.length
        ? "Les contrats de mercenaires se renouvellent pour les dix prochaines années."
        : "Aucun nouveau mercenaire n'est disponible pour le moment."
    );
  }
}

export function buyCompanion(id) {
  if (combat) return warn("Impossible d'engager un mercenaire pendant un combat.");
  const r = runState();
  const comp = companionById(id);
  if (!r || !comp) return;
  r.unlockedCompanions ||= [];
  if (r.unlockedCompanions.includes(id)) {
    return warn(`${comp.name} est déjà engagé pour cette vie.`);
  }
  if (Array.isArray(r.companionShopStock) && !r.companionShopStock.includes(id)) {
    return warn(`${comp.name} n'est pas proposé actuellement.`);
  }
  if ((r.gold || 0) < comp.unlockCost) {
    return warn(`Or insuffisant (${fmtGold(comp.unlockCost)} requis).`);
  }
  spendGold(comp.unlockCost);
  r.unlockedCompanions.push(id);
  if (Array.isArray(r.companionShopStock)) {
    r.companionShopStock = r.companionShopStock.filter(cid => cid !== id);
  }
  log(`Contrat signé : ${comp.name} rejoint vos alliés (-${fmtGold(comp.unlockCost, "or")}, ${fmtGold(scaledAllyCost(comp.combatCost, r))}/combat).`);
  persist();
  renderGame();
}

export function unlockElemental(id) {
  if (combat) return warn("Impossible d'invoquer un élémentaire pendant un combat.");
  const r = runState();
  const elem = elementalById(id);
  if (!r || !elem) return;

  r.unlockedElementals ||= [];
  if (r.unlockedElementals.includes(id)) {
    return warn(`${elem.name} est déjà lié pour cette vie.`);
  }

  const stats = elementalStats(elem, r);
  if (!stats.unlockedReq) {
    return warn(`Niveau Apprenti requis en affinité ${ELEMENTS[elem.element]}.`);
  }
  if ((r.mana || 0) < stats.unlockManaCost) {
    return warn(`Mana insuffisant (${stats.unlockManaCost} mana requis).`);
  }

  r.mana = Math.max(0, (r.mana || 0) - stats.unlockManaCost);
  r.unlockedElementals.push(id);
  log(`Invocation liée : ${elem.name} rejoint vos alliés (-${stats.unlockManaCost} mana, ${stats.combatManaCost} mana/combat).`);
  persist();
  renderGame();
}

export function sell(id, amount = 1) {
  if (combat || !save.run) return;
  const i = item(id);
  const available = qty(id);
  if (!i || !available) return;

  const requested = amount === "all" ? available : Math.floor(Number(amount));
  if (!Number.isFinite(requested) || requested <= 0) return;

  const soldCount = Math.min(available, requested);
  const multiplier = save.run.jobId === "merchant" ? 1.1 : 1;
  const earnedGold = +(i.sell * soldCount * multiplier).toFixed(2);

  removeItem(id, soldCount);
  save.run.gold += earnedGold;
  log(`Vente : ${itemName(id)} x${soldCount} (+${fmtGold(earnedGold, "or")}).`);
  persist();
  renderGame();
}

export function useItem(id) {
  if (combat) return warn("Impossible d'utiliser des objets pendant un combat.");
  const i = item(id);
  if (!i || !qty(id)) return;
  const r = save.run;
  if (i.id === "destiny-coin") {
    if (r.classId !== "luckyman") {
      return warn("Cette pièce ne peut être lancée que par un Fortuneur.");
    }
    removeItem(id);
    const isHeads = Math.random() < 0.5;
    const targetId = isHeads ? "fortuneOracle" : "chaosHarlequin";
    log(isHeads
      ? "Lancer de la Pièce du Destin : PILE ! La fortune vous sourit."
      : "Lancer de la Pièce du Destin : FACE ! Le chaos s'empare de votre destin.");
    if (!save.legacy.unlockedClasses.includes(targetId)) {
      save.legacy.unlockedClasses.push(targetId);
    }
    chooseClass(targetId, true);
    return;
  }
  const targetClassId = i.classUnlock || i.classWeapon;
  if (targetClassId) {
    const target = CLASSES[targetClassId];
    if (!canUseClassItem(i)) {
      return warn(`Cette évolution nécessite la classe ${target?.parent ? CLASSES[target.parent].name : target?.name || "associée"}.`);
    }
    removeItem(id);
    if (targetClassId === "primordial") save.legacy.primalHeart = true;
    unlockChecks();
    if (!save.legacy.unlockedClasses.includes(targetClassId)) save.legacy.unlockedClasses.push(targetClassId);
    chooseClass(targetClassId, true);
    renderGame();
    return;
  }
  removeItem(id);
  if (i.effect?.hp) r.hp = Math.min(r.maxHp, r.hp + i.effect.hp);
  if (i.effect?.mana) r.mana = Math.min(totals().maxMana, r.mana + i.effect.mana);
  if (i.effect?.stat) {
    gainStat(i.effect.stat, i.effect.amount);
    log(`Utilisation : ${i.name} · +${i.effect.amount} ${statName(i.effect.stat)}.`);
  } else {
    log(`Utilisation : ${i.name}.`);
  }
  if (i.id === "health-potion" && r.diseases.length && Math.random() < 0.2) r.diseases.shift();
  persist();
  renderGame();
}

export function equip(id) {
  if (combat) return;
  const i = item(id);
  if (!i || i.kind !== "equipment") return;
  if (!canEquipItem(i)) return warn("Prérequis statistiques non atteint.");
  const old = save.run.equipment[i.slot];
  if (old === id) delete save.run.equipment[i.slot];
  else save.run.equipment[i.slot] = id;
  log(`${old === id ? "Retrait" : "Équipement"} : ${itemName(id)}.`);
  persist();
  renderGame();
}

export function consumeAlchemistIngredients(count) {
  if (countAlchemistIngredients() < count) return [];
  let remaining = count;
  const consumed = [];

  for (const it of ITEMS.filter(i => i.kind === "ingredient")) {
    while (remaining > 0 && qty(it.id) > 0) {
      removeItem(it.id);
      consumed.push(it.name);
      remaining--;
    }
  }
  return consumed;
}
