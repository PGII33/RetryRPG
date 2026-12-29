import { ITEMS } from "./game-data.js";
import { item } from "./catalog.js";
import { fmtNumber, statName } from "./format.js";
import { save, qty, removeItem } from "./state.js";
import { totals } from "./formulas.js";
import { gainStat } from "./gains.js";

/** Consommables présents dans le sac, utilisables hors combat comme en combat. */
export const bagConsumables = () => ITEMS.filter(entry => entry.kind === "consumable" && qty(entry.id) > 0);

/** Effet d'un consommable en une ligne, par exemple « +25 PV ». */
export function effectText(id) {
  const { hp, mana, stat, amount } = item(id)?.effect || {};
  return [hp && `+${hp} PV`, mana && `+${mana} mana`, stat && `+${fmtNumber(amount)} ${statName(stat)}`]
    .filter(Boolean)
    .join(", ");
}

/** Retire un consommable du sac et applique son effet au personnage. Renvoie la phrase du journal. */
export function applyConsumable(id) {
  const r = save.run;
  const entry = item(id);
  removeItem(id);
  if (entry.effect?.hp) r.hp = Math.min(r.maxHp, r.hp + entry.effect.hp);
  if (entry.effect?.mana) r.mana = Math.min(totals().maxMana, r.mana + entry.effect.mana);
  if (entry.effect?.stat) gainStat(entry.effect.stat, entry.effect.amount);
  if (entry.id === "health-potion" && r.diseases.length && Math.random() < 0.2) r.diseases.shift();
  return entry.effect?.stat
    ? `Utilisation : ${entry.name} · ${effectText(id)}.`
    : `Utilisation : ${entry.name}.`;
}
