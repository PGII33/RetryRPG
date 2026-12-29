import { companionById, elementalById } from "./catalog.js";
import { fmtNumber } from "./format.js";
import { elementalStats, scaledAllyCost } from "./progression.js";
import { buildCompanionAlly, buildElementalAlly, buildPlayerAlly } from "./combat-units.js";

/** Conserve les identifiants encore disponibles et renvoie les fiches du catalogue correspondantes. */
function resolveSelection(run, selectedKey, unlockedKey, lookup) {
  const unlocked = run[unlockedKey] || [];
  run[selectedKey] = (run[selectedKey] || []).filter(id => unlocked.includes(id));
  return run[selectedKey].map(lookup).filter(Boolean);
}

/**
 * Alliés qui suivront le personnage au combat et ce qu'ils coûtent, sans rien prélever.
 * Les élémentaires sont invoqués tant que le mana le permet.
 */
export function prepareParty(run) {
  const mercenaries = resolveSelection(run, "selectedCompanions", "unlockedCompanions", companionById);
  const wanted = resolveSelection(run, "selectedElementals", "unlockedElementals", elementalById);
  const wages = mercenaries.reduce((sum, c) => sum + scaledAllyCost(c.combatCost || 0, run), 0);
  const elementals = [];
  const missing = [];
  let manaSpent = 0;
  for (const elemental of wanted) {
    const cost = elementalStats(elemental, run).combatManaCost;
    if ((run.mana || 0) - manaSpent >= cost) {
      manaSpent += cost;
      elementals.push(elemental);
    } else {
      missing.push(`${elemental.name} (${fmtNumber(cost)} mana)`);
    }
  }
  return { mercenaries, elementals, wages, canPay: (run.gold || 0) >= wages, manaSpent, missing };
}

/** Le personnage, puis ses mercenaires et ses élémentaires. */
export function buildPartyUnits(run, mercenaries, elementals) {
  return [
    buildPlayerAlly(run),
    ...mercenaries.map((entry, idx) => buildCompanionAlly(entry.id, idx + 1, run)),
    ...elementals.map((entry, idx) => buildElementalAlly(entry, mercenaries.length + idx + 1, run))
  ];
}
