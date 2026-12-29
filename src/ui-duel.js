import { STATUS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { esc, fmtNumber } from "./format.js";
import { combat, qty } from "./state.js";
import { bagConsumables, effectText } from "./consumables.js";
import { computeAttackStatsForAlly } from "./combat-damage.js";
import { duelSide, duelUnit } from "./combat-duel.js";
import { gaugeMarkup } from "./ui-shared.js";

const points = value => fmtNumber(Math.max(0, Math.ceil(value)));

function duelistMarkup(unit, mine, active) {
  const statuses = (unit.statuses || []).map(s => `${STATUS[s.id] || s.id} (${s.duration} t.)`).join(", ");
  return `<article class="unit ${mine ? "self" : "foe"}${active ? " unit-active-turn" : ""}" data-unit-uid="${unit.uid}">
    <header><b>${esc(unit.name)}</b><span class="type">${mine ? "Vous" : "Adversaire"}</span><span class="muted">Vit. ${points(unit.speed)} · Déf. ${points(unit.defense)}</span></header>
    <div class="unit-gauges">${gaugeMarkup("PV", unit.hp, unit.maxHp, "hp", points)}${gaugeMarkup("Mana", unit.mana, unit.maxMana, "mana", points)}</div>
    <small class="${statuses ? "" : "no-status"}">Statuts : ${statuses ? `<b>${esc(statuses)}</b>` : "Aucun"}</small>
  </article>`;
}

function choicesMarkup(unit, foeName, myTurn) {
  if (!myTurn) return `<p class="notice partner" role="status">En attente de l'action de <b>${esc(foeName)}</b>…</p>`;
  const attacks = unit.attacks.map((id, i) => {
    const attack = attackById(id);
    const { stats, cost, check } = computeAttackStatsForAlly(unit, attack);
    const detail = check.available ? `Puissance ${fmtNumber(stats.power)} · ${fmtNumber(cost)} mana` : check.reasons[0] || "Indisponible";
    return `<button type="button" class="duel-attack" data-attack="${id}" data-key="${"azer"[i] || ""}"${check.available ? "" : " disabled"}><b>${esc(attack.name)}</b><small>${esc(detail)}</small></button>`;
  });
  const items = bagConsumables().map(
    entry => `<button type="button" class="mini" data-combat-use="${entry.id}">${esc(entry.name)} ×${fmtNumber(qty(entry.id))} <span class="muted">${effectText(entry.id)}</span></button>`
  );
  return `<h2>Votre tour — choisir une attaque</h2><div class="attack-grid">${attacks.join("")}</div>
    ${items.length ? `<details class="combat-items" data-keep-open="combat-items"><summary>Objets (${items.length}) · un objet prend le tour</summary><div class="chips">${items.join("")}</div></details>` : ""}`;
}

export function duelMarkup() {
  const c = combat;
  const me = duelSide();
  const other = me === "host" ? "guest" : "host";
  const [mine, foe] = [duelUnit(c, me), duelUnit(c, other)];
  return `<div class="fight">
    <div class="fight-bar"><b>${esc(c.zone.name)}</b><span class="muted">Tour ${fmtNumber(c.turn)}</span><span class="partner-link">Le perdant meurt</span></div>
    <div class="camps">
      <div><h2>Vous</h2>${duelistMarkup(mine, true, c.turnSide === me)}</div>
      <div><h2>Adversaire</h2>${duelistMarkup(foe, false, c.turnSide === other)}</div>
    </div>
    <section class="choices">${choicesMarkup(mine, foe.name, c.turnSide === me)}</section>
  </div>`;
}
