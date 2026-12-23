import { ATTACKS, COMPANIONS, ELEMENTALS, STATUS, ZONES } from "./game-data.js";
import { attackById, companionById, elementalById } from "./catalog.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { save, combat } from "./state.js";
import { classProgressionHistory, elementalStats, allyCostMultiplier, scaledAllyCost } from "./progression.js";
import { isZoneLocked } from "./activities.js";
import { coopState } from "./coop.js";
import { attackCard, companionAttackCard, DAMAGE_LABELS, lockedAttackCard } from "./ui-attacks.js";
import { coopPanelMarkup } from "./ui-coop.js";
import { meterMarkup, zoneCard } from "./ui-shared.js";

function companionSelectorMarkup() {
  const r = save.run;
  const unlocked = r.unlockedCompanions || [];
  const unlockedElems = r.unlockedElementals || [];
  const hiredCompanions = COMPANIONS.filter(c => unlocked.includes(c.id));
  const boundElementals = ELEMENTALS.filter(e => unlockedElems.includes(e.id));
  const selected = (r.selectedCompanions || []).filter(id => unlocked.includes(id));
  const selectedElems = (r.selectedElementals || []).filter(id => unlockedElems.includes(id));
  const totalSelected = selected.length + selectedElems.length;
  const hasStrategistDiscount = allyCostMultiplier(r) < 1;
  const discountTag = hasStrategistDiscount ? ' <span class="tag">Stratège -25 %</span>' : "";
  const totalUpkeep = selected.reduce((sum, id) => {
    const comp = companionById(id);
    return sum + scaledAllyCost(comp?.combatCost || 0, r);
  }, 0);
  const totalManaUpkeep = selectedElems.reduce((sum, id) => {
    const elem = elementalById(id);
    return sum + (elem ? elementalStats(elem, r).combatManaCost : 0);
  }, 0);

  if (!hiredCompanions.length && !boundElementals.length) {
    return `<div class="panel">
      <h2>Alliés et invocations (0)</h2>
      <p class="muted">Aucun mercenaire engagé ni élémentaire lié pour cette vie. Rendez-vous dans l'onglet <b>Commerce</b> pour recruter des mercenaires ou invoquer des élémentaires.</p>
    </div>`;
  }

  const mercenaryCards = hiredCompanions.map(c => {
    const isSelected = selected.includes(c.id);
    const isAuto = typeof r.allyAutoModes?.[c.id] === "boolean" ? r.allyAutoModes[c.id] : c.auto;
    const combatCost = scaledAllyCost(c.combatCost || 0, r);
    return `<article class="zone-card${isSelected ? " selected-card" : ""}">
      <header><strong>${esc(c.name)}</strong><span class="tag">${esc(c.role)} · Vit. ${c.speed}</span></header>
      <p>${esc(c.description)}<br><small class="muted">PV ${c.maxHp} · Mana ${c.maxMana} · Déf. ${c.defense} · Solde : <b>${fmtGold(combatCost)}/combat</b>${hasStrategistDiscount ? " (-25 %)" : ""}</small></p>
      <div class="inline-actions">
        <button class="mini-button" data-toggle-companion="${c.id}">${isSelected ? "Retirer" : "Embarquer"}</button>
        <button class="secondary-button mini-button" data-toggle-ally-auto="${c.id}">Auto : ${isAuto ? "ON" : "OFF"}</button>
      </div>
    </article>`;
  }).join("");

  const elementalCards = boundElementals.map(el => {
    const st = elementalStats(el, r);
    const isSelected = selectedElems.includes(el.id);
    const isAuto = typeof r.allyAutoModes?.[el.id] === "boolean" ? r.allyAutoModes[el.id] : el.auto;
    return `<article class="zone-card${isSelected ? " selected-card" : ""}">
      <header><strong>${esc(el.name)}</strong><span class="tag">${esc(st.affinityLabel)} (niv. ${st.affinityLevel}) · Vit. ${st.speed}</span></header>
      <p>${esc(el.description)}<br><small class="muted">PV ${fmtNumber(st.maxHp)} · Mana ${fmtNumber(st.maxMana)} · Puiss. mag. ${fmtNumber(st.magicPower)} · Déf. ${fmtNumber(st.defense)} · Coût : <b>${fmtNumber(st.combatManaCost)} mana/combat</b>${hasStrategistDiscount ? " (-25 %)" : ""}</small></p>
      <div class="inline-actions">
        <button class="mini-button" data-toggle-elemental="${el.id}">${isSelected ? "Retirer" : "Invoquer au combat"}</button>
        <button class="secondary-button mini-button" data-toggle-ally-auto="${el.id}">Auto : ${isAuto ? "ON" : "OFF"}</button>
      </div>
    </article>`;
  }).join("");

  return `<div class="panel">
    <h2>Alliés et invocations (${totalSelected})${discountTag}</h2>
    <p class="muted">Sélectionnez les alliés (mercenaires ou élémentaires) qui combattront à vos côtés. Coût par combat : <b>${fmtGold(totalUpkeep)}</b> (Or : <b>${fmtGold(r.gold || 0)}</b>) · <b>${fmtNumber(totalManaUpkeep)} mana</b> (Mana : <b>${fmtNumber(Math.floor(r.mana || 0))}</b>).</p>
    <div class="zone-grid">${mercenaryCards}${elementalCards}</div>
  </div>`;
}

