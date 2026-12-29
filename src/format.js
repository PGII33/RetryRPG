import { ELEMENTS, PASSIVE_LABELS, STAT_LABELS, STATS, WEAPONS } from "./game-data.js";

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
  return STATS.find(stat => stat[0] === id)?.[1] || STAT_LABELS[id] || PASSIVE_LABELS[id] || ELEMENTS[id] || WEAPONS[id] || id;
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

/** Catégorie de décès affichée, déduite du motif enregistré. */
export function deathCauseCategory(reason = "") {
  const lower = String(reason).toLowerCase();
  if (lower.includes("volontairement") || lower.includes("suicide")) return "Suicide";
  if (["combat", "coop", "duel", "défaite mortelle"].some(word => lower.includes(word))) return "Combat";
  if (lower.includes("maladie")) return "Maladie";
  if (lower.includes("vieillissement") || lower.includes("vieillesse")) return "Vieillesse";
  return "Autre";
}
