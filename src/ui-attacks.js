import { CLASSES, WEAPONS, ELEMENTS, STATUS } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { combat, save } from "./state.js";
import { coopState } from "./coop.js";
import { totals, inheritedBonuses, lifeExpectancy } from "./formulas.js";
import { allyCostMultiplier, attackAvailability, attackMasteryStats, effectiveAttackPower } from "./progression.js";
import { allyHitChance, baseAllyDamage, computeAttackStatsForAlly } from "./combat-damage.js";

const ATTACK_TYPE_LABELS = { physical: "Physique", magic: "Magique", heal: "Soin", buff: "Soutien" };
export const DAMAGE_LABELS = { blunt: "Contondant", slash: "Tranchant", pierce: "Perforant", fire: "Feu", ice: "Glace", wind: "Vent", earth: "Terre", darkness: "Ténèbres", magic: "Magique" };

function attackKindLabel(a) {
  return DAMAGE_LABELS[a.damage] || ATTACK_TYPE_LABELS[a.type] || a.type;
}

/** Dégâts attendus sur la cible, hors critique et hasard, et efficacité de l'attaque contre elle. */
function forecastMarkup(ally, a, target) {
  if (a.type === "heal") return '<span class="forecast">Soin</span>';
  if (a.type === "buff" || !target || !ally) return "";
  const context = computeAttackStatsForAlly(ally, a);
  const { damage, resist } = baseAllyDamage(ally, target, a, context);
  const chance = Math.max(0, Math.min(100, Math.round(allyHitChance(ally, target, context))));
  const verdict = resist < 0 ? ["good", "Efficace"] : resist >= 30 ? ["danger", "Résisté"] : ["", ""];
  return `<span class="forecast" title="Dégâts attendus, hors critique · ${chance} % de toucher">≈ ${fmtNumber(Math.max(1, Math.round(damage)) * (a.hits || 1))} <small class="${verdict[0]}">${verdict[1]}</small></span>`;
}

const useAttackButton = (a, key, available) =>
  `<button type="button" class="mini-button" data-attack="${a.id}"${key ? ` data-key="${key}"` : ""}${available ? "" : " disabled"}>${key ? `<kbd>${key.toUpperCase()}</kbd> ` : ""}Utiliser</button>`;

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
    const names = a.status.map(s => STATUS[s.id || s] || s).join(", ");
    tags.push(`Effet : ${names}`);
  }
  if (a.target === "all") tags.push(a.type === "buff" ? "Toute l'équipe" : "Tous les ennemis");
  if (a.hits > 1) tags.push(`${a.hits} frappes`);
  if (a.lifesteal) tags.push(`Vol de vie : ${Math.round(a.lifesteal * 100)} %`);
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

export function attackCard(a, { target = null, key = "" } = {}) {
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
  const player = combat?.allies.find(ally => (coopState.role === "guest" ? ally.isGuest : ally.isPlayer));
  const lockNote = !check.available ? `<small class="danger">${esc(check.reasons.join(" · "))}</small>` : "";
  return `<article class="attack-card${check.available ? "" : " locked"}" data-attack-card="${a.id}"><strong>${esc(a.name)}${levelBadge}</strong><small>${attackKindLabel(a)} · puissance ${power} · Précision : ${stats.accuracy}% · ${formatAttackCost(a)}</small>${scalingBadge}${attackTagsMarkup(a)}<p>${esc(a.desc)}</p>${lockNote}${useAttackButton(a, key, check.available)}${forecastMarkup(player, a, target)}</article>`;
}

export function companionAttackCard(a, ally, { target = null, key = "" } = {}) {
  if (!a) return "";
  const { cost, stats, check } = computeAttackStatsForAlly(ally, a);
  const hasDiscount = allyCostMultiplier(save.run) < 1 && (a.mana || 0) > 0;
  const hpCost = a.hpCost ? ` + ${fmtNumber(Math.max(1, Math.round(ally.maxHp * a.hpCost)))} PV` : "";
  return `<article class="attack-card${check.available ? "" : " locked"}" data-attack-card="${a.id}">
    <strong>${esc(a.name)}</strong>
    <small>${attackKindLabel(a)} · puissance ${stats.power} · Précision : ${stats.accuracy}% · ${fmtNumber(cost)} mana${hasDiscount ? " (-25 %)" : ""}${hpCost}</small>
    ${attackTagsMarkup(a)}
    <p>${esc(a.desc)}</p>
    ${check.available ? "" : `<small class="danger">${esc(check.reasons.join(" · "))}</small>`}
    ${useAttackButton(a, key, check.available)}${forecastMarkup(ally, a, target)}
  </article>`;
}
