import { ITEMS, ATTACKS, COMPANIONS, ELEMENTALS, ZONES } from "./game-data.js";

/** Indexe un catalogue par identifiant pour éviter les recherches linéaires répétées. */
function indexById(entries) {
  const byId = new Map(entries.map(entry => [entry.id, entry]));
  return id => byId.get(id);
}

export const item = indexById(ITEMS);
export const attackById = indexById(ATTACKS);
export const companionById = indexById(COMPANIONS);
export const elementalById = indexById(ELEMENTALS);
export const zoneById = indexById(ZONES);

function isRelic(entry) {
  return Boolean(entry) && (entry.rarity === "Rare" || entry.rarity === "Mythique" || entry.kind === "valuable");
}

export function countPlayerRelics(run) {
  if (!run) return 0;
  const carried = Object.entries(run.inventory || {})
    .reduce((count, [id, amount]) => count + (isRelic(item(id)) ? amount : 0), 0);
  const equipped = Object.values(run.equipment || {}).filter(id => isRelic(item(id))).length;
  return carried + equipped;
}
