import { GAME_CONFIG, ELEMENTS, CLASSES, SLOTS, COMPANIONS, ELEMENTALS } from "./game-data.js";
import { companionById, item } from "./catalog.js";
import { esc, fmtBonuses, fmtGold, fmtNumber, statName } from "./format.js";
import { itemBonuses, itemName } from "./game-helpers.js";
import { save, qty } from "./state.js";
import { totals } from "./formulas.js";
import { elementalStats } from "./progression.js";
import { canUseClassItem } from "./activities.js";

function formatItemPrerequisites(itemEntry) {
  const entries = Object.entries(itemEntry?.req || {});
  if (!entries.length) {
    return { text: "aucun", missingCount: 0 };
  }
  const currentTotals = totals();
  let missingCount = 0;
  const parts = entries.map(([statId, requiredVal]) => {
    const label = `${statName(statId)} ${fmtNumber(requiredVal)}`;
    const isMet = (currentTotals[statId] || 0) >= requiredVal;
    if (!isMet) {
      missingCount += 1;
      return `<span class="danger">${label}</span>`;
    }
    return label;
  });
  return { text: parts.join(", "), missingCount };
}

export function marketMarkup() {
  const r = save.run;
  const unlocked = r.unlockedCompanions || [];
  const offeredCompanions = (r.companionShopStock || [])
    .filter(id => !unlocked.includes(id))
    .slice(0, GAME_CONFIG.COMPANION_SHOP_SLOTS)
    .map(id => companionById(id))
    .filter(Boolean);

  const companionRefreshYears = GAME_CONFIG.COMPANION_SHOP_REFRESH_YEARS;
  const companionRefreshLabel = r.age % companionRefreshYears === 0
    ? "à présent"
    : `dans ${companionRefreshYears - (r.age % companionRefreshYears)} an(s)`;

  const contractsMarkup = offeredCompanions.length
    ? offeredCompanions.map(c => {
        const cantAfford = (r.gold || 0) < c.unlockCost;
        return `<article class="item-card">
          <header><strong>${esc(c.name)}</strong><span class="price">${fmtGold(c.unlockCost, "or")}</span></header>
          <small class="muted">${esc(c.role)} · PV ${c.maxHp} · Mana ${c.maxMana} · Vit. ${c.speed} · Déf. ${c.defense}</small>
          <p class="muted">${esc(c.description)}</p>
          <small class="muted">Coût par combat : <b>${fmtGold(c.combatCost)}</b></small>
          <button class="mini-button" data-buy-companion="${c.id}" ${cantAfford ? "disabled" : ""}>Recruter (${fmtGold(c.unlockCost, "or")})</button>
        </article>`;
      }).join("")
    : `<p class="empty">${
        unlocked.length >= COMPANIONS.length
          ? "Tous les mercenaires ont déjà été recrutés pour cette vie."
          : "Aucun autre mercenaire disponible avant le prochain renouvellement."
      }</p>`;

  const unlockedElementals = r.unlockedElementals || [];
  const availableElementals = ELEMENTALS.filter(e => !unlockedElementals.includes(e.id));
  const elementalsMarkup = availableElementals.length
    ? availableElementals.map(e => {
        const st = elementalStats(e, r);
        const notEnoughMana = (r.mana || 0) < st.unlockManaCost;
        const disabled = !st.unlockedReq || notEnoughMana;
        const btnLabel = !st.unlockedReq
          ? `Affinité ${ELEMENTS[e.element]} niv. ${e.reqLevel} requise`
          : `Invoquer (${fmtNumber(st.unlockManaCost)} mana)`;

        return `<article class="item-card">
          <header><strong>${esc(e.name)}</strong><span class="price">${fmtNumber(st.unlockManaCost)} mana</span></header>
          <small class="muted">${esc(e.role)} · ${esc(st.affinityLabel)} (niv. ${st.affinityLevel}) · PV ${fmtNumber(st.maxHp)} · Mana ${fmtNumber(st.maxMana)} · Puiss. mag. ${fmtNumber(st.magicPower)} · Vit. ${fmtNumber(st.speed)} · Déf. ${fmtNumber(st.defense)}</small>
          <p class="muted">${esc(e.description)}</p>
          <small class="muted">Coût par combat : <b>${fmtNumber(st.combatManaCost)} mana</b> (évolue avec l'affinité ${ELEMENTS[e.element]})</small>
          <button class="mini-button" data-unlock-elemental="${e.id}" ${disabled ? "disabled" : ""}>${btnLabel}</button>
        </article>`;
      }).join("")
    : '<p class="empty">Tous les élémentaires sont déjà liés pour cette vie.</p>';

  const stock = (r.shopStock || []).map(entry =>
    typeof entry === "string" ? { id: entry, sold: false } : entry
  );
  const visibleStockMarkup = stock
    .map((entry, index) => (entry.sold ? "" : marketCard(entry, index)))
    .join("");

  const shopRefreshYears = GAME_CONFIG.SHOP_REFRESH_YEARS;
  const shopRefreshLabel = r.age % shopRefreshYears === 0
    ? "à présent"
    : `dans ${shopRefreshYears - (r.age % shopRefreshYears)} an(s)`;

  return `<div class="panel"><h2>Commerce</h2><p class="muted">Or en poche : <b>${fmtGold(r.gold || 0)}</b> · Stock actuel · renouvellement ${shopRefreshLabel}. Chaque article est limité à 1 achat par renouvellement.</p><div class="item-grid">${visibleStockMarkup || '<p class="empty">Tous les articles disponibles ont été achetés.</p>'}</div></div><div class="panel"><h2>Contrats de mercenaires</h2><p class="muted">Engagez un mercenaire pour toute la vie en cours. Il prélève ensuite un salaire en or à chaque combat. Renouvellement ${companionRefreshLabel} (${GAME_CONFIG.COMPANION_SHOP_SLOTS} max).</p><div class="item-grid">${contractsMarkup}</div></div><div class="panel"><h2>Invocations élémentaires</h2><p class="muted">Mana actuel : <b>${fmtNumber(Math.floor(r.mana || 0))} / ${fmtNumber(Math.ceil(totals().maxMana || 0))}</b> · Débloquez un élémentaire dès le rang Apprenti (niv. 1) dans son affinité. Vous le conservez toute la vie ; sa puissance et son coût en mana par combat augmentent avec votre niveau d'affinité.</p><div class="item-grid">${elementalsMarkup}</div></div>`;
}

