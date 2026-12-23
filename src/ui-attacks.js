import { CLASSES, WEAPONS, ELEMENTS, STATUS } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { save } from "./state.js";
import { totals, inheritedBonuses, lifeExpectancy } from "./formulas.js";
import { allyCostMultiplier, attackAvailability, attackMasteryStats, effectiveAttackPower, scaledAllyCost } from "./progression.js";

const ATTACK_TYPE_LABELS = { physical: "Physique", magic: "Magique", heal: "Soin", buff: "Soutien" };
export const DAMAGE_LABELS = { blunt: "Contondant", slash: "Tranchant", pierce: "Perforant", fire: "Feu", ice: "Glace", wind: "Vent", earth: "Terre", darkness: "Ténèbres", magic: "Magique" };

function attackKindLabel(a) {
  return DAMAGE_LABELS[a.damage] || ATTACK_TYPE_LABELS[a.type] || a.type;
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
  const details = [];

  const typeStr = ATTACK_TYPE_LABELS[a.type] || a.type;
  const dmgStr = a.damage ? (DAMAGE_LABELS[a.damage] || a.damage) : null;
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

export function attackCard(a) {
  if (!a) return '<article class="attack-card locked"><strong>Emplacement vide</strong><p>Aucune technique équipée.</p></article>';
  const cost = effectiveAttackCost(a);
  const stats = attackMasteryStats(save.run, a);
  const power = effectiveAttackPower(save.run, a, totals(), lifeExpectancy());
  const levelBadge = (!a.classId && (a.weapon || a.element)) ? ` · ${stats.levelLabel}` : "";
  const scalingNotes = [];
  if (a.defenseScaling) scalingNotes.push(`Déf. ×${fmtNumber(a.defenseScaling)}`);
  if (a.knowledgeScaling) scalingNotes.push(`Sav. ×${fmtNumber(a.knowledgeScaling)}`);
  if (a.archiveMasteryScaling) scalingNotes.push(`Archives +${fmtNumber(a.archiveMasteryScaling)}/rang`);
  if (a.guardDamageMult) scalingNotes.push(`Protection ×${fmtNumber(a.guardDamageMult)}`);
  const scalingBadge = scalingNotes.length ? `<small class="muted">${esc(scalingNotes.join(" · "))}</small>` : "";
  const check = attackAvailability(save.run, a, cost);
  const lockNote = !check.available ? `<small class="danger">${esc(check.reasons.join(" · "))}</small>` : "";
  return `<article class="attack-card${check.available ? "" : " locked"}" data-attack-card="${a.id}"><strong>${esc(a.name)}${levelBadge}</strong><small>${attackKindLabel(a)} · puissance ${power} · Précision : ${stats.accuracy}% · ${formatAttackCost(a)}</small>${scalingBadge}${attackTagsMarkup(a)}<p>${esc(a.desc)}</p>${lockNote}<button class="mini-button" data-attack="${a.id}" ${check.available ? "" : "disabled"}>Utiliser</button></article>`;
}

export function lockedAttackCard(a) {
  const cost = effectiveAttackCost(a);
  const check = attackAvailability(save.run, a, cost);
  const lockReasons = check.reasons.filter(reason => !reason.startsWith("Mana insuffisant"));
  return `<article class="attack-card locked" data-locked-attack="${a.id}"><strong>${esc(a.name)} 🔒</strong><small>${attackKindLabel(a)} · puissance ${a.power} · Précision : ${a.accuracy}% · ${formatAttackCost(a)}</small>${attackTagsMarkup(a)}<small class="danger">${esc(lockReasons.join(" · ") || "Verrouillée")}</small></article>`;
}

export function companionAttackCard(a, ally) {
  if (!a) return "";
  const cost = scaledAllyCost(a.mana || 0, save.run);
  const hasDiscount = allyCostMultiplier(save.run) < 1 && (a.mana || 0) > 0;
  const hasMana = ally.mana >= cost;
  const power = ally.isElemental
    ? Math.round((a.power || 0) * (1 + (ally.affinityLevel || 0) * 0.15))
    : (a.power || 0);
  return `<article class="attack-card${hasMana ? "" : " locked"}" data-attack-card="${a.id}">
    <strong>${esc(a.name)}</strong>
    <small>${attackKindLabel(a)} · puissance ${power} · Précision : ${a.accuracy || 92}% · ${fmtNumber(cost)} mana${hasDiscount ? " (-25 %)" : ""}</small>
    ${attackTagsMarkup(a)}
    <p>${esc(a.desc)}</p>
    ${hasMana ? "" : `<small class="danger">Mana insuffisant (${fmtNumber(cost)} requis)</small>`}
    <button class="mini-button" data-attack="${a.id}" ${hasMana ? "" : "disabled"}>Utiliser</button>
  </article>`;
}
