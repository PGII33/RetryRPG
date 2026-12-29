import { ZONES } from "./game-data.js";
import { esc, fmtBonuses, fmtNumber } from "./format.js";
import { save } from "./state.js";
import { EXPLORE_GAINS, ambushChance, isZoneLocked, zoneProgress } from "./activities.js";
import { familyEntries } from "./ui-actions.js";
import { crewCostText } from "./ui-group.js";
import { bagPaneMarkup, marketPaneMarkup } from "./ui-inventory.js";
import { masteryPercent, renderActionCard, zoneCard, zoneRequirement, zoneRewards, zoneStatus } from "./ui-shared.js";
import { questPaneMarkup, zoneQuestText } from "./ui-quests.js";
import { uiState } from "./ui-state.js";

/** Familles d'actions : `[identifiant, titre, touches]`. Les touches suivent les rangées d'un clavier AZERTY. */
const FAMILIES = [
  ["study", "Études", "azertyu"],
  ["train", "Entraînement", "qsdf"],
  ["work", "Travail", "wxcvb"],
  ["rest", "Repos", "ghjkl"]
];
export const FAMILY_NAMES = { ...Object.fromEntries(FAMILIES.map(([id, name]) => [id, name])), zones: "Zones" };

/** Au-delà de `roomy` éléments les tuiles s'affinent ; au-delà de `max`, le surplus passe dans « Tout voir ». */
const ACTION_CAPACITY = { roomy: 7, max: 10 };
const ZONE_CAPACITY = { roomy: 5, max: 10 };
const NEXT_ZONES = 2;

/**
 * Répartit une famille dans la place fixe de sa colonne. Restent visibles les favoris, puis les éléments
 * utilisables, puis les mieux classés ; l'ordre d'origine est conservé pour ne pas déplacer les tuiles.
 */
function fitColumn(entries, { roomy, max }, { id, disabled = () => false, rank = () => 0 }) {
  if (entries.length <= max) return { visible: entries, tight: entries.length > roomy, hidden: 0 };
  const pinned = save.legacy.pinnedActions;
  const priority = entry => (pinned.includes(id(entry)) ? 0 : 1000) + (disabled(entry) ? 500 : 0) + rank(entry);
  const kept = new Set([...entries].sort((a, b) => priority(a) - priority(b)).slice(0, max - 1));
  return { visible: entries.filter(entry => kept.has(entry)), tight: true, hidden: entries.length - kept.size };
}

const goalClass = gains => (!uiState.goal ? "" : gains?.[uiState.goal] ? " hit" : " miss");

const columnTitle = (id, note) =>
  `<h2><button type="button" data-list="${id}" title="Voir le détail">${FAMILY_NAMES[id]}</button><span>${note}</span></h2>`;

const moreButton = (id, hidden) =>
  hidden ? `<button type="button" class="more" data-list="${id}">Tout voir : ${hidden} de plus</button>` : "";

function tileMarkup(entry, key) {
  const gains = fmtBonuses(entry.gains);
  const detail = entry.gains && Object.keys(entry.gains).length ? gains : entry.extra;
  const tip = `${entry.name} — ${entry.description} ${entry.extra || ""}`;
  const max = entry.maxTimes > 1
    ? `<button type="button" class="tile-max" data-action-max="${entry.action}" title="Répéter ${fmtNumber(entry.maxTimes)} fois, jusqu'à épuisement des ressources">Max</button>`
    : "";
  return `<div class="tile${goalClass(entry.gains)}" data-tip="${esc(tip)}">
    <i style="width:${entry.xp === undefined ? 0 : masteryPercent(entry.xp)}%"></i>
    <button type="button" class="tile-main" data-action="${entry.action}"${key ? ` data-key="${key}"` : ""} aria-label="${esc(entry.name)}"${entry.disabled ? " disabled" : ""}>
      <kbd>${key.toUpperCase()}</kbd><b>${entry.short}</b><span class="price">${entry.price || ""}</span><small>${detail}</small><small class="time">${entry.instant ? "0 an" : ""}</small>
    </button>${max}
  </div>`;
}

