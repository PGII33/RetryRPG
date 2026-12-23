import { COMPANIONS, ELEMENTALS, ELEMENTS, GAME_CONFIG, MASTERY_LEVELS } from "./game-data.js";
import { attackById, companionById, elementalById } from "./catalog.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { save } from "./state.js";
import { allyCostMultiplier, elementalStats, scaledAllyCost, summonPowerMultiplier } from "./progression.js";

/** Nombre de lignes du groupe affichées à côté du plateau. */
const CREW_ROWS = 5;
const GOING = 0, RESTING = 1, OFFERED = 2, TOO_DEAR = 3, LOCKED = 4;

function selection() {
  const r = save.run;
  return {
    mercenaries: r.selectedCompanions.filter(id => r.unlockedCompanions.includes(id)),
    elementals: r.selectedElementals.filter(id => r.unlockedElementals.includes(id))
  };
}

/** Ce que coûtera le prochain combat : solde des mercenaires et mana des invocations. */
export function crewCostText() {
  const r = save.run;
  const { mercenaries, elementals } = selection();
  const gold = mercenaries.reduce((sum, id) => sum + scaledAllyCost(companionById(id).combatCost || 0, r), 0);
  const mana = elementals.reduce((sum, id) => sum + elementalStats(elementalById(id), r).combatManaCost, 0);
  return [gold && fmtGold(gold), mana && `${fmtNumber(mana)} mana`].filter(Boolean).join(" + ") || "gratuit";
}

const attackNames = ids => `Attaques : ${ids.map(id => attackById(id).name).join(", ") || "aucune"}`;

function mercenaryRow(c) {
  const r = save.run;
  const owned = r.unlockedCompanions.includes(c.id);
  const going = owned && r.selectedCompanions.includes(c.id);
  const affordable = (r.gold || 0) >= c.unlockCost;
  return {
    id: c.id, name: c.name, type: "Mercenaire", role: c.role, description: c.description,
    stats: `PV ${c.maxHp} · Mana ${c.maxMana} · Vit. ${c.speed} · Déf. ${c.defense}`,
    attacks: attackNames(c.attacks),
    cost: `${fmtGold(scaledAllyCost(c.combatCost || 0, r))}/combat`,
    rank: going ? GOING : owned ? RESTING : affordable ? OFFERED : TOO_DEAR,
    auto: r.allyAutoModes[c.id] ?? c.auto,
    attribute: owned ? "data-toggle-companion" : "data-buy-companion",
    offer: `Recruter : ${fmtGold(c.unlockCost)}`
  };
}

function elementalRow(e) {
  const r = save.run;
  const st = elementalStats(e, r);
  const next = st.nextAttack;
  const owned = r.unlockedElementals.includes(e.id);
  const going = owned && r.selectedElementals.includes(e.id);
  const affordable = (r.mana || 0) >= st.unlockManaCost;
  return {
    id: e.id, name: e.name, type: "Invocation", role: `${ELEMENTS[e.element]} ${st.affinityLabel}`, description: e.description,
    stats: `PV ${fmtNumber(st.maxHp)} · Mana ${fmtNumber(st.maxMana)} · Puiss. mag. ${fmtNumber(st.magicPower)} · Vit. ${fmtNumber(st.speed)} · Déf. ${fmtNumber(st.defense)}`,
    attacks: attackNames(st.attacks) + (next ? ` · Prochaine attaque : ${attackById(next[0]).name} (${MASTERY_LEVELS[next[1]]})` : ""),
    cost: `${fmtNumber(st.combatManaCost)} mana/combat`,
    rank: going ? GOING : owned ? RESTING : !st.unlockedReq ? LOCKED : affordable ? OFFERED : TOO_DEAR,
    auto: r.allyAutoModes[e.id] ?? e.auto ?? true,
    attribute: owned ? "data-toggle-elemental" : "data-unlock-elemental",
    offer: st.unlockedReq ? `Lier : ${fmtNumber(st.unlockManaCost)} mana` : `Affinité ${ELEMENTS[e.element]} niv. ${e.reqLevel} requise`
  };
}