export function marketCard(entry, index = 0) {
  const isSlot = entry && typeof entry === "object" && "id" in entry && !("kind" in entry);
  const itemId = typeof entry === "string" ? entry : entry?.id;
  const sold = isSlot ? Boolean(entry.sold) : false;
  if (sold) return "";

  const i = itemId ? item(itemId) : entry;
  if (!i) return "";

  const owned = qty(i.id);
  const isEquip = i.kind === "equipment";
  const slotName = isEquip ? (SLOTS[i.slot] || i.slot) : "";
  const kindDesc = isEquip ? `Équipement · ${slotName}` : i.kind === "consumable" ? i.description : (i.description || "Objet spécial");
  const statsBonus = isEquip && i.bonus ? `<p class="item-stats"><b>${fmtBonuses(itemBonuses(i))}</b></p>` : "";
  const prereqs = isEquip ? formatItemPrerequisites(i) : null;
  const equipDetails = isEquip ? `<small class="muted">Emplacement : ${slotName} · Prérequis : ${prereqs.text}</small>` : "";
  const descInfo = isEquip && i.description ? `<p class="muted">${i.description}</p>` : "";
  const disabled = save.run.gold < i.price;

  return `<article class="item-card"><header><strong>${itemName(i.id)}</strong><span class="price">${fmtGold(i.price, "or")}</span></header><small class="muted">${i.rarity} · ${kindDesc}</small>${equipDetails}${statsBonus}${descInfo}<small class="muted">Possédé : ${fmtNumber(owned)} · Revente : ${fmtGold(i.sell, "or")}</small><button class="mini-button" data-buy="${index}" ${disabled ? "disabled" : ""}>Acheter</button></article>`;
}

function equipmentSlotMarkup(slot, name) {
  const equipped = item(save.run.equipment[slot]);
  if (!equipped) {
    return `<article class="item-card is-empty"><header><strong>${name}</strong></header><p>Aucun objet équipé</p></article>`;
  }
  return `<article class="item-card"><header><strong>${name}</strong><span class="tag">Équipé</span></header><p><b>${itemName(equipped.id)}</b><br>${fmtBonuses(itemBonuses(equipped))}</p><button class="secondary-button mini-button" type="button" data-equip="${equipped.id}">Retirer</button></article>`;
}

export function equipmentMarkup() {
  const slots = Object.entries(SLOTS).map(([slot, name]) => equipmentSlotMarkup(slot, name)).join("");
  return `<div class="panel"><h2>Équipement</h2><p class="muted">Les prérequis sont exclusivement statistiques. Les bonus sont recalculés immédiatement.</p><div class="item-grid slot-grid">${slots}</div></div>`;
}

const INVENTORY_GROUPS = [
  ["Équipements", ["equipment"]],
  ["Consommables", ["consumable"]],
  ["Objets spéciaux et de valeur", ["special", "valuable"]],
  ["Matériaux et ingrédients", ["material", "ingredient", "produce"]]
];

