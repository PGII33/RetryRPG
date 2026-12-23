import { CLASSES, GAME_CONFIG, SLOTS } from "./game-data.js";
import { item } from "./catalog.js";
import { esc, fmtBonuses, fmtGold, fmtNumber, statName } from "./format.js";
import { itemBonuses, itemName } from "./game-helpers.js";
import { save, qty } from "./state.js";
import { totals } from "./formulas.js";
import { canUseClassItem } from "./activities.js";
import { uiState } from "./ui-state.js";

const KIND_NAMES = {
  consumable: "Consommable",
  equipment: "Équipement",
  special: "Spécial",
  valuable: "Objet de valeur",
  material: "Matériau",
  ingredient: "Ingrédient",
  produce: "Produit de la ferme"
};
const KIND_ORDER = Object.keys(KIND_NAMES);

/** Prérequis non remplis d'un équipement, par exemple « Force 7 ». */
function missingRequirements(entry) {
  const current = totals();
  return Object.entries(entry.req || {})
    .filter(([statId, value]) => (current[statId] || 0) < value)
    .map(([statId, value]) => `${statName(statId)} ${fmtNumber(value)}`)
    .join(", ");
}

const requirementText = entry => `Prérequis : ${Object.entries(entry.req || {}).map(([id, value]) => `${statName(id)} ${fmtNumber(value)}`).join(", ") || "aucun"}`;

const effectText = entry => (entry.bonus ? fmtBonuses(itemBonuses(entry)) : entry.description || "");
const isWorn = id => Object.values(save.run.equipment).includes(id);

function classItemButton(entry) {
  if (entry.id === "destiny-coin") {
    const usable = save.run.classId === "luckyman";
    return `<button type="button" class="mini" data-use="${entry.id}"${usable ? "" : " disabled"}>${usable ? "Utiliser" : "Prérequis : Fortuneur"}</button>`;
  }
  const target = CLASSES[entry.classUnlock];
  if (save.run.classId === entry.classUnlock) return `<button type="button" class="mini" disabled>Déjà ${target.name}</button>`;
  return canUseClassItem(entry)
    ? `<button type="button" class="mini strong" data-use="${entry.id}">Évoluer vers ${target.name}</button>`
    : `<button type="button" class="mini" data-use="${entry.id}" disabled>Prérequis : ${CLASSES[target.parent]?.name || "classe requise"}</button>`;
}

function useButton(entry) {
  if (entry.kind === "equipment") {
    const missing = missingRequirements(entry);
    return `<button type="button" class="mini" data-equip="${entry.id}"${missing ? ` disabled title="Prérequis : ${missing}"` : ""}>${isWorn(entry.id) ? "Déséquiper" : "Équiper"}</button>`;
  }
  if (entry.classUnlock || entry.id === "destiny-coin") return classItemButton(entry);
  return entry.kind === "consumable" ? `<button type="button" class="mini" data-use="${entry.id}">Utiliser</button>` : "";
}

function sellButtons(entry, count) {
  const multiplier = save.run.jobId === "merchant" ? 1.1 : 1;
  const price = amount => fmtGold(+(entry.sell * amount * multiplier).toFixed(2));
  const button = (amount, label, title) =>
    `<button type="button" class="mini" data-sell="${entry.id}" data-sell-qty="${amount}" title="${title}">${label}</button>`;
  if (count === 1) return button(1, `+${price(1)}`, "Vendre");
  const spare = isWorn(entry.id) && count > 2 ? button(count - 1, "Garder 1", `Vendre les doublons : ${price(count - 1)}`) : "";
  return button(1, `+${price(1)}`, "Vendre 1") + spare + button("all", "Tout", `Tout vendre : ${price(count)}`);
}

function bagRow(entry) {
  const count = qty(entry.id);
  const tip = `${itemName(entry.id)} — ${entry.rarity}, ${KIND_NAMES[entry.kind]}${entry.slot ? ` (${SLOTS[entry.slot]})` : ""}. ${entry.description || ""} ${entry.bonus ? `${effectText(entry)}. ${requirementText(entry)}.` : ""}`;
  return `<div class="pane-row" data-item="${entry.id}" data-tip="${esc(tip)}"><span class="row-text"><b>${itemName(entry.id)}</b> ×${fmtNumber(count)} <small>${effectText(entry)}</small></span><span class="row-buttons">${useButton(entry)}${sellButtons(entry, count)}</span></div>`;
}

export function bagPaneMarkup() {
  const owned = Object.keys(save.run.inventory).map(item).filter(Boolean)
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  return `<section class="pane pane-bag"><h2>Sac<span>${owned.length} objet(s) différent(s)</span></h2><div class="scroll" data-keep-scroll="bag">${owned.map(bagRow).join("") || '<p class="empty">Inventaire vide.</p>'}</div></section>`;
}

/** Articles encore en vente, avec leur position dans le stock. */
function stockEntries() {
  return (save.run.shopStock || [])
    .map((slot, index) => ({ index, sold: slot.sold, entry: item(slot.id) }))
    .filter(({ sold, entry }) => !sold && entry);
}