export function combatMarkup() {
  if (combat) return combatMarkupActive();
  const open = ZONES.filter(zone => !isZoneLocked(zone));
  const locked = ZONES.filter(zone => isZoneLocked(zone));
  const lockedMarkup = locked.length
    ? `<details class="fold" data-keep-open="locked-zones"><summary>Zones verrouillées (${locked.length})</summary><div class="zone-grid">${locked.map(zoneCard).join("")}</div></details>`
    : "";
  return `<div class="panel">
    <h2>Combat et exploration</h2>
    <p class="muted">Combattre affronte immédiatement les ennemis de la zone. Explorer récolte des ressources sans risque de combat.</p>
    <div class="zone-grid">${open.map(zoneCard).join("")}</div>
    ${lockedMarkup}
  </div>${companionSelectorMarkup()}${coopPanelMarkup()}`;
}

const fmtPoints = value => fmtNumber(Math.max(0, Math.ceil(value)));

function formatStatuses(list) {
  return (list || [])
    .map(s => {
      if (typeof s === "string") return STATUS[s] || s;
      const label = STATUS[s.id] || s.id;
      const levelSuffix = s.id === "poison" ? ` niv. ${s.level || 1}` : "";
      return `${label}${levelSuffix} (${s.duration} t.)`;
    })
    .join(", ");
}

function allyCardMarkup(ally, idx, c) {
  const isActing = c.actingId === ally.uid;
  const isTargeted = c.lastTargetId === ally.uid;
  const isDown = ally.hp <= 0;
  const isActiveTurn = c.waitingForAllyIndex === idx && !c.isStepping;
  const statusStr = formatStatuses(ally.statuses);
  const statusClass = ally.isPlayer ? "player-statuses muted" : "ally-statuses muted";
  const canToggleAuto = !(
    c.isCoop &&
    ((coopState.role === "host" && ally.isGuest) || (coopState.role === "guest" && !ally.isGuest))
  );

  return `<article class="combat-unit-card${isActing ? " unit-acting" : ""}${isTargeted ? " unit-targeted" : ""}${isActiveTurn ? " unit-active-turn" : ""}${isDown ? " unit-down" : ""}" data-unit-uid="${ally.uid}">
    <header>
      <strong>${esc(ally.name)}</strong>
      <button class="secondary-button mini-button" data-toggle-ally-auto="${esc(ally.id)}" ${canToggleAuto ? "" : "disabled"}>Auto : ${ally.auto ? "ON" : "OFF"}</button>
    </header>
    ${meterMarkup("PV", ally.hp, ally.maxHp, "hp", fmtPoints)}
    ${meterMarkup("Mana", ally.mana, ally.maxMana, "mana", fmtPoints)}
    <p class="muted">Vitesse ${fmtNumber(ally.speed)}${ally.isPlayer ? ` · Or : <b>${fmtGold(save.run.gold || 0)}</b>` : ""}</p>
    <p class="${statusClass}">Statuts : ${statusStr ? esc(statusStr) : "Aucun"}</p>
  </article>`;
}