export function inventoryMarkup() {
  const owned = Object.keys(save.run.inventory).map(item).filter(Boolean);
  const groups = INVENTORY_GROUPS.map(([title, kinds]) => {
    const entries = owned.filter(entry => kinds.includes(entry.kind));
    if (!entries.length) return "";
    return `<section class="category"><h3>${title}</h3><div class="item-grid">${entries.map(entry => inventoryCard(entry, qty(entry.id))).join("")}</div></section>`;
  }).join("");
  return `<div class="panel"><h2>Inventaire</h2>${groups || '<p class="empty">Inventaire vide.</p>'}</div>`;
}

export function inventoryCard(i, count) {
  if (!i) return "";
  const equipped = Object.values(save.run.equipment).includes(i.id);
  const isEquip = i.kind === "equipment";
  const prereqs = isEquip ? formatItemPrerequisites(i) : { text: "aucun", missingCount: 0 };
  const slotName = isEquip ? (SLOTS[i.slot] || i.slot) : "";
  const targetClass = i.classUnlock ? CLASSES[i.classUnlock] : null;
  const alreadyTargetClass = Boolean(targetClass && save.run.classId === i.classUnlock);
  const canUseUnlock = i.classUnlock ? canUseClassItem(i) : true;
  const classAction = targetClass
    ? alreadyTargetClass
      ? `<button class="mini-button" disabled title="Vous êtes déjà ${targetClass.name} actuellement.">Déjà ${targetClass.name} (classe actuelle)</button>`
      : canUseUnlock
        ? `<button class="mini-button" data-use="${i.id}">Évoluer vers ${targetClass.name}</button>`
        : ""
    : "";
  const kindNames = {
    consumable: "Consommable",
    material: "Matériau",
    ingredient: "Ingrédient",
    produce: "Produit de la ferme",
    valuable: "Objet de valeur",
    special: "Spécial"
  };
  const kindLabel = isEquip ? `Équipement (${slotName})` : (kindNames[i.kind] || i.kind);
  const statsBonus = i.bonus ? `<p class="item-stats"><b>${fmtBonuses(itemBonuses(i))}</b></p>` : "";
  const desc = i.description ? `<p class="muted">${i.description}</p>` : "";
  const equipDetails = isEquip ? `<small class="muted">Emplacement : ${slotName} · Prérequis : ${prereqs.text}</small>` : "";
  const isDestinyCoin = i.id === "destiny-coin";
  const canUseDestinyCoin = isDestinyCoin && save.run.classId === "luckyman";
  const useButton = isDestinyCoin
    ? `<button class="mini-button" data-use="${i.id}" ${canUseDestinyCoin ? "" : "disabled"}>${canUseDestinyCoin ? "Utiliser" : "Prérequis : Fortuneur"}</button>`
    : (i.kind === "consumable" || i.classUnlock)
      ? `<button class="mini-button" data-use="${i.id}" ${alreadyTargetClass || !canUseUnlock ? "disabled" : ""}>${alreadyTargetClass ? `Déjà ${targetClass.name}` : canUseUnlock ? "Utiliser" : `Prérequis : ${CLASSES[targetClass?.parent]?.name || "classe requise"}`}</button>`
      : "";

  const sellMultiplier = save.run.jobId === "merchant" ? 1.1 : 1;
  const unitSell = +(i.sell * sellMultiplier).toFixed(2);
  const totalSell = +(i.sell * count * sellMultiplier).toFixed(2);
  const surplusCount = count - 1;
  const surplusSell = +(i.sell * surplusCount * sellMultiplier).toFixed(2);

  const sellActions = count > 1
    ? `<div class="inline-actions">
        <button class="secondary-button" data-sell="${i.id}" data-sell-qty="1">Vendre 1 (${fmtGold(unitSell, "or")})</button>
        ${equipped && surplusCount > 1 ? `<button class="secondary-button" data-sell="${i.id}" data-sell-qty="${surplusCount}" title="Vendre les doublons en gardant l'exemplaire équipé">Garder 1 (${fmtGold(surplusSell, "or")})</button>` : ""}
        <button class="secondary-button" data-sell="${i.id}" data-sell-qty="all">Tout vendre (${fmtGold(totalSell, "or")})</button>
      </div>`
    : `<button class="secondary-button" data-sell="${i.id}">Vendre (${fmtGold(unitSell, "or")})</button>`;

  return `<article class="item-card"><header><strong>${itemName(i.id)}</strong><span class="tag">x${fmtNumber(count)}</span></header><small class="muted">${i.rarity} · ${kindLabel} · ${fmtGold(unitSell, "or")} à la vente</small>${statsBonus}${desc}${equipDetails}${isEquip ? `<button class="mini-button" data-equip="${i.id}" ${prereqs.missingCount ? "disabled" : ""}>${equipped ? "Déséquiper" : "Équiper"}</button> ${classAction}` : useButton}${sellActions}</article>`;
}

export function equipmentInventoryMarkup() {
  return `${equipmentMarkup()}${inventoryMarkup()}`;
}