function familyMarkup([id, , keys]) {
  const entries = familyEntries(id);
  const { visible, tight, hidden } = fitColumn(entries, ACTION_CAPACITY, { id: entry => entry.action, disabled: entry => entry.disabled });
  return `<section class="column ${id}${tight ? " tight" : ""}">${columnTitle(id, "1 an")}${visible.map((entry, i) => tileMarkup(entry, keys[i] || "")).join("")}${moreButton(id, hidden)}</section>`;
}

function zoneTile(zone, key) {
  const risk = `${Math.round(ambushChance(zone) * 100)} %`;
  const tip = `${zone.name} — ${zone.description} Explorer : ${risk} d'embuscade. Ennemis : ${zone.enemy.join(", ")}. Ressources : ${zoneRewards(zone)}.`;
  const quest = zoneQuestText(zone.id);
  const shortcut = shift => (key ? ` data-key="${shift}${key}"` : "");
  return `<article class="zone-tile${goalClass(EXPLORE_GAINS)}" data-tip="${esc(tip)}">
    <kbd>${key}</kbd>
    <div><b>${zone.name}</b><small>Diff. ${zone.difficulty} · ${quest ? `<b class="price">${quest}</b>` : zoneStatus(zone)}</small></div>
    <button type="button" data-explore-zone="${zone.id}"${shortcut("shift+")} aria-label="Explorer : ${zone.name}" title="${risk} d'embuscade">Explorer<small class="risk">⚠ ${risk}</small></button>
    <button type="button" data-combat-zone="${zone.id}"${shortcut("")} aria-label="Combattre : ${zone.name}">Combattre</button>
  </article>`;
}

function nextZoneMarkup(zone) {
  const { current, required } = zoneProgress(zone);
  return `<article class="zone-tile shut" data-tip="${esc(`${zone.name} — ${zone.description}`)}"><i style="width:${Math.min(100, (current / required) * 100)}%"></i><b>${zone.name}</b><small>${zoneRequirement(zone)}</small></article>`;
}

function zonesMarkup() {
  const open = ZONES.filter(zone => !isZoneLocked(zone));
  const closeness = zone => zoneProgress(zone).current / zoneProgress(zone).required;
  const next = ZONES.filter(zone => isZoneLocked(zone)).sort((a, b) => closeness(b) - closeness(a));
  const { visible, tight, hidden } = fitColumn(open, ZONE_CAPACITY, { id: zone => zone.id, rank: zone => (zoneQuestText(zone.id) ? 0 : 100) - zone.difficulty });
  const teased = tight ? [] : next.slice(0, NEXT_ZONES);
  return `<section class="column zones${tight ? " tight" : ""}">${columnTitle("zones", `${open.length} / ${ZONES.length} · combat : ${crewCostText()}`)}
    ${visible.map((zone, i) => zoneTile(zone, i < 9 ? String(i + 1) : "")).join("")}${teased.map(nextZoneMarkup).join("")}${moreButton("zones", hidden)}</section>`;
}

export function boardMarkup() {
  return `<div class="families">${FAMILIES.map(familyMarkup).join("")}${zonesMarkup()}</div>
    <div class="low">${bagPaneMarkup()}${marketPaneMarkup()}${questPaneMarkup()}</div>`;
}

/** Panneau « Tout voir » : la famille entière avec ses descriptions et ses favoris. */
export function listPanelMarkup() {
  const id = uiState.list;
  const cards = id === "zones"
    ? [...ZONES].sort((a, b) => Number(isZoneLocked(a)) - Number(isZoneLocked(b))).map(zoneCard)
    : familyEntries(id).map(entry => renderActionCard(entry, entry.action, entry.extra));
  return `<p class="section muted">Une étoile garde l'élément sur le plateau quand la colonne est pleine.</p><div class="cards">${cards.join("")}</div>`;
}
