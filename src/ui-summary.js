import { CLASSES, JOBS, STATS } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { save, equippedBonuses } from "./state.js";
import { totals, lifeExpectancy } from "./formulas.js";
import { masteryText } from "./progression.js";
import { meterMarkup, statTile } from "./ui-shared.js";

const logItems = entries => entries.map(entry => `<li>${esc(entry)}</li>`).join("");

function diseasesMarkup(diseases = []) {
  return diseases.map(d => `<span class="danger">${esc(d.name)} (${esc(d.severity)})</span>`).join(", ");
}

/** Bandeau permanent : l'essentiel de l'état du personnage, visible depuis tous les onglets. */
export function statusBarMarkup() {
  const r = save.run;
  const diseases = diseasesMarkup(r.diseases);
  return `<div class="status-identity">
      <strong>${esc(r.name)}</strong>
      <span class="muted">${r.age} / ${fmtNumber(lifeExpectancy())} ans · ${CLASSES[r.classId].name}</span>
    </div>
    ${meterMarkup("PV", r.hp, r.maxHp, "hp")}
    ${meterMarkup("Mana", r.mana, totals().maxMana, "mana")}
    <div class="status-extra"><span class="price">${fmtGold(r.gold || 0)}</span>${diseases ? `<small>${diseases}</small>` : ""}</div>`;
}

export function summaryMarkup() {
  const r = save.run;
  const total = totals();
  const equipment = equippedBonuses();
  return `<div class="two-columns">
    <div class="panel">
      <p class="eyebrow">Vie actuelle</p>
      <h2>${esc(r.name)} <span class="muted">· ${r.age} ans</span></h2>
      <div class="summary-list">
        <div>Classe : <b>${CLASSES[r.classId].name}</b> · ${masteryText({ xp: r.classXP })}</div>
        <div>Métier : <b>${JOBS[r.jobId].name}</b> · ${masteryText({ xp: r.jobXP })}</div>
        <div>Espérance de vie : <b>${fmtNumber(lifeExpectancy())} ans</b></div>
        <div>Or en poche : <b>${fmtGold(r.gold || 0)}</b> · Or dépensé/perdu : ${fmtGold(r.goldSpent || 0)}</div>
        <div>Maladies : <b>${diseasesMarkup(r.diseases) || "Aucune"}</b></div>
      </div>
      <div class="stat-grid">${STATS.map(([id, name]) => statTile(name, total[id], equipment[id] || 0)).join("")}</div>
      ${meterMarkup("PV", r.hp, r.maxHp, "hp")}
      ${meterMarkup("Mana", r.mana, total.maxMana, "mana")}
    </div>
    <div class="panel"><h2>Journal de vie</h2><ul id="summary-event-log" class="event-log is-tall" tabindex="0">${logItems(r.log)}</ul></div>
  </div>`;
}

export function eventLogMarkup() {
  return logItems(save.run.log);
}

export function deathSummaryMarkup(summary) {
  if (!summary) return "";
  const recentLogs = logItems((summary.log || []).slice(0, 8));
  const stats = STATS.map(([id, name]) => {
    const bonus = summary.equippedBonuses?.[id] || 0;
    return statTile(name, summary.totalStats?.[id] ?? ((summary.stats?.[id] || 0) + bonus), bonus);
  }).join("");
  return `<div class="hero-card death">
    <p class="eyebrow">Fin d'une génération · ${esc(summary.causeCategory)}</p>
    <h2>${esc(summary.name)} <span class="muted">· ${fmtNumber(summary.age)} ans</span></h2>
    <p><b>Cause de la mort (${esc(summary.causeCategory)}) :</b> ${esc(summary.reason)}</p>
    <div class="summary-list">
      <div>Classe finale : <b>${CLASSES[summary.classId]?.name || "Sans classe"}</b> (${esc(summary.classLevel)})</div>
      <div>Métier final : <b>${JOBS[summary.jobId]?.name || "Sans métier"}</b> (${esc(summary.jobLevel)})</div>
      <div>Bilan : <b>${fmtNumber(summary.actions)}</b> action(s) · <b>${fmtNumber(summary.discoveredZonesCount || 0)}</b> zone(s) découverte(s) · <b>${fmtNumber(summary.discoveries || 0)}</b> objet(s) trouvé(s)</div>
      <div>Fortune : <b>${fmtGold(summary.gold || 0)}</b> en poche · <b>${fmtGold(summary.goldSpent || 0)}</b> dépensées ou perdues</div>
    </div>
    <div class="stat-grid">${stats}</div>
    <button id="continue-next-life" class="primary-button" type="button">Passer à la vie suivante</button>
  </div>
  ${recentLogs ? `<div class="panel"><h3>Derniers événements de cette vie</h3><ul class="event-log">${recentLogs}</ul></div>` : ""}`;
}
