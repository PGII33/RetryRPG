import { COMPANIONS, ELEMENTALS } from "./game-data.js";
import { companionById, elementalById } from "./catalog.js";
import { save, combat } from "./state.js";
import { elementalStats } from "./progression.js";

/** Ajoute à une liste du Codex les identifiants encore inconnus. */
function discover(kind, ids) {
  const known = save.legacy.codex[kind];
  ids.forEach(id => {
    if (id && !known.includes(id)) known.push(id);
  });
}

/** Attaques que le personnage et ses alliés savent utiliser. */
function knownAttacks(r) {
  return [
    ...r.learned,
    ...r.unlockedCompanions.flatMap(id => companionById(id).attacks),
    ...r.unlockedElementals.flatMap(id => elementalStats(elementalById(id), r).attacks)
  ];
}

/**
 * Inscrit au Codex de la lignée ce que montre la partie en cours. Appelée à chaque vérification des déblocages,
 * elle évite à chaque action de signaler ses propres découvertes.
 */
export function observeCodex() {
  const r = save.run;
  if (!r) return;
  discover("items", [...Object.keys(r.inventory), ...Object.values(r.equipment)]);
  discover("allies", [...COMPANIONS, ...ELEMENTALS].map(ally => ally.id).filter(id => r.unlockedCompanions.includes(id) || r.unlockedElementals.includes(id)));
  discover("attacks", knownAttacks(r));
  if (!combat || combat.isDuel) return;
  combat.enemies.forEach(({ id }) => (save.legacy.codex.creatures[id] ??= 0));
  discover("statuses", [...combat.allies, ...combat.enemies].flatMap(unit => (unit.statuses || []).map(status => status.id || status)));
}

/** Compte les monstres vaincus, en solo comme en duo. */
export function recordKills(enemies = []) {
  const { creatures } = save.legacy.codex;
  enemies.forEach(({ id }) => (creatures[id] = (creatures[id] || 0) + 1));
}
