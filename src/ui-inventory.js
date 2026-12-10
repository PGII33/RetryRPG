import { CLASSES, SLOTS, COMPANIONS } from "./game-data.js";
import { esc, fmtBonuses, fmtNumber, item, itemName, itemBonuses, statName } from "./game-helpers.js";
import { save, qty } from "./state.js";
import { totals } from "./formulas.js";
import { canUseClassItem } from "./activities.js";

export function marketMarkup() {
  const r = save.run;
  const unlocked = r.unlockedCompanions || [];
  const contracts = COMPANIONS.map(c => {
    const hired = unlocked.includes(c.id);
    const cantAfford = (r.gold || 0) < c.unlockCost;
    return `<article class="item-card">
      <header><strong>${esc(c.name)}</strong><span class="price">${fmtNumber(c.unlockCost)} or</span></header>
      <small class="muted">${esc(c.role)} · PV ${c.maxHp} · Mana ${c.maxMana} · Vit. ${c.speed} · Déf. ${c.defense}</small>
      <p class="muted">${esc(c.description)}</p>
      <small class="muted">Coût par combat : <b>${fmtNumber(c.combatCost)} po</b></small>
      <button class="mini-button" data-buy-companion="${c.id}" ${hired || cantAfford ? "disabled" : ""}>${hired ? "Engagé pour la vie" : `Recruter (${c.unlockCost} or)`}</button>
    </article>`;
  }).join("");
  return `<div class="panel"><h2>Commerce</h2><p class="muted">Or en poche : <b>${fmtNumber(r.gold || 0)} po</b> · Stock actuel · renouvellement à ${r.age % 5 === 0 ? "présent" : `${5 - r.age % 5} an(s)`}. Les quantités sont cumulables.</p><div class="item-grid">${r.shopStock.map(id => marketCard(item(id))).join("")}</div></div><div class="panel"><h2>Contrats de mercenaires</h2><p class="muted">Engagez un mercenaire pour toute la vie en cours. Il prélève ensuite un salaire en or à chaque combat.</p><div class="item-grid">${contracts}</div></div>`;
}

export function marketCard(i) {
  if (!i) return "";
  const owned = qty(i.id);
  const isEquip = i.kind === "equipment";
  const slotName = isEquip ? (SLOTS[i.slot] || i.slot) : "";
  const kindDesc = isEquip ? `Équipement · ${slotName}` : i.kind === "consumable" ? i.description : (i.description || "Objet spécial");
  const statsBonus = isEquip && i.bonus ? `<p class="item-stats"><b>${fmtBonuses(itemBonuses(i))}</b></p>` : "";
  const equipDetails = isEquip ? `<small class="muted">Emplacement : ${slotName}</small>` : "";
  const descInfo = isEquip && i.description ? `<p class="muted">${i.description}</p>` : "";
  return `<article class="item-card"><header><strong>${itemName(i.id)}</strong><span class="price">${i.price} or</span></header><small class="muted">${i.rarity} · ${kindDesc}</small>${equipDetails}${statsBonus}${descInfo}<small class="muted">Possédé : ${owned} · Revente : ${i.sell} or</small><button class="mini-button" data-buy="${i.id}" ${save.run.gold < i.price ? "disabled" : ""}>Acheter</button></article>`;
}

export function inventoryMarkup() {
  const ids = Object.keys(save.run.inventory);
  return `<div class="panel"><h2>Inventaire</h2><p class="muted">Or en poche : <b>${fmtNumber(save.run.gold || 0)} po</b> · Équipements et objets de valeur peuvent être possédés en plusieurs exemplaires. Les consommables sont utilisés selon leur quantité.</p><div class="item-grid">${ids.length ? ids.map(id => inventoryCard(item(id), qty(id))).join("") : '<p class="empty">Inventaire vide.</p>'}</div></div>`;
}

export function inventoryCard(i, count) {
  if (!i) return "";
  const equipped = Object.values(save.run.equipment).includes(i.id);
  const req = Object.entries(i.req || {}).filter(([k, v]) => totals()[k] < v).map(([k, v]) => `${statName(k)} ${v}`);
  const isEquip = i.kind === "equipment";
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
  const kindNames = { consumable: "Consommable", material: "Matériau", ingredient: "Ingrédient", valuable: "Objet de valeur", special: "Spécial" };
  const kindLabel = isEquip ? `Équipement (${slotName})` : (kindNames[i.kind] || i.kind);
  const statsBonus = i.bonus ? `<p class="item-stats"><b>${fmtBonuses(itemBonuses(i))}</b></p>` : "";
  const desc = i.description ? `<p class="muted">${i.description}</p>` : "";
  const equipDetails = isEquip ? `<small class="muted">Emplacement : ${slotName} · Prérequis : ${req.join(", ") || "aucun"}</small>` : "";

  return `<article class="item-card"><header><strong>${itemName(i.id)}</strong><span class="tag">x${count}</span></header><small class="muted">${i.rarity} · ${kindLabel} · ${i.sell} or à la vente</small>${statsBonus}${desc}${equipDetails}${isEquip ? `<button class="mini-button" data-equip="${i.id}" ${req.length ? "disabled" : ""}>${equipped ? "Déséquiper" : "Équiper"}</button> ${classAction}` : i.kind === "consumable" || i.classUnlock ? `<button class="mini-button" data-use="${i.id}" ${alreadyTargetClass || !canUseUnlock ? "disabled" : ""}>${alreadyTargetClass ? `Déjà ${targetClass.name}` : canUseUnlock ? "Utiliser" : `Prérequis : ${CLASSES[targetClass?.parent]?.name || "classe requise"}`}</button>` : ""}<button class="secondary-button" data-sell="${i.id}">Vendre (${i.sell} or)</button></article>`;
}

export function equipmentMarkup() {
  return `<div class="panel"><h2>Équipement · 9 emplacements</h2><p class="muted">Les prérequis sont exclusivement statistiques. Les bonus sont recalculés immédiatement.</p><div class="item-grid">${Object.entries(SLOTS).map(([slot, name]) => {
    const id = save.run.equipment[slot];
    const i = item(id);
    return `<article class="item-card"><header><strong>${name}</strong>${i ? '<span class="tag">Équipé</span>' : ""}</header><small class="muted">Emplacement : ${name}</small><p>${i ? `<b>${itemName(i.id)}</b><br>${fmtBonuses(itemBonuses(i))}` : "Aucun objet équipé"}</p>${i ? `<button class="mini-button" data-equip="${i.id}">Retirer</button>` : ""}</article>`;
  }).join("")}</div></div>`;
}

export function equipmentInventoryMarkup() {
  return `${equipmentMarkup()}${inventoryMarkup()}`;
}