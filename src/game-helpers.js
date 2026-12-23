import { ITEMS } from "./game-data.js";
import { item } from "./catalog.js";
import { qty, save } from "./state.js";

/**
 * Returns the permanent upgrade level stored in legacy for an item ID.
 */
export function itemUpgradeLevel(id) {
  return save.legacy?.itemUpgrades?.[id] || 0;
}

/**
 * Formats an item name with its permanent upgrade suffix (e.g. "Épée de fer +3").
 */
export function itemName(id) {
  const entry = typeof id === "string" ? item(id) : id;
  if (!entry) return "";
  const lvl = itemUpgradeLevel(entry.id);
  return lvl > 0 ? `${entry.name} +${lvl}` : entry.name;
}

/**
 * Computes item stat bonuses scaled by +10% per upgrade level.
 */
export function itemBonuses(id, lvl = itemUpgradeLevel(typeof id === "string" ? id : id?.id)) {
  const entry = typeof id === "string" ? item(id) : id;
  if (!entry?.bonus) return {};
  if (lvl <= 0) return { ...entry.bonus };
  return Object.fromEntries(
    Object.entries(entry.bonus).map(([k, val]) => [k, +(val * (1 + lvl * 0.1)).toFixed(2)])
  );
}



function countItemsOfKind(kind) {
  return ITEMS
    .filter(entry => entry.kind === kind)
    .reduce((sum, entry) => sum + qty(entry.id), 0);
}

export const countAlchemistIngredients = () => countItemsOfKind("ingredient");
export const countBlacksmithMaterials = () => countItemsOfKind("material");
