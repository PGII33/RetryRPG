import {
  ATTACKS, BOSSES, CLASSES, COMPANIONS, CREATURES, ELEMENTALS, ELEMENTS, ENEMY_ATTACKS, ITEMS, JOBS, SLOTS, STATUS, WEAPONS, ZONES
} from "./game-data.js";
import { ENEMY_STATUS_EFFECTS, PLAYER_STATUS_EFFECTS } from "./status-config.js";
import { attackById, item } from "./catalog.js";
import { esc, fmtBonuses, fmtGold, fmtNumber, statName } from "./format.js";
import { itemBonuses, itemName } from "./game-helpers.js";
import { save } from "./state.js";
import { eligibleShopItems } from "./stock.js";
import { DAMAGE_LABELS } from "./ui-attacks.js";
import { zoneRequirement } from "./ui-shared.js";
import { uiState } from "./ui-state.js";

const codex = () => save.legacy.codex;
const isKnownZone = zone => (save.legacy.discoveries || []).includes(zone.id);
const attackNames = ids => ids.map(id => attackById(id)?.name).filter(Boolean).join(", ");

/** Noms des entrées déjà connues, puis le nombre de celles qui restent secrètes. */
function maskedText(entries, knows, secret) {
  const known = entries.filter(knows).map(entry => entry.name);
  const hidden = entries.length - known.length;
  return [...known, hidden ? `${hidden} ${secret}` : ""].filter(Boolean).join(", ");
}

const placesText = zones => maskedText(zones, isKnownZone, "zone(s) inconnue(s)");
const isKnownCreature = creature => creature.id in codex().creatures;
const isKnownItem = entry => codex().items.includes(entry.id);

function creatureEntry(creature) {
  const resistances = Object.entries(creature.res).filter(([, value]) => value).sort((a, b) => a[1] - b[1]);
  return {
    subtitle: `Vaincu ${fmtNumber(codex().creatures[creature.id] || 0)} fois par la lignée`,
    facts: [
      ["PV", fmtNumber(creature.hp)],
      ["Défense", creature.defense],
      ["Vitesse", creature.speed],
      ["Attaques", creature.attacks.map(id => ENEMY_ATTACKS[id]?.name).filter(Boolean).join(", ")],
      ["Lieu", placesText(ZONES.filter(zone => zone.encounters.flat().includes(creature.id))) || "Boss à deux joueurs"]
    ],
    traits: resistances.map(([type, value]) => ({ text: `${DAMAGE_LABELS[type] || type} ${value > 0 ? "+" : ""}${value} %`, weak: value < 0 }))
  };
}

function itemEntry(entry) {
  const requirements = Object.entries(entry.req || {}).map(([id, value]) => `${statName(id)} ${value}`).join(", ");
  const places = placesText(ZONES.filter(zone => zone.reward.includes(entry.id)));
  const trophy = BOSSES.find(boss => boss.trophy === entry.id);
  const sources = [eligibleShopItems().includes(entry) ? "Marché" : "", places, trophy && `Boss : ${trophy.name}`].filter(Boolean).join(", ");
  return {
    subtitle: [entry.rarity, SLOTS[entry.slot], WEAPONS[entry.weapon]].filter(Boolean).join(" · "),
    description: entry.description,
    facts: [
      ["Bonus", entry.bonus && fmtBonuses(itemBonuses(entry))],
      ["Prérequis", entry.slot && (requirements || "Aucun")],
      ["Prix", entry.price && fmtGold(entry.price)],
      ["Revente", fmtGold(entry.sell)],
      ["Où", sources || "Fabrication"]
    ]
  };
}

function allyEntry(ally) {
  const summoned = Boolean(ally.element);
  return {
    subtitle: summoned ? `Invocation · ${ELEMENTS[ally.element]}` : `Mercenaire · ${ally.role}`,
    description: ally.description,
    facts: summoned
      ? [
          ["PV de base", ally.baseHp], ["Vitesse", ally.baseSpeed], ["Défense", ally.baseDefense],
          ["Attaques", attackNames(ally.attacks.map(([id]) => id).filter(id => codex().attacks.includes(id)))],
          ["Puissance", `Suit l'affinité ${ELEMENTS[ally.element]}`]
        ]
      : [
          ["PV", ally.maxHp], ["Mana", ally.maxMana], ["Vitesse", ally.speed], ["Défense", ally.defense],
          ["Attaques", attackNames(ally.attacks)],
          ["Contrat", `${fmtGold(ally.unlockCost)}, puis ${fmtGold(ally.combatCost)} par combat`]
        ]
  };
}

const zoneEntry = zone => ({
  subtitle: `Difficulté ${zone.difficulty}`,
  description: zone.description,
  facts: [
    ["Prérequis", zoneRequirement(zone)],
    ["Ennemis", maskedText([...new Set(zone.encounters.flat())].map(id => CREATURES[id]), isKnownCreature, "ennemi(s) inconnu(s)")],
    ["Ressources", maskedText(zone.reward.map(item), isKnownItem, "ressource(s) inconnue(s)")]
  ]
});

const attackEntry = attack => ({
  subtitle: [DAMAGE_LABELS[attack.damage] || (attack.type === "heal" ? "Soin" : "Soutien"), CLASSES[attack.classId]?.name].filter(Boolean).join(" · "),
  description: attack.desc,
  facts: [
    ["Puissance", attack.power],
    ["Précision", `${attack.accuracy} %`],
    ["Mana", fmtNumber(attack.mana || 0)],
    ["Arme", WEAPONS[attack.weapon]],
    ["Effets", (attack.status || []).map(status => STATUS[status.id || status]).join(", ")]
  ]
});

