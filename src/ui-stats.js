import { STATS, STAT_LABELS, WEAPONS, ELEMENTS, MASTERY_DOMAINS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { esc } from "./format.js";
import { save, equippedBonuses } from "./state.js";
import { fmtPassiveValues, totals } from "./formulas.js";
import { hasEquippedWeapon, level, masteryText } from "./progression.js";
import { formatAttackDetails } from "./ui-attacks.js";
import { statTile } from "./ui-shared.js";

function attackSlotMarkup(id, index) {
  if (!id) return `<article class="attack-slot is-empty" data-attack-slot="${index}"><span class="muted">Emplacement vide</span></article>`;
  const attack = attackById(id);
  return `<article class="attack-slot" data-attack-slot="${index}">
    <header><strong>${attack?.name || id}</strong><button class="secondary-button mini-button" type="button" data-remove-attack-slot="${index}">Retirer</button></header>
    ${formatAttackDetails(attack)}
  </article>`;
}

function learnedAttackMarkup(id) {
  const r = save.run;
  const attack = attackById(id);
  const equipped = r.equippedAttacks.includes(id);
  const missingWeapon = attack?.weapon && !hasEquippedWeapon(r, attack.weapon)
    ? `<small class="danger">Arme requise non équipée : ${esc(WEAPONS[attack.weapon] || attack.weapon)}</small>`
    : "";
  return `<article class="attack-card" draggable="true" data-drag-attack="${id}">
    <header><strong>${attack?.name || id}</strong>${equipped ? '<span class="tag">Équipée</span>' : ""}</header>
    ${formatAttackDetails(attack)}${missingWeapon}
    <button class="mini-button" type="button" data-set-attack="${id}" ${equipped ? "disabled" : ""}>Équiper</button>
  </article>`;
}

function activePassive(id, data) {
  const rank = level(data?.xp || 0);
  if (rank <= 0) return "Aucun bonus actif";
  return fmtPassiveValues(Object.fromEntries(
    Object.entries(MASTERY_DOMAINS[id]?.passive || {}).map(([key, value]) => [key, +(value * rank).toFixed(2)])
  ));
}

function masteryTable(title, masteries, labelOf, showPassive = true) {
  const rows = Object.entries(masteries || {}).map(([id, data]) => `<tr>
    <td>${labelOf(id)}</td><td>${masteryText(data)}</td>
    ${showPassive ? `<td><small class="muted">${esc(activePassive(id, data))}</small></td>` : ""}
  </tr>`).join("");
  return `<section class="category"><h3>${title}</h3><div class="table-wrap"><table><tbody>${rows}</tbody></table></div></section>`;
}

export function statsMarkup() {
  const r = save.run;
  const total = totals();
  const equipment = equippedBonuses();
  const tiles = [...STATS, ...Object.entries(STAT_LABELS)]
    .map(([id, name]) => statTile(name, total[id] || 0, equipment[id] || 0))
    .join("");

  return `<div class="panel">
    <h2>Emplacements d'attaques</h2>
    <p class="muted">« Équiper » remplit le premier emplacement libre. Vous pouvez aussi glisser une attaque vers l'emplacement voulu.</p>
    <div class="attack-slots">${r.equippedAttacks.map(attackSlotMarkup).join("")}</div>
    <section class="category"><h3>Attaques apprises</h3><div class="attack-grid">${r.learned.map(learnedAttackMarkup).join("")}</div></section>
  </div>
  <div class="panel">
    <h2>Statistiques détaillées</h2>
    <p class="muted">Valeur totale, puis bonus d'équipement entre parenthèses.</p>
    <div class="stat-grid">${tiles}</div>
  </div>
  <div class="panel">
    <h2>Maîtrises</h2>
    <div class="two-columns">
      ${masteryTable("Armes", r.weaponMastery, id => WEAPONS[id])}
      <div>
        ${masteryTable("Éléments", r.elementMastery, id => ELEMENTS[id])}
        ${masteryTable("Techniques", r.techniqueMastery, id => MASTERY_DOMAINS[id]?.label || id, false)}
      </div>
    </div>
  </div>`;
}
