import {
  STATS, STAT_LABELS, WEAPONS, ELEMENTS, ZONES, ATTACKS, RES_KEYS, MASTERY_DOMAINS, STATUS
} from "./game-data.js";
import { esc, fmtNumber, statName } from "./game-helpers.js";
import { save, combat, equippedBonuses } from "./state.js";
import { totals, masteryText } from "./formulas.js";
import { attackAvailability, classProgressionHistory, hasEquippedWeapon, attackMasteryStats, effectiveAttackPower } from "./progression.js";
import { zoneCard, effectiveAttackCost, attackTagsMarkup, formatAttackDetails } from "./ui-shared.js";

export function combatMarkup() {
  if (combat) return combatMarkupActive();
  return `<div class="panel"><h2>Combat et Exploration</h2><p class="muted">Choisissez une zone pour lancer immédiatement un combat ou partir en exploration.</p><div class="inline-actions"><label>Mode de combat<select id="combat-mode"><option value="manual">Manuel</option><option value="auto" ${localStorage.getItem("retry-combat-mode") === "auto" ? "selected" : ""}>Automatique</option></select></label></div><div class="zone-grid">${ZONES.map(zone => zoneCard(zone)).join("")}</div></div>`;
}

export function combatMarkupActive() {
  const c = combat;
  const e = c.enemy;
  const r = save.run;
  const equipped = r.equippedAttacks.filter(Boolean);
  const combatAttacks = equipped.length ? equipped : ["punch"];
  const enemyStatuses = (e.statuses || [])
    .map(s => typeof s === "string" ? (STATUS[s] || s) : `${STATUS[s.id] || s.id} (${s.duration} t.)`)
    .join(", ");
  const playerStatuses = (r.statuses || [])
    .map(s => typeof s === "string" ? (STATUS[s] || s) : `${STATUS[s.id] || s.id} (${s.duration} t.)`)
    .join(", ");
  const history = classProgressionHistory(r);
  const lockedAttacks = ATTACKS.filter(a => !r.learned.includes(a.id) && a.classId && !history.includes(a.classId));
  const lockedSection = lockedAttacks.length
    ? `<details class="locked-attacks-panel"><summary class="muted">Attaques verrouillées par classe (${lockedAttacks.length})</summary><div class="attack-grid">${lockedAttacks.map(a => lockedAttackCard(a)).join("")}</div></details>`
    : "";

  return `<div class="panel"><div class="combat-head"><div><h2>${e.name}</h2><p class="hp">PV ${fmtNumber(Math.max(0, e.hp))} / ${fmtNumber(e.maxHp)}</p><div class="bar"><i style="width:${Math.max(0, e.hp / e.maxHp * 100)}%"></i></div><p>Résistances : ${Object.entries(e.res).map(([k, v]) => `${statName(RES_KEYS[k])} ${fmtNumber(v)}%`).join(" · ")}</p><p class="enemy-statuses muted">Statuts : ${enemyStatuses ? esc(enemyStatuses) : "Aucun"}</p></div><div><h3>${esc(r.name)}</h3><p class="hp">PV ${fmtNumber(Math.ceil(r.hp))} / ${fmtNumber(r.maxHp)}</p><p class="mana">Mana ${fmtNumber(Math.ceil(r.mana))} / ${fmtNumber(Math.ceil(totals().maxMana))}</p><p class="muted">Or : <b>${fmtNumber(r.gold || 0)} po</b></p><p>Mode : <b>${c.mode === "auto" ? "Automatique" : "Manuel"}</b> · Tour ${fmtNumber(c.turn)}</p><p class="player-statuses muted">Statuts : ${playerStatuses ? esc(playerStatuses) : "Aucun"}</p></div></div>${c.mode === "manual" ? `<h3>Choisir une attaque</h3><div class="attack-grid">${combatAttacks.map(id => attackCard(ATTACKS.find(a => a.id === id))).join("")}</div>${lockedSection}` : `<div class="notice">L'automatisation choisit une attaque adaptée à vos PV, votre mana et les résistances ennemies.<br><button class="primary-button" data-auto-turn>Résoudre le tour automatique</button></div>`}<div class="battle-log">${c.log.map(x => `<p>${esc(x)}</p>`).join("")}</div></div>`;
}

