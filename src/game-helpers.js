import { ELEMENTS, ITEMS, STAT_LABELS, STATS, WEAPONS, GAMBLER_BETS } from "./game-data.js";
import { qty, save } from "./state.js";

const COMPACT_NUMBER_UNITS = [
  [1e18, "T"],
  [1e15, "Bd"],
  [1e12, "B"],
  [1e9, "Md"],
  [1e6, "M"]
];

export function esc(value) {
  return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

export function statName(id) {
  return STATS.find(stat => stat[0] === id)?.[1] || STAT_LABELS[id] || ELEMENTS[id] || WEAPONS[id] || id;
}

export function fmtNumber(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value);

  const sign = number < 0 ? "-" : "";
  const abs = Math.abs(number);

  if (abs >= 1e21) {
    return `${sign}${abs.toExponential(2)}`;
  }

  for (const [threshold, suffix] of COMPACT_NUMBER_UNITS) {
    if (abs >= threshold) {
      const scaled = Math.round(((abs / threshold) + Number.EPSILON) * 100) / 100;
      return `${sign}${scaled} ${suffix}`;
    }
  }

  const rounded = Math.round((abs + Number.EPSILON) * 100) / 100;
  const [intPart, decPart] = String(rounded).split(".");
  const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  return decPart !== undefined ? `${sign}${formattedInt}.${decPart}` : `${sign}${formattedInt}`;
}

export function fmtGold(value, unit = "po") {
  return `${fmtNumber(value)} ${unit}`;
}

export function fmtBonuses(obj = {}) {
  return Object.entries(obj)
    .map(([key, value]) => `${value >= 0 ? "+" : ""}${fmtNumber(value)} ${statName(key)}`)
    .join(", ") || "Aucun bonus";
}

export function item(id) {
  return ITEMS.find(entry => entry.id === id);
}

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

export function notify(text) {
  const toast = document.querySelector("#toast");
  toast.textContent = text;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 2600);
}

export function gamblerBetAmount(gold, betCfg) {
  if (betCfg.betRatio >= 1.0) return Math.max(betCfg.minBet, gold);
  return Math.max(betCfg.minBet, Math.floor(gold * betCfg.betRatio));
}

export function countAlchemistIngredients() {
  return ITEMS
    .filter(i => i.kind === "ingredient")
    .reduce((sum, i) => sum + qty(i.id), 0);
}

export function estimatedAlchemistHarvest(stats) {
  return Math.max(1, 1 + Math.floor(((stats.luck || 0) + (stats.knowledge || 0)) / 4));
}

export function countPlayerRelics(run) {
  if (!run) return 0;
  let count = 0;
  Object.entries(run.inventory || {}).forEach(([id, amount]) => {
    const it = item(id);
    if (it && (it.rarity === "Rare" || it.rarity === "Mythique" || it.kind === "valuable")) {
      count += amount;
    }
  });
  Object.values(run.equipment || {}).forEach(id => {
    const it = item(id);
    if (it && (it.rarity === "Rare" || it.rarity === "Mythique" || it.kind === "valuable")) {
      count += 1;
    }
  });
  return count;
}

export function countBlacksmithMaterials() {
  return ITEMS
    .filter(i => i.kind === "material")
    .reduce((sum, i) => sum + qty(i.id), 0);
}