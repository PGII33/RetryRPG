import {
  CLASSES, WEAPONS, ELEMENTS, ZONES, STATUS
} from "./game-data.js";
import { esc, fmtBonuses, fmtGold, fmtNumber, itemName, statName } from "./game-helpers.js";
import { save, runState } from "./state.js";
import { totals, level, inheritedBonuses, lifeExpectancy } from "./formulas.js";
import { attackAvailability, attackMasteryStats, effectiveAttackPower } from "./progression.js";

export function renderActionCard(activity, action, extra = "") {
  const hasAccessibleName = Boolean(activity.element || action.startsWith("train:"));
  const accessibleName = hasAccessibleName ? ` aria-label="${activity.name}"` : "";
  const subtitle = extra || fmtBonuses(activity.gains);
  const duration = (activity.instant || subtitle.endsWith("1 an")) ? "" : " · 1 an";
  const disabled = activity.disabled ? " disabled" : "";
  const priceTag = activity.price ? `<span class="price">${activity.price}</span>` : "";
  return `<article class="action-card ${activity.disabled ? "disabled" : ""}"><header><h3>${activity.name}</h3>${priceTag}</header><p>${activity.description}</p><small class="muted">${subtitle}${duration}</small><button class="primary-button"${accessibleName} data-action="${action}"${disabled}>Effectuer</button></article>`;
}

export function optionMarkup(data, available, group, current = "none") {
  return Object.entries(data)
    .filter(([, v]) => !v.hidden || available.includes(Object.keys(data).find(id => data[id] === v)))
    .map(([id, v]) => {
      const ok = available.includes(id);
      return `<label class="option ${ok ? "" : "locked"}"><input type="radio" name="${group}" value="${id}" ${id === current ? "checked" : ""} ${ok ? "" : "disabled"}><span><strong>${v.name}${ok ? "" : " 🔒"}</strong><small>${ok ? v.description : "Condition non remplie pendant cette run."}</small></span></label>`;
    })
    .join("");
}

export function zoneCard(z) {
  const r = runState();
  const s = totals();
  const req = z.req ? (z.req.stat ? `${statName(z.req.stat)} ${z.req.value}` : `${ELEMENTS[z.req.element]} niveau ${z.req.value}`) : "aucun";
  const locked = z.req && (z.req.stat ? s[z.req.stat] < z.req.value : level(r.elementMastery[z.req.element]?.xp || 0) < z.req.value);
  const discovered = r.discoveredZones.includes(z.id);
  const rewards = z.reward.map(id => itemName(id) || id).join(", ");
  const details = `Difficulté ${z.difficulty} · Ressources : ${rewards} · Prérequis : ${req}`;
  const exploreLabel = discovered ? "Explorer" : "Explorer la zone";
  return `<article class="zone-card ${locked ? "locked" : ""}">
    <header><strong>${z.name}</strong><span class="tag">${discovered ? "Découverte" : "Inconnue"} · Diff. ${z.difficulty}</span></header>
    <p>${z.description}<br><span class="muted">Ennemis : ${z.enemy.join(", ")}</span></p>
    <small class="muted">${details}</small>
    <div class="inline-actions">
      <button class="primary-button" data-combat-zone="${z.id}" ${locked ? "disabled" : ""}>Combattre</button>
      <button class="secondary-button" data-explore-zone="${z.id}" ${locked ? "disabled" : ""}>${exploreLabel}</button>
    </div>
  </article>`;
}

export function effectiveAttackCost(a) {
  if (!a) return 0;
  const stats = attackMasteryStats(save.run, a);
  const manaEff = inheritedBonuses().manaEfficiency || 0;
  return Math.max(0, Math.ceil(stats.mana * (1 - manaEff / 100)));
}

export function formatAttackCost(a, run = save.run) {
  if (!a) return "0 mana";
  const parts = [];
  const manaCost = effectiveAttackCost(a);
  if (a.goldCost) parts.push(fmtGold(a.goldCost, "or"));
  if (manaCost > 0 || (!a.goldCost && !a.hpCost && !a.ageCost)) parts.push(`${fmtNumber(manaCost)} mana`);
  if (a.hpCost) {
    const hpAmt = Math.max(1, Math.round((run?.maxHp || 100) * a.hpCost));
    parts.push(`${fmtNumber(hpAmt)} PV (${Math.round(a.hpCost * 100)}%)`);
  }
  if (a.ageCost) {
    parts.push(`${a.ageCost} an${a.ageCost > 1 ? "s" : ""}`);
  }
  return parts.join(" + ");
}

export function attackTagsMarkup(a) {
  const tags = [];
  if (a.classId && CLASSES[a.classId]) tags.push(`Classe : ${CLASSES[a.classId].name}`);
  if (a.weapon) tags.push(`Arme : ${WEAPONS[a.weapon] || a.weapon}`);
  if (a.status?.length) {
    const names = a.status.map(s => STATUS[typeof s === "string" ? s : s.id] || s).join(", ");
    tags.push(`Effet : ${names}`);
  }
  return tags.length ? `<small class="muted">${esc(tags.join(" · "))}</small>` : "";
}

export function formatAttackDetails(a) {
  if (!a) return "";
  const typeLabels = { physical: "Physique", magic: "Magique", heal: "Soin", buff: "Soutien" };
  const dmgLabels = { blunt: "Contondant", slash: "Tranchant", pierce: "Perforant", fire: "Feu", ice: "Glace", wind: "Vent", earth: "Terre", darkness: "Ténèbres", magic: "Magique" };
  const details = [];

  const typeStr = typeLabels[a.type] || a.type;
  const dmgStr = a.damage ? (dmgLabels[a.damage] || a.damage) : null;
  if (dmgStr && dmgStr !== typeStr) {
    details.push(`Type : ${typeStr} (${dmgStr})`);
  } else {
    details.push(`Type : ${typeStr}`);
  }

  const stats = attackMasteryStats(save.run, a);
  const power = effectiveAttackPower(save.run, a, totals(), lifeExpectancy());
  if (!a.classId && (a.weapon || a.element)) details.push(`Niveau : ${stats.levelLabel}`);
  if (typeof a.power === "number") details.push(`Puissance : ${power}`);
  if (typeof a.accuracy === "number") details.push(`Précision : ${stats.accuracy}%`);
  details.push(`Coût : ${formatAttackCost(a)}`);
  if (a.weapon) details.push(`Arme : ${WEAPONS[a.weapon] || a.weapon}`);
  if (a.element) details.push(`Élément : ${ELEMENTS[a.element] || a.element}`);
  if (a.classId && CLASSES[a.classId]) details.push(`Classe : ${CLASSES[a.classId].name}`);
  if (a.defenseScaling) details.push(`Scaling Défense : ×${fmtNumber(a.defenseScaling)}`);
  if (a.knowledgeScaling) details.push(`Scaling Savoir : ×${fmtNumber(a.knowledgeScaling)}`);
  if (a.archiveMasteryScaling) details.push(`Scaling Archives : +${fmtNumber(a.archiveMasteryScaling)} / rang cumulé`);
  if (a.guardDamageMult) details.push(`Sous Protection : ×${fmtNumber(a.guardDamageMult)}`);
  if (a.status && a.status.length) {
    const stNames = a.status.map(s => STATUS[s] || s).join(", ");
    details.push(`Effets : ${stNames}`);
  }

  return `<div class="attack-info"><small class="muted">${details.join(" · ")}</small>${a.desc ? `<p class="attack-desc">${esc(a.desc)}</p>` : ""}</div>`;
}