export function attackCard(a) {
  if (!a) return '<article class="attack-card locked"><strong>Emplacement vide</strong><p>Aucune technique équipée.</p></article>';
  const cost = effectiveAttackCost(a);
  const stats = attackMasteryStats(save.run, a);
  const power = effectiveAttackPower(save.run, a, totals());
  const levelBadge = (!a.classId && (a.weapon || a.element)) ? ` · ${stats.levelLabel}` : "";
  const check = attackAvailability(save.run, a, cost);
  const lockNote = !check.available ? `<small class="danger">${esc(check.reasons.join(" · "))}</small>` : "";
  return `<article class="attack-card${check.available ? "" : " locked"}" data-attack-card="${a.id}"><strong>${esc(a.name)}${levelBadge}</strong><small>${a.damage || a.type} · puissance ${power} · Précision : ${stats.accuracy}% · ${a.goldCost ? `${a.goldCost} or` : `${cost} mana`}</small>${attackTagsMarkup(a)}<p>${esc(a.desc)}</p>${lockNote}<button class="mini-button" data-attack="${a.id}" ${check.available ? "" : "disabled"}>Utiliser</button></article>`;
}

export function lockedAttackCard(a) {
  const cost = effectiveAttackCost(a);
  const check = attackAvailability(save.run, a, cost);
  const lockReasons = check.reasons.filter(reason => !reason.startsWith("Mana insuffisant"));
  return `<article class="attack-card locked" data-locked-attack="${a.id}"><strong>${esc(a.name)} 🔒</strong><small>${a.damage || a.type} · puissance ${a.power} · Précision : ${a.accuracy}% · ${cost} mana</small>${attackTagsMarkup(a)}<small class="danger">${esc(lockReasons.join(" · ") || "Verrouillée")}</small></article>`;
}

export function statsMarkup() {
  const r = save.run;
  const tot = totals();
  const eq = equippedBonuses();
  const slots = r.equippedAttacks.map((id, index) => {
    if (!id) return `<article class="attack-slot" data-attack-slot="${index}"><span class="muted">Emplacement vide</span></article>`;
    const a = ATTACKS.find(atk => atk.id === id);
    const detailsHtml = a ? formatAttackDetails(a) : "";
    return `<article class="attack-slot" data-attack-slot="${index}"><header><strong>${a?.name || id}</strong><button class="mini-button" data-remove-attack-slot="${index}">Retirer</button></header>${detailsHtml}</article>`;
  }).join("");
  const learned = r.learned.map(id => {
    const a = ATTACKS.find(atk => atk.id === id);
    const equipped = r.equippedAttacks.includes(id);
    const attackName = a?.name || id;
    const detailsHtml = a ? formatAttackDetails(a) : "";
    const missingWeapon = a?.weapon && !hasEquippedWeapon(r, a.weapon)
      ? `<small class="danger">Arme requise non équipée : ${esc(WEAPONS[a.weapon] || a.weapon)}</small>`
      : "";
    return `<article class="attack-card" draggable="true" data-drag-attack="${id}"><header><strong>${attackName}</strong><small class="muted">${equipped ? "Déjà équipée" : "Glisser ou équiper automatiquement"}</small></header>${detailsHtml}${missingWeapon}<button class="mini-button" data-set-attack="${id}" ${equipped ? "disabled" : ""}>Équiper</button></article>`;
  }).join("");
  const detailedStats = [...STATS.map(([id, name]) => [id, name]), ...Object.entries(STAT_LABELS)];
  const detailed = detailedStats.map(([id, name]) =>
    `<div class="stat"><span>${name}</span><strong>${fmtNumber(tot[id] || 0)} (${fmtNumber(eq[id] || 0)})</strong></div>`
  ).join("");
  const techRows = Object.entries(r.techniqueMastery || {})
    .map(([id, d]) => `<tr><td>${MASTERY_DOMAINS[id]?.label || id}</td><td>${masteryText(typeof d === "object" ? d : { xp: d * 5 })}</td></tr>`)
    .join("");
  return `<div class="two-columns"><div class="panel"><h2>Statistiques de combat</h2><h3>Maîtrises d'armes</h3><table><tbody>${Object.entries(r.weaponMastery).map(([id, d]) => `<tr><td>${WEAPONS[id]}</td><td>${masteryText(d)}</td></tr>`).join("")}</tbody></table></div><div class="panel"><h2>Maîtrises élémentaires</h2><table><tbody>${Object.entries(r.elementMastery).map(([id, d]) => `<tr><td>${ELEMENTS[id]}</td><td>${masteryText(d)}</td></tr>`).join("")}</tbody></table><h3>Techniques</h3><table><tbody>${techRows}</tbody></table></div><div class="panel"><h2>Statistiques détaillées</h2><div class="stat-grid">${detailed}</div></div><div class="panel"><h2>Emplacements d'attaques</h2><p class="muted">Cliquez sur Équiper pour remplir le premier emplacement libre, ou glissez une attaque pour choisir sa position.</p><div class="attack-slots">${slots}</div><h3>Attaques apprises</h3><div class="attack-grid">${learned}</div></div></div>`;
}