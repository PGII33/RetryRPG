import { CREATURES } from "./game-data.js";
import { item, zoneById } from "./catalog.js";

/**
 * Une quête est une simple fiche : `{ uid, type, target, zone, need, progress, gold, item, giver, deadline }`.
 * `target` désigne un monstre (`hunt`), une zone (`explore`) ou un objet (`deliver`). `deadline` est le dernier âge pour la rendre, ou `null`.
 */
export const QUEST_TYPES = {
  hunt: { label: "Chasse", givers: ["La guilde des chasseurs", "Un garde de la route", "Des villageois inquiets"], exists: id => Boolean(CREATURES[id]) },
  explore: { label: "Exploration", givers: ["Le cartographe", "Un érudit de passage", "Un convoi égaré"], exists: id => Boolean(zoneById(id)) },
  deliver: { label: "Livraison", givers: ["L'hospice", "Le quartier-maître", "Un collectionneur"], exists: id => Boolean(item(id)) }
};

export const emptyQuests = () => ({ offers: [], active: [], nextUid: 1, completed: 0 });

const isPositive = value => Number.isFinite(value) && value > 0;

function isValidQuest(quest) {
  return Boolean(
    quest &&
    Number.isInteger(quest.uid) &&
    Object.hasOwn(QUEST_TYPES, quest.type) &&
    QUEST_TYPES[quest.type].exists(quest.target) &&
    isPositive(quest.need) &&
    (isPositive(quest.gold) || item(quest.item))
  );
}

/** Écarte les fiches illisibles d'une ancienne sauvegarde ou d'un fichier importé. */
export function normalizeQuests(quests) {
  const clean = list => (Array.isArray(list) ? list.filter(isValidQuest) : []);
  const offers = clean(quests?.offers);
  const active = clean(quests?.active);
  const lastUid = Math.max(0, ...[...offers, ...active].map(quest => quest.uid));
  return {
    offers,
    active,
    nextUid: Math.max(lastUid + 1, Number.isInteger(quests?.nextUid) ? quests.nextUid : 1),
    completed: isPositive(quests?.completed) ? Math.floor(quests.completed) : 0
  };
}

export function questObjective({ type, target, need }) {
  const times = need > 1 ? ` ×${need}` : "";
  if (type === "hunt") return `Vaincre ${CREATURES[target].name}${times}`;
  if (type === "explore") return `Explorer ${zoneById(target).name}${times}`;
  return `Livrer ${item(target).name}${times}`;
}
