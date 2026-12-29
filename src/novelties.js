import { CLASSES, JOBS, COMPANIONS, ELEMENTALS, CREATURES, MASTERY_DOMAINS, MASTERY_LEVELS, STATUS } from "./game-data.js";
import { attackById, item, zoneById } from "./catalog.js";
import { heritageProgress } from "./progression.js";

const unique = list => [...new Set(list || [])];

/** Ce que la lignée connaît, par rubrique. */
const KNOWN = {
  zones: legacy => legacy.discoveries,
  creatures: legacy => Object.keys(legacy.codex.creatures),
  items: legacy => legacy.codex.items,
  allies: legacy => legacy.codex.allies,
  attacks: legacy => legacy.codex.attacks,
  statuses: legacy => legacy.codex.statuses,
  classes: legacy => legacy.unlockedClasses,
  jobs: legacy => legacy.unlockedJobs
};

const allyName = id => [...COMPANIONS, ...ELEMENTALS].find(ally => ally.id === id)?.name;

/** Titre de chaque rubrique et nom d'une entrée. */
const LABELS = {
  zones: ["Zones découvertes", id => zoneById(id)?.name],
  creatures: ["Monstres rencontrés", id => CREATURES[id]?.name],
  items: ["Objets obtenus", id => item(id)?.name],
  allies: ["Alliés recrutés", allyName],
  attacks: ["Attaques apprises", id => attackById(id)?.name],
  statuses: ["Altérations observées", id => STATUS[id]],
  classes: ["Classes débloquées", id => CLASSES[id]?.name],
  jobs: ["Métiers débloqués", id => JOBS[id]?.name]
};

/** Photographie de la lignée à la naissance, pour mesurer à la mort ce que cette vie lui a apporté. */
export function birthRecord(legacy) {
  return {
    known: Object.fromEntries(Object.entries(KNOWN).map(([id, read]) => [id, unique(read(legacy))])),
    ranks: Object.fromEntries(Object.keys(MASTERY_DOMAINS).map(id => [id, legacy.heritageDomains?.[id]?.lastLevel || 0])),
    bestAge: legacy.bestAge
  };
}

/** Découvertes de cette vie et rangs jamais atteints auparavant. `null` pour une vie commencée avant ce suivi. */
export function lifeNovelties(run, legacy) {
  const birth = run.birthRecord;
  if (!birth) return null;
  const discoveries = Object.entries(LABELS)
    .map(([id, [title, name]]) => {
      const before = new Set(birth.known[id]);
      return { title, names: unique(KNOWN[id](legacy)).filter(entry => !before.has(entry)).map(name).filter(Boolean) };
    })
    .filter(({ names }) => names.length);
  const records = Object.entries(MASTERY_DOMAINS)
    .map(([id, domain]) => ({ label: domain.label, rank: heritageProgress(id, run).level, best: birth.ranks[id] || 0 }))
    .filter(({ rank, best }) => rank > best)
    .map(({ label, rank }) => `${label} : ${MASTERY_LEVELS[rank]}`);
  return { discoveries, records, bestAge: run.age > birth.bestAge ? run.age : null };
}