function enemyCardMarkup(e, idx, c) {
  const isActing = c.actingId === e.uid;
  const isTargeted = c.lastTargetId === e.uid;
  const isSelected = c.selectedTarget === idx && e.hp > 0;
  const isDown = e.hp <= 0;
  const statusStr = formatStatuses(e.statuses);
  const statusClass = idx === 0 ? "enemy-statuses muted" : "enemy-statuses-extra muted";
  const resistances = Object.entries(e.res || {})
    .filter(([, value]) => value)
    .map(([type, value]) => `<span class="${value < 0 ? "good" : ""}">${DAMAGE_LABELS[type] || type} ${fmtNumber(value)}%</span>`)
    .join(" · ") || "aucune";

  return `<article class="combat-unit-card${isActing ? " unit-acting" : ""}${isTargeted ? " unit-targeted" : ""}${isSelected ? " is-selected" : ""}${isDown ? " unit-down" : ""}" data-enemy-index="${idx}" data-unit-uid="${e.uid}">
    <header>
      <strong>${esc(e.name)}</strong>
      <button class="secondary-button mini-button" data-select-target="${idx}" ${isDown ? "disabled" : ""}>${isSelected ? "Cible active" : "Cibler"}</button>
    </header>
    ${meterMarkup("PV", e.hp, e.maxHp, "hp", fmtPoints)}
    <p class="muted">Vitesse ${fmtNumber(e.speed)} · Défense ${fmtNumber(e.defense)}</p>
    <p class="muted"><small>Résistances : ${resistances}</small></p>
    <p class="${statusClass}">Statuts : ${statusStr ? esc(statusStr) : "Aucun"}</p>
  </article>`;
}

export function combatMarkupActive() {
  const c = combat;
  const r = save.run;
  const allies = c.allies || [];
  const enemies = c.enemies || [];

  const queuePreview = (c.turnQueue || [])
    .slice(c.queueIndex || 0, (c.queueIndex || 0) + 5)
    .map(entry => {
      const u = entry.side === "ally" ? allies[entry.index] : enemies[entry.index];
      return u && u.hp > 0 ? `${u.name} (${Math.round(entry.speed)})` : null;
    })
    .filter(Boolean)
    .join(" → ");

  const activeIdx = c.waitingForAllyIndex;
  const activeAlly = Number.isInteger(activeIdx) ? allies[activeIdx] : null;
  let actionsSection = "";

  if (c.isStepping || !activeAlly) {
    actionsSection = `<div class="notice">Résolution des tours par ordre de vitesse en cours…</div>`;
  } else if (c.isCoop && ((coopState.role === "host" && activeIdx !== 0) || (coopState.role === "guest" && activeIdx !== 1))) {
    actionsSection = `<div class="notice">En attente de l'action de <b>${esc(activeAlly.name)}</b>…</div>`;
  } else if (activeAlly.auto) {
    actionsSection = `<div class="notice">L'automatisation contrôle <b>${esc(activeAlly.name)}</b>.<br><button class="primary-button" data-auto-turn>Résoudre le tour automatique</button></div>`;
  } else if (activeAlly.isPlayer || (c.isCoop && coopState.role === "guest" && activeAlly.isGuest)) {
    const equipped = (r.equippedAttacks || []).filter(Boolean);
    const combatAttacks = equipped.length ? equipped : ["punch"];
    const history = classProgressionHistory(r);
    const lockedAttacks = ATTACKS.filter(a => !r.learned.includes(a.id) && a.classId && !history.includes(a.classId));
    const lockedSection = lockedAttacks.length
      ? `<details class="fold" data-keep-open="locked-attacks"><summary class="muted">Attaques verrouillées par classe (${lockedAttacks.length})</summary><div class="attack-grid">${lockedAttacks.map(a => lockedAttackCard(a)).join("")}</div></details>`
      : "";
    actionsSection = `<h3>Tour de ${esc(activeAlly.name)} — Choisir une attaque</h3><div class="attack-grid">${combatAttacks.map(id => attackCard(attackById(id))).join("")}</div>${lockedSection}`;
  } else {
    const compAttacks = (activeAlly.attacks || []).filter(Boolean);
    actionsSection = `<h3>Tour de ${esc(activeAlly.name)} — Choisir une attaque</h3><div class="attack-grid">${compAttacks.map(id => companionAttackCard(attackById(id), activeAlly)).join("")}</div>`;
  }

  return `<div class="panel">
    <div class="combat-status-bar">
      <span><strong>${esc(c.zone?.name || "Combat")}</strong> · Tour ${fmtNumber(c.turn)}${c.isCoop ? " · Coop 2v2" : ""}</span>
      ${queuePreview ? `<span class="muted">Ordre : ${esc(queuePreview)}</span>` : ""}
    </div>
    <div class="combat-head">
      <div class="combat-side">
        <h3>Ennemis</h3>
        <div class="combat-units">${enemies.map((e, idx) => enemyCardMarkup(e, idx, c)).join("")}</div>
      </div>
      <div class="combat-side">
        <h3>Alliés</h3>
        <div class="combat-units">${allies.map((a, idx) => allyCardMarkup(a, idx, c)).join("")}</div>
      </div>
    </div>
    ${actionsSection}
    <h3>Journal du combat</h3>
    <div class="battle-log" tabindex="0" role="log" aria-label="Journal du combat">${c.log.map(x => `<p>${esc(x)}</p>`).join("")}</div>
  </div>`;
}
