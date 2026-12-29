import { CLASSES, JOBS, STATS } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./format.js";
import { save } from "./state.js";
import { lifeExpectancy } from "./formulas.js";
import { masteryText } from "./progression.js";
import { classJobMarkup } from "./ui-actions.js";
import { combatStatsMarkup } from "./ui-stats.js";
import { statTile } from "./ui-shared.js";

const logItems = entries => entries.map(entry => `<li>${esc(entry)}</li>`).join("");

function diseasesMarkup(diseases = []) {
  return diseases.map(d => `<span class="danger">${esc(d.name)} (${esc(d.severity)})</span>`).join(", ");
}

/** Fiche du personnage : identité, fortune, voie, attaques et maîtrises. */
export function characterPanelMarkup() {
  const r = save.run;
  return `<div class="section">
      <h3>${esc(r.name)} · ${r.age} ans</h3>
      <div class="summary-list">
        <div>Classe : <b>${CLASSES[r.classId].name}</b> · ${masteryText({ xp: r.classXP })}</div>
        <div>Métier : <b>${JOBS[r.jobId].name}</b> · ${masteryText({ xp: r.jobXP })}</div>
        <div>Espérance de vie : <b>${fmtNumber(lifeExpectancy())} ans</b></div>
        <div>Or en poche : <b>${fmtGold(r.gold || 0)}</b> · Or dépensé/perdu : ${fmtGold(r.goldSpent || 0)}</div>
        <div>Maladies : <b>${diseasesMarkup(r.diseases) || "Aucune"}</b></div>
      </div>
    </div>
    ${classJobMarkup()}${combatStatsMarkup()}`;
}

/** Ce que cette vie a apporté à la lignée : records et premières fois. */
function noveltiesMarkup(novelties) {
  if (!novelties) return "";
  const { discoveries, records, bestAge } = novelties;
  const rows = [
    ...(bestAge ? [["Record de longévité", `${fmtNumber(bestAge)} ans`]] : []),
    ...(records.length ? [["Niveaux jamais atteints", records.join(", ")]] : []),
    ...discoveries.map(({ title, names }) => [`${title} (${names.length})`, names.join(", ")])
  ];
  const body = rows.length
    ? rows.map(([title, text]) => `<div>${title} : <b>${esc(text)}</b></div>`).join("")
    : '<div class="muted">Rien de nouveau pour la lignée cette fois.</div>';
  return `<div class="novelties"><h3>Nouveautés de cette vie</h3><div class="summary-list">${body}</div></div>`;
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
      <div>Bilan : <b>${fmtNumber(summary.actions)}</b> action(s) · <b>${fmtNumber(summary.discoveredZonesCount || 0)}</b> zone(s) découverte(s) · <b>${fmtNumber(summary.discoveries || 0)}</b> objet(s) trouvé(s) · <b>${fmtNumber(summary.questsCompleted || 0)}</b> quête(s) rendue(s)</div>
      <div>Fortune : <b>${fmtGold(summary.gold || 0)}</b> en poche · <b>${fmtGold(summary.goldSpent || 0)}</b> dépensées ou perdues</div>
    </div>
    <div class="stat-grid">${stats}</div>
    ${noveltiesMarkup(summary.novelties)}
    <button id="continue-next-life" class="primary-button" type="button">Passer à la vie suivante</button>
  </div>
  ${recentLogs ? `<div class="panel"><h3>Derniers événements de cette vie</h3><ul class="event-log">${recentLogs}</ul></div>` : ""}`;
}
