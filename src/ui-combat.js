import { STATUS } from "./game-data.js";
import { attackById } from "./catalog.js";
import { esc, fmtNumber } from "./format.js";
import { save, combat, qty } from "./state.js";
import { bagConsumables, effectText } from "./consumables.js";
import { coopState } from "./coop.js";
import { isGuestControlled, isPlayerUnit } from "./combat-units.js";
import { attackCard, companionAttackCard, DAMAGE_LABELS } from "./ui-attacks.js";
import { gaugeMarkup } from "./ui-shared.js";

const ATTACK_KEYS = "azer";
const fmtPoints = value => fmtNumber(Math.max(0, Math.ceil(value)));

function formatStatuses(list) {
  return (list || [])
    .map(s => {
      if (typeof s === "string") return STATUS[s] || s;
      const levelSuffix = s.id === "poison" ? ` niv. ${s.level || 1}` : "";
      return `${STATUS[s.id] || s.id}${levelSuffix} (${s.duration} t.)`;
    })
    .join(", ");
}

const deltaMarkup = delta => `<b class="delta ${delta > 0 ? "good" : "danger"}">${delta > 0 ? "+" : "−"}${fmtNumber(Math.abs(delta))}</b>`;

/** Dernière variation de PV subie, tant qu'elle date du tour en cours ou du précédent. */
const lastHitMarkup = (unit, turn) => (unit.lastHit?.turn >= turn - 1 ? deltaMarkup(unit.lastHit.delta) : "");

function unitType(ally) {
  if (ally.isPlayer) return "Vous";
  if (ally.isGuest) return "Joueur 2";
  const kind = ally.isElemental ? "Invocation" : "Mercenaire";
  return ally.owner === "guest" ? `${kind} J2` : kind;
}

/** À deux, chacun ne commande que son personnage et ses alliés. */
const isMine = (unit, c) => !c.isCoop || isGuestControlled(unit) === (coopState.role === "guest");

function unitClasses(unit, c) {
  return [
    c.actingId === unit.uid ? "unit-acting" : "",
    c.lastTargetId === unit.uid ? "unit-targeted" : "",
    unit.hp <= 0 ? "unit-down" : ""
  ].filter(Boolean).join(" ");
}

/** Ce qu'une unité a fait à son dernier tour : cibles et effets, ou l'absence d'effet. */
function actionEffects({ offensive, effects, name }) {
  if (!effects.length) {
    if (name === "Tour perdu") return "<span>n'a pas pu agir</span>";
    return `<span>${offensive ? "sans effet" : "se protège"}</span>`;
  }
  return effects.map(effect => `<span><span>→ ${esc(effect.self ? "soi-même" : effect.name)}</span> ${deltaMarkup(effect.delta)}</span>`).join("");
}

/** Déroulé du tour : chaque unité dans l'ordre de vitesse, ce qu'elle vient de faire et à qui c'est le tour. */
function roundMarkup(c) {
  const steps = (c.turnQueue || []).map((entry, index) => {
    const unit = (entry.side === "ally" ? c.allies : c.enemies)[entry.index];
    if (!unit) return "";
    const played = index < c.queueIndex;
    const current = index === c.queueIndex;
    if (!played && unit.hp <= 0) return "";
    const state = current ? "now" : played ? "done" : "next";
    const act = unit.lastAct;
    const fresh = act?.turn === c.turn;
    const status = current ? (c.isStepping || unit.auto ? " agit…" : " à jouer") : "";
    const body = act
      ? `<span class="act">${fresh ? "" : "avant : "}${esc(act.name)}</span><span class="effects">${actionEffects(act)}</span>`
      : `<span class="act">${current ? "" : "attend son tour"}</span>`;
    const side = entry.side === "enemy" ? "foe" : unit.isGuest ? "partner" : unit.isPlayer ? "self" : "ally";
    return `<li class="${side} ${state}"><b>${index + 1}. ${esc(unit.name)}<em>${status}</em></b>${body}</li>`;
  });
  return `<ol class="round" aria-label="Déroulé du tour, par ordre de vitesse">${steps.join("")}</ol>`;
}

function allyMarkup(ally, idx, c) {
  const canToggleAuto = isMine(ally, c);
  const active = c.waitingForAllyIndex === idx && !c.isStepping;
  const statuses = formatStatuses(ally.statuses);
  return `<article class="unit ${ally.isGuest ? "partner" : ally.isPlayer ? "self" : "ally"} ${unitClasses(ally, c)}${active ? " unit-active-turn" : ""}" data-unit-uid="${ally.uid}">
    <header><b>${esc(ally.name)}</b><span class="type">${unitType(ally)}</span><span class="muted">Vit. ${fmtNumber(ally.speed)}</span>${lastHitMarkup(ally, c.turn)}
      <button type="button" class="crew-auto" data-toggle-ally-auto="${esc(ally.id)}"${canToggleAuto ? "" : " disabled"}>Auto : ${ally.auto ? "ON" : "OFF"}</button></header>
    <div class="unit-gauges">${gaugeMarkup("PV", ally.hp, ally.maxHp, "hp", fmtPoints)}${gaugeMarkup("Mana", ally.mana, ally.maxMana, "mana", fmtPoints)}</div>
    <small class="${ally.isPlayer ? "player-statuses" : "ally-statuses"}${statuses ? "" : " no-status"}">Statuts : ${statuses ? `<b>${esc(statuses)}</b>` : "Aucun"}</small>
  </article>`;
}

function resistanceText(enemy, matches) {
  return Object.entries(enemy.res || {})
    .filter(([, value]) => matches(value))
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .map(([type, value]) => `${DAMAGE_LABELS[type] || type} ${fmtNumber(value)}%`)
    .join(", ");
}

function enemyMarkup(enemy, idx, c) {
  const down = enemy.hp <= 0;
  const selected = c.selectedTarget === idx && !down;
  const statuses = formatStatuses(enemy.statuses);
  const weak = resistanceText(enemy, value => value < 0);
  const strong = resistanceText(enemy, value => value > 0);
  return `<article class="unit foe ${unitClasses(enemy, c)}${selected ? " is-selected" : ""}" data-enemy-index="${idx}" data-unit-uid="${enemy.uid}">
    <header><b>${esc(enemy.name)}</b><span class="muted">Vit. ${fmtNumber(enemy.speed)} · Déf. ${fmtNumber(enemy.defense)}</span>${lastHitMarkup(enemy, c.turn)}
      <button type="button" class="target" data-select-target="${idx}" data-key="${idx + 1}" aria-pressed="${selected}"${down ? " disabled" : ""}>${selected ? "Cible active" : "Cibler"} <kbd>${idx + 1}</kbd></button></header>
    <div class="unit-gauges">${gaugeMarkup("PV", enemy.hp, enemy.maxHp, "hp", fmtPoints)}</div>
    <small>${weak ? `<b class="good">Craint ${weak}</b>` : "Aucune faiblesse"}${strong ? `<span class="resist"> · Résiste ${strong}</span>` : ""}</small>
    <small class="${idx === 0 ? "enemy-statuses" : "enemy-statuses-extra"}${statuses ? "" : " no-status"}">Statuts : ${statuses ? `<b>${esc(statuses)}</b>` : "Aucun"}</small>
  </article>`;
}

function choicesMarkup(c) {
  const index = c.waitingForAllyIndex;
  const active = Number.isInteger(index) ? c.allies[index] : null;
  if (c.isStepping || !active) return '<p class="notice" role="status">Tour en cours…</p>';

  if (!isMine(active, c)) return `<p class="notice partner" role="status">En attente de l'action de <b>${esc(active.name)}</b>…</p>`;
  if (active.auto) {
    return `<p class="notice">L'automatisation contrôle <b>${esc(active.name)}</b>. <button type="button" class="primary-button" data-auto-turn>Résoudre le tour automatique</button></p>`;
  }

  const own = isPlayerUnit(active);
  const known = (own ? save.run.equippedAttacks : active.attacks).filter(Boolean);
  const target = c.enemies[c.selectedTarget]?.hp > 0 ? c.enemies[c.selectedTarget] : c.enemies.find(e => e.hp > 0);
  const cards = (known.length ? known : ["punch"]).map((id, i) => {
    const attack = attackById(id);
    const key = ATTACK_KEYS[i] || "";
    return own ? attackCard(attack, { target, key }) : companionAttackCard(attack, active, { target, key });
  });
  return `<h2>Tour de ${esc(active.name)} — Choisir une attaque${target ? ` <span class="muted">sur ${esc(target.name)}</span>` : ""}</h2><div class="attack-grid">${cards.join("")}</div>${own ? itemsMarkup() : ""}`;
}

/** Sac ouvert en combat : utiliser un consommable prend le tour. */
function itemsMarkup() {
  const buttons = bagConsumables().map(
    entry => `<button type="button" class="mini" data-combat-use="${entry.id}">${esc(entry.name)} ×${fmtNumber(qty(entry.id))} <span class="muted">${effectText(entry.id)}</span></button>`
  );
  return `<details class="combat-items" data-keep-open="combat-items"><summary>Objets (${buttons.length}) · un objet prend le tour</summary>
    <div class="chips">${buttons.join("") || '<p class="empty">Aucun consommable dans le sac.</p>'}</div></details>`;
}

export function combatMarkup() {
  const c = combat;
  const fullAuto = c.allies.every(ally => ally.auto);
  const auto = c.isCoop
    ? ""
    : `<button type="button" class="full-auto${fullAuto ? " active" : ""}" data-full-auto="${fullAuto ? "off" : "on"}" data-key="p" aria-pressed="${fullAuto}"><kbd>P</kbd> ${fullAuto ? "Reprendre la main" : "Tout en auto"}</button>`;
  const partner = c.isCoop ? `<span class="partner-link">2J · ${esc(coopState.remoteSnapshot?.name || "Partenaire")}</span>` : "";
  return `<div class="fight">
    <div class="fight-bar"><b>${esc(c.zone?.name || "Combat")}</b><span class="muted">Tour ${fmtNumber(c.turn)}</span>${partner}${auto}</div>
    ${roundMarkup(c)}
    <div class="camps">
      <div><h2>Votre camp</h2>${c.allies.map((ally, i) => allyMarkup(ally, i, c)).join("")}</div>
      <div><h2>Ennemis</h2>${c.enemies.map((enemy, i) => enemyMarkup(enemy, i, c)).join("")}</div>
    </div>
    <section class="choices">${choicesMarkup(c)}</section>
  </div>`;
}

export function battleLogMarkup() {
  return `<header><h2>Journal du combat</h2></header><div class="battle-log scroll" data-keep-scroll="battle" tabindex="0" role="log" aria-label="Journal du combat">${combat.log.map(line => `<p>${esc(line)}</p>`).join("")}</div>`;
}
