import { ELEMENTS } from "./game-data.js";
import { esc, fmtBonuses, fmtNumber, statName } from "./format.js";
import { itemName } from "./game-helpers.js";
import { runState } from "./state.js";
import { isZoneLocked } from "./activities.js";

/** Barre de progression étiquetée. `kind` : `hp` ou `mana`. */
export function meterMarkup(label, value, max, kind, format = fmtNumber) {
  const percent = max > 0 ? Math.max(0, Math.min(100, (value / max) * 100)) : 0;
  return `<div class="meter-block"><p class="${kind}">${label} ${format(value)} / ${format(max)}</p><div class="bar bar-${kind}"><i style="width:${percent}%"></i></div></div>`;
}

/** Tuile de statistique : valeur totale, puis part apportée par l'équipement. */
export function statTile(name, total, equipmentBonus) {
  return `<div class="stat"><span>${name}</span> <strong>${fmtNumber(total)} (${fmtNumber(equipmentBonus)})</strong></div>`;
}

export function renderActionCard(activity, action, extra = "") {
  const hasAccessibleName = Boolean(activity.element || action.startsWith("train:"));
  const accessibleName = hasAccessibleName ? ` aria-label="${esc(activity.name)}"` : "";
  const subtitle = extra || fmtBonuses(activity.gains);
  const duration = (activity.instant || subtitle.endsWith("1 an")) ? "" : " · 1 an";
  const priceTag = activity.price ? `<span class="price">${activity.price}</span>` : "";
  const maxButton = activity.maxTimes > 1
    ? `<button class="secondary-button" type="button" data-action-max="${action}" title="Répéter jusqu'à épuisement des ressources">Max (×${fmtNumber(activity.maxTimes)})</button>`
    : "";
  return `<article class="action-card ${activity.disabled ? "disabled" : ""}">
    <header><h3>${activity.name}</h3>${priceTag}</header>
    <p>${activity.description}</p>
    <small class="muted">${subtitle}${duration}</small>
    <div class="inline-actions">
      <button class="primary-button" type="button"${accessibleName} data-action="${action}"${activity.disabled ? " disabled" : ""}>Effectuer</button>${maxButton}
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

function zoneRequirement(zone) {
  if (!zone.req) return "aucun";
  return zone.req.stat
    ? `${statName(zone.req.stat)} ${zone.req.value}`
    : `${ELEMENTS[zone.req.element]} niveau ${zone.req.value}`;
}

export function zoneCard(zone) {
  const r = runState();
  const locked = isZoneLocked(zone, r);
  const discovered = r.discoveredZones.includes(zone.id);
  const rewards = zone.reward.map(id => itemName(id) || id).join(", ");
  const disabled = locked ? "disabled" : "";
  return `<article class="zone-card ${locked ? "locked" : ""}">
    <header><strong>${zone.name}</strong><span class="tag">Diff. ${zone.difficulty}</span></header>
    <p>${zone.description}</p>
    <dl class="facts">
      <div><dt>Ennemis</dt><dd>${zone.enemy.join(", ")}</dd></div>
      <div><dt>Ressources</dt><dd>${rewards}</dd></div>
      <div><dt>Prérequis</dt><dd>${zoneRequirement(zone)}</dd></div>
      <div><dt>Statut</dt><dd>${discovered ? "Découverte" : "Inconnue"}${r.clearedZones.includes(zone.id) ? " · Vaincue" : ""}</dd></div>
    </dl>
    <div class="inline-actions">
      <button class="primary-button" type="button" data-combat-zone="${zone.id}" ${disabled}>Combattre</button>
      <button class="secondary-button" type="button" data-explore-zone="${zone.id}" ${disabled}>Explorer</button>
    </div>
  </article>`;
}
