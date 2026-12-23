import { ELEMENTS, MASTERY_XP } from "./game-data.js";
import { esc, fmtBonuses, fmtNumber, statName } from "./format.js";
import { itemName } from "./game-helpers.js";
import { runState, save } from "./state.js";
import { level } from "./progression.js";
import { isZoneLocked } from "./activities.js";

const percentOf = (value, max) => (max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0);

/** Jauge pleine hauteur, texte par-dessus. `kind` : `hp` ou `mana`. */
export function gaugeMarkup(label, value, max, kind, format = fmtNumber) {
  return `<div class="gauge gauge-${kind}"><i style="width:${percentOf(value, max)}%"></i><span>${label}</span><b>${format(value)} / ${format(max)}</b></div>`;
}

/** Avancement vers le rang suivant, en pourcentage. */
export function masteryPercent(xp = 0) {
  const rank = level(xp);
  const next = MASTERY_XP[rank + 1];
  return next === undefined ? 100 : percentOf(xp - MASTERY_XP[rank], next - MASTERY_XP[rank]);
}

export const barMarkup = percent => `<span class="bar"><i style="width:${percent}%"></i></span>`;

/** Tuile de statistique : valeur totale, puis part apportée par l'équipement. */
export function statTile(name, total, equipmentBonus) {
  return `<div class="stat"><span>${name}</span> <strong>${fmtNumber(total)} (${fmtNumber(equipmentBonus)})</strong></div>`;
}

export function pinButton(id, name) {
  const pinned = save.legacy.pinnedActions.includes(id);
  const label = `${pinned ? "Retirer des favoris" : "Garder sur le plateau"} : ${name}`;
  return `<button type="button" class="pin${pinned ? " active" : ""}" data-pin="${esc(id)}" aria-pressed="${pinned}" aria-label="${esc(label)}" title="${esc(label)}">${pinned ? "★" : "☆"}</button>`;
}

/** Fiche complète d'une action, avec sa description. */
export function renderActionCard(activity, action, extra = "") {
  const subtitle = extra || fmtBonuses(activity.gains);
  const duration = (activity.instant || subtitle.endsWith("1 an")) ? "" : " · 1 an";
  const priceTag = activity.price ? `<span class="price">${activity.price}</span>` : "";
  const maxButton = activity.maxTimes > 1
    ? `<button class="secondary-button" type="button" data-action-max="${action}" title="Répéter jusqu'à épuisement des ressources">Max (×${fmtNumber(activity.maxTimes)})</button>`
    : "";
  return `<article class="action-card ${activity.disabled ? "disabled" : ""}">
    <header>${pinButton(action, activity.name)}<h3>${activity.name}</h3>${priceTag}</header>
    <p>${activity.description}</p>
    <small class="muted">${subtitle}${duration}</small>
    <div class="inline-actions">
      <button class="primary-button" type="button" aria-label="${esc(activity.name)}" data-action="${action}"${activity.disabled ? " disabled" : ""}>Effectuer</button>${maxButton}
    </div>
  </article>`;
}

/** Choix de naissance : les options débloquées passent en premier. */
export function optionMarkup(data, available, group, current = "none") {
  return Object.entries(data)
    .filter(([id, entry]) => !entry.hidden || available.includes(id))
    .sort(([a], [b]) => Number(available.includes(b)) - Number(available.includes(a)))
    .map(([id, entry]) => {
      const unlocked = available.includes(id);
      return `<label class="option ${unlocked ? "" : "locked"}"><input type="radio" name="${group}" value="${id}" ${id === current ? "checked" : ""} ${unlocked ? "" : "disabled"}><span><strong>${entry.name}${unlocked ? "" : " 🔒"}</strong><small>${unlocked ? entry.description : "Condition de découverte non remplie."}</small></span></label>`;
    })
    .join("");
}

export function zoneRequirement(zone) {
  if (!zone.req) return "aucun";
  return zone.req.stat
    ? `${statName(zone.req.stat)} ${zone.req.value}`
    : `${ELEMENTS[zone.req.element]} niveau ${zone.req.value}`;
}

export function zoneStatus(zone, r = runState()) {
  if (r.clearedZones.includes(zone.id)) return "Vaincue";
  return r.discoveredZones.includes(zone.id) ? "Découverte" : "Inconnue";
}

export const zoneRewards = zone => zone.reward.map(id => itemName(id) || id).join(", ");

/** Fiche complète d'une zone. */
export function zoneCard(zone) {
  const locked = isZoneLocked(zone, runState());
  const disabled = locked ? "disabled" : "";
  return `<article class="zone-card ${locked ? "locked" : ""}">
    <header>${pinButton(zone.id, zone.name)}<strong>${zone.name}</strong><span class="tag">Diff. ${zone.difficulty}</span></header>
    <p>${zone.description}</p>
    <dl class="facts">
      <div><dt>Ennemis</dt><dd>${zone.enemy.join(", ")}</dd></div>
      <div><dt>Ressources</dt><dd>${zoneRewards(zone)}</dd></div>
      <div><dt>Prérequis</dt><dd>${zoneRequirement(zone)}</dd></div>
      <div><dt>Statut</dt><dd>${zoneStatus(zone)}</dd></div>
    </dl>
    <div class="inline-actions">
      <button class="primary-button" type="button" data-combat-zone="${zone.id}" ${disabled}>Combattre</button>
      <button class="secondary-button" type="button" data-explore-zone="${zone.id}" ${disabled}>Explorer</button>
    </div>
  </article>`;
}