function marketRow({ index, entry }) {
  const missing = missingRequirements(entry);
  const affordable = save.run.gold >= entry.price;
  const kind = entry.kind === "equipment" ? SLOTS[entry.slot] : KIND_NAMES[entry.kind];
  const tip = `${itemName(entry.id)} — ${entry.rarity}, ${kind}. ${entry.description || ""} Possédé : ${fmtNumber(qty(entry.id))}. Revente : ${fmtGold(entry.sell)}.`;
  return `<div class="pane-row" data-tip="${esc(tip)}"><span class="row-text"><b>${itemName(entry.id)}</b> ${missing ? `<small class="danger">${missing} requis</small> ` : ""}<small>${kind} · ${effectText(entry)}</small></span><span class="row-buttons"><button type="button" class="mini" data-buy="${index}" aria-label="Acheter ${esc(itemName(entry.id))}"${affordable ? "" : " disabled"}>${fmtGold(entry.price)}</button></span></div>`;
}

export function marketPaneMarkup() {
  const stock = stockEntries();
  const years = GAME_CONFIG.SHOP_REFRESH_YEARS;
  const wait = save.run.age % years ? `dans ${years - (save.run.age % years)} an(s)` : "à présent";
  return `<section class="pane pane-market"><h2>Marché<span>${stock.length} article(s) · renouvellement ${wait}</span></h2><div class="scroll" data-keep-scroll="market">${stock.map(marketRow).join("") || '<p class="empty">Tous les articles disponibles ont été achetés.</p>'}</div></section>`;
}

/** Écart de bonus entre l'objet proposé et celui qui est porté. */
function bonusDiff(next, current) {
  const after = next ? itemBonuses(next) : {};
  const before = current ? itemBonuses(current) : {};
  return [...new Set([...Object.keys(after), ...Object.keys(before)])]
    .map(id => [id, +((after[id] || 0) - (before[id] || 0)).toFixed(2)])
    .filter(([, delta]) => delta)
    .map(([id, delta]) => `<b class="${delta > 0 ? "good" : "danger"}">${delta > 0 ? "+" : ""}${fmtNumber(delta)} ${statName(id)}</b>`)
    .join(" ") || '<span class="muted">Bonus identiques</span>';
}

function slotOptions(slot) {
  const worn = save.run.equipment[slot];
  const fits = entry => entry.kind === "equipment" && entry.slot === slot && entry.id !== worn;
  const owned = Object.keys(save.run.inventory).map(item).filter(entry => entry && fits(entry));
  const ownedIds = owned.map(entry => entry.id);
  const onSale = stockEntries().filter(({ entry }) => fits(entry) && !ownedIds.includes(entry.id));
  return [...owned.map(entry => ({ entry })), ...onSale];
}

function slotRow([slot, name]) {
  const worn = item(save.run.equipment[slot]);
  const usable = slotOptions(slot).filter(({ entry }) => !missingRequirements(entry)).length;
  const active = uiState.slot === slot;
  return `<button type="button" class="slot-row${active ? " active" : ""}" data-slot="${slot}" aria-pressed="${active}"><span class="muted">${name}</span><b class="${worn ? "" : "muted"}">${worn ? itemName(worn.id) : "Vide"}</b><span class="price">${usable ? `${usable} choix` : ""}</span><small>${worn ? effectText(worn) : ""}</small></button>`;
}

function optionRow({ entry, index }, worn) {
  const missing = missingRequirements(entry);
  const forSale = index !== undefined;
  const affordable = !forSale || save.run.gold >= entry.price;
  const button = missing
    ? `<button type="button" class="mini" disabled>${missing} requis</button>`
    : forSale
      ? `<button type="button" class="mini" data-buy-equip="${index}"${affordable ? "" : " disabled"}>Acheter ${fmtGold(entry.price)}</button>`
      : `<button type="button" class="mini strong" data-equip="${entry.id}">Équiper</button>`;
  return `<div class="gear-option"><span><b>${itemName(entry.id)}</b> <small>${forSale ? "au marché" : "dans le sac"} · ${requirementText(entry)}</small></span>${button}<span class="diff">${bonusDiff(entry, worn)}</span></div>`;
}

export function equipmentPanelMarkup() {
  const slot = uiState.slot;
  const worn = item(save.run.equipment[slot]);
  const options = slotOptions(slot);
  const remove = worn
    ? `<div class="gear-option"><span><b>Retirer</b> <small>${itemName(worn.id)}</small></span><button type="button" class="mini" data-equip="${worn.id}">Retirer</button><span class="diff">${bonusDiff(null, worn)}</span></div>`
    : "";
  return `${Object.entries(SLOTS).map(slotRow).join("")}
    <div class="section"><h3>${SLOTS[slot]} : choisir</h3>
      ${options.map(option => optionRow(option, worn)).join("") || '<p class="empty">Rien dans le sac ni au marché pour cet emplacement.</p>'}${remove}
    </div>`;
}