function pathEntry(path) {
  const domain = save.legacy.heritageDomains[path.id];
  const best = domain?.lastLevel ? `Rang ${domain.lastLevel}, par ${domain.lastCharacter || "un ancêtre"}` : "Aucun rang acquis";
  const isJob = path.id in JOBS;
  return {
    subtitle: isJob ? "Métier" : CLASSES[path.parent] ? `Évolution : ${CLASSES[path.parent].name}` : "Classe",
    description: path.description,
    facts: [
      ["Statistique", path.stat && statName(path.stat)],
      ["Meilleur rang", best],
      ["Attaques", attackNames(ATTACKS.filter(attack => attack.classId === path.id && codex().attacks.includes(attack.id)).map(attack => attack.id))],
      ["Travail", isJob && `${fmtGold(path.work)} de base`]
    ]
  };
}

const percent = ratio => `${Math.round(ratio * 100)} %`;

function statusEntry({ id }) {
  const effect = ENEMY_STATUS_EFFECTS[id] || PLAYER_STATUS_EFFECTS[id] || {};
  return {
    subtitle: effect.duration ? `Dure ${effect.duration} tour(s)` : "",
    facts: [
      ["Dégâts par tour", effect.damagePercent && `${percent(effect.damagePercent)} des PV max`],
      ["Tour perdu", effect.preventsAction && "Oui"],
      [id === "defenseDown" || id === "guard" ? "Dégâts subis" : "Dégâts infligés", effect.damageMultiplier && `×${effect.damageMultiplier}`],
      ["Vitesse", effect.speedMultiplier && `×${effect.speedMultiplier}`],
      ["Précision", effect.accuracyPenalty && `-${effect.accuracyPenalty}`],
      ["Facile à toucher", effect.accuracyBonus && `+${effect.accuracyBonus} précision`],
      ["Facile à frapper", effect.critBonus && `+${effect.critBonus} % de critique`],
      ["Provoqué par", attackNames(ATTACKS.filter(a => codex().attacks.includes(a.id) && (a.status || []).some(s => (s.id || s) === id)).map(a => a.id))]
    ]
  };
}

const withIds = catalog => Object.entries(catalog).filter(([id]) => id !== "none").map(([id, entry]) => ({ ...entry, id }));

/** Rayons du Codex : tout ce qui existe, ce que la lignée connaît et la fiche d'une entrée. */
const SHELVES = [
  { id: "creatures", label: "Monstres", all: () => Object.values(CREATURES), knows: isKnownCreature, describe: creatureEntry },
  { id: "items", label: "Objets", all: () => ITEMS, knows: isKnownItem, describe: itemEntry },
  { id: "allies", label: "Alliés", all: () => [...COMPANIONS, ...ELEMENTALS], knows: entry => codex().allies.includes(entry.id), describe: allyEntry },
  { id: "zones", label: "Zones", all: () => ZONES, knows: isKnownZone, describe: zoneEntry },
  { id: "attacks", label: "Attaques", all: () => ATTACKS, knows: entry => codex().attacks.includes(entry.id), describe: attackEntry },
  {
    id: "paths", label: "Classes et métiers", all: () => [...withIds(CLASSES), ...withIds(JOBS)], describe: pathEntry,
    knows: entry => save.legacy.unlockedClasses.includes(entry.id) || save.legacy.unlockedJobs.includes(entry.id)
  },
  { id: "statuses", label: "Altérations", all: () => Object.entries(STATUS).map(([id, name]) => ({ id, name })), knows: entry => codex().statuses.includes(entry.id), describe: statusEntry }
];

const chip = (attribute, id, active, text) =>
  `<button type="button" class="chip${active ? " active" : ""}" ${attribute}="${id}" aria-pressed="${active}">${text}</button>`;

function sheetMarkup(shelf, entry) {
  const { subtitle, description, facts, traits = [] } = shelf.describe(entry);
  return `<article class="section codex-sheet"><h3>${esc(shelf.id === "items" ? itemName(entry.id) : entry.name)}</h3>
    ${subtitle ? `<p class="muted">${esc(subtitle)}</p>` : ""}${description ? `<p>${esc(description)}</p>` : ""}
    <dl>${facts.filter(([, value]) => value).map(([label, value]) => `<dt>${label}</dt><dd>${esc(value)}</dd>`).join("")}</dl>
    ${traits.length ? `<div class="chips">${traits.map(({ text, weak }) => `<span class="trait${weak ? " weak" : ""}">${text}</span>`).join("")}</div>` : ""}
  </article>`;
}

export function codexPanelMarkup() {
  const shelf = SHELVES.find(({ id }) => id === uiState.codexShelf) || SHELVES[0];
  const all = shelf.all();
  const known = all.filter(shelf.knows);
  const selected = known.find(entry => entry.id === uiState.codexEntry) || known[0];
  const hidden = all.length - known.length;
  const shelves = SHELVES.map(entry =>
    chip("data-codex-shelf", entry.id, entry === shelf, `${entry.label} ${entry.all().filter(entry.knows).length}/${entry.all().length}`)
  ).join("");
  return `<div class="section"><div class="chips">${shelves}</div></div>
    ${selected ? sheetMarkup(shelf, selected) : '<p class="empty">Rien à consulter ici pour le moment.</p>'}
    <div class="section"><div class="chips">${known.map(entry => chip("data-codex-entry", entry.id, entry === selected, esc(entry.name))).join("")}</div>
      <p class="muted">${hidden ? `${hidden} à découvrir. Le Codex est conservé d'une vie à l'autre.` : "Tout est découvert !"}</p></div>`;
}