/** Le groupe actuel d'abord, puis les alliés au repos, ceux à recruter et enfin les invocations verrouillées. */
function crewRows() {
  const r = save.run;
  const mercenaries = COMPANIONS.filter(c => r.unlockedCompanions.includes(c.id) || r.companionShopStock.includes(c.id));
  return [...mercenaries.map(mercenaryRow), ...ELEMENTALS.map(elementalRow)].sort((a, b) => a.rank - b.rank);
}

function crewRowMarkup(row, detailed) {
  const owned = row.rank <= RESTING;
  const going = row.rank === GOING;
  const state = going ? "Au combat" : owned ? "Au repos" : row.offer;
  const auto = owned
    ? `<button type="button" class="crew-auto" data-toggle-ally-auto="${row.id}" title="Automatique : l'allié choisit ses attaques. Sinon, vous les choisissez.">Auto : ${row.auto ? "ON" : "OFF"}</button>`
    : "";
  return `<div class="crew-row ${going ? "going" : owned ? "resting" : "offer"} ${row.type === "Invocation" ? "is-summon" : "is-mercenary"}" data-tip="${esc(`${row.name} — ${row.description} ${row.stats}. ${row.attacks}`)}">
    <button type="button" class="crew-main" ${row.attribute}="${row.id}"${owned ? ` aria-pressed="${going}"` : ""}${row.rank >= TOO_DEAR ? " disabled" : ""}>
      <span class="check" aria-hidden="true">${going ? "✓" : ""}</span>
      <span class="crew-name"><b>${esc(row.name)}</b> <span class="type">${row.type}</span></span>
      <b class="crew-state">${state}</b>
      <small>${esc(row.role)}</small><small class="crew-cost">${owned ? "" : "puis "}${row.cost}</small>
    </button>${auto}
    ${detailed ? `<small class="crew-detail">${row.stats} · ${row.attacks}</small>` : ""}
  </div>`;
}

export function crewMarkup() {
  const rows = crewRows();
  const visible = rows.filter(row => row.rank < LOCKED).slice(0, CREW_ROWS);
  const hidden = rows.length - visible.length;
  return `<header><h2><button type="button" data-panel="group" title="Voir tous les alliés">Groupe</button></h2><span>combat : <b class="price">${crewCostText()}</b></span></header>
    ${visible.map(row => crewRowMarkup(row, false)).join("") || '<p class="empty">Aucun allié disponible pour le moment.</p>'}
    ${hidden ? `<button type="button" class="more" data-panel="group">Tout voir : ${hidden} de plus</button>` : ""}`;
}

export function groupPanelMarkup() {
  const r = save.run;
  const { mercenaries, elementals } = selection();
  const boost = summonPowerMultiplier(r);
  const years = GAME_CONFIG.COMPANION_SHOP_REFRESH_YEARS;
  const wait = r.age % years ? `dans ${years - (r.age % years)} an(s)` : "à présent";
  return `<div class="section">
      <div class="row-ends"><b>Alliés et invocations (${mercenaries.length + elementals.length})</b><span>combat : <b class="price">${crewCostText()}</b></span></div>
      ${allyCostMultiplier(r) < 1 ? '<span class="tag">Stratège -25 %</span>' : ""}${boost > 1 ? `<span class="tag">Évocateur +${Math.round((boost - 1) * 100)} %</span>` : ""}
    </div>
    ${crewRows().map(row => crewRowMarkup(row, true)).join("")}
    <div class="section">
      <p><b>Mercenaire.</b> <span class="muted">Recruté une fois en or pour toute la vie, puis payé à chaque combat. Nouveaux contrats ${wait}.</span></p>
      <p><b>Invocation.</b> <span class="muted">Liée une fois en mana, puis coûte du mana à chaque combat. Sa puissance suit votre affinité.</span></p>
    </div>`;
}
