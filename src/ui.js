import {
  CLASSES, JOBS, STATS, WEAPONS, ELEMENTS, MASTERY_DOMAINS, MASTERY_LEVELS
} from "./game-data.js";
import { esc, fmtNumber } from "./game-helpers.js";
import { save, activeTab, combat, equippedBonuses, ensureSaveShape, lastDeathSummary, setLastDeathSummary } from "./state.js";
import { totals, lifeExpectancy, masteryText, fmtPassiveValues, heritageAcquired } from "./formulas.js";
import { unlockChecks } from "./actions.js";

import { optionMarkup } from "./ui-shared.js";
import { actionsMarkup, classJobMarkup } from "./ui-actions.js";
import { marketMarkup, equipmentInventoryMarkup } from "./ui-inventory.js";
import { combatMarkup, combatMarkupActive, statsMarkup } from "./ui-combat.js";

export * from "./ui-shared.js";
export * from "./ui-actions.js";
export * from "./ui-inventory.js";
export * from "./ui-combat.js";

export const TABS = [
  ["summary", "Résumé"],
  ["actions", "Actions"],
  ["classjob", "Classes / métiers"],
  ["market", "Commerce"],
  ["inventory", "Équipement & Inventaire"],
  ["combat", "Combat"],
  ["stats", "Stats combat"],
  ["legacy", "Héritage"]
];

export function renderCreate() {
  document.querySelector("#death-screen")?.classList.add("hidden");
  document.querySelector("#create-screen").classList.toggle("hidden", Boolean(save.run));
  document.querySelector("#game-screen").classList.toggle("hidden", !save.run);
  document.querySelector("#new-life")?.classList.toggle("hidden", !save.run);
  if (save.run) return renderGame();
  if (!save.run && lastDeathSummary) return renderDeath();

  ensureSaveShape();
  Object.entries(save.legacy.heritageDomains).forEach(([id, domain]) => {
    if (domain.lastLevel > 0) domain.permanent = heritageAcquired(id, domain.lastLevel);
  });

  document.querySelector("#class-options").innerHTML = optionMarkup(CLASSES, save.legacy.unlockedClasses, "class");
  document.querySelector("#job-options").innerHTML = optionMarkup(JOBS, save.legacy.unlockedJobs, "job");
  document.querySelector("#legacy-preview").innerHTML = legacyMarkup();
}

export function summaryMarkup() {
  const r = save.run;
  const s = totals();
  const equipment = equippedBonuses();
  const journal = r.log.map(entry => `<li>${esc(entry)}</li>`).join("");
  const diseases = (r.diseases || []).length
    ? r.diseases.map(d => `<span class="danger">${esc(d.name)} (${esc(d.severity)})</span>`).join(", ")
    : "Aucune";

  return `<div class="dashboard"><div class="panel"><p class="eyebrow">Run actuelle</p><h2>${esc(r.name)} <span class="muted">· ${r.age} ans</span></h2><p>Classe : <b>${CLASSES[r.classId].name}</b> · ${masteryText({ xp: r.classXP })}<br>Métier : <b>${JOBS[r.jobId].name}</b> · ${masteryText({ xp: r.jobXP })}</p><p class="muted">Espérance de vie : ${fmtNumber(lifeExpectancy())} ans · Or en poche : <b>${fmtNumber(r.gold || 0)} po</b> · Or dépensé/perdu : ${fmtNumber(r.goldSpent || 0)} po</p><p>Maladies : <b>${diseases}</b></p><div class="stat-grid">${STATS.map(([id, name]) => `<div class="stat"><span>${name}</span> <strong>${fmtNumber(s[id])} (${fmtNumber(equipment[id] || 0)})</strong></div>`).join("")}</div><p class="hp">PV ${fmtNumber(r.hp)} / ${fmtNumber(r.maxHp)}</p><div class="bar"><i style="width:${Math.max(0, Math.min(100, r.hp / r.maxHp * 100))}%"></i></div><p class="mana">Mana ${fmtNumber(r.mana)} / ${fmtNumber(s.maxMana)}</p><div class="bar"><i style="width:${Math.max(0, Math.min(100, r.mana / s.maxMana * 100))}%"></i></div></div><div class="panel"><h2>Journal de vie</h2><ul id="summary-event-log">${journal}</ul></div></div>`;
}

// État persistant des filtres/tris de l'écran Héritage
export const legacyUiState = {
  type: "all",       // all | technique | affinity | weapon | job | class
  rank: "all",       // all | 1..6 (index dans MASTERY_LEVELS)
  invertRank: false, // true = "Tout sauf le rang sélectionné"
  sortBy: "rank",    // rank | type | name
  sortDir: "desc"    // desc | asc
};

function heritageDomainCategory(id) {
  if (id === "concentration" || id === "manaExpansion") return "technique";
  if (ELEMENTS[id]) return "affinity";
  if (WEAPONS[id]) return "weapon";
  if (JOBS[id]) return "job";
  if (CLASSES[id]) return "class";
  return "other";
}

export function masteryRows() {
  const entries = Object.entries(MASTERY_DOMAINS)
    .filter(([id]) => id !== "class")
    .map(([id, domain]) => {
      const inherited = save.legacy.heritageDomains[id];
      return {
        id,
        domain,
        inherited,
        rank: inherited?.lastLevel || 0,
        category: heritageDomainCategory(id)
      };
    })
    .filter(item => item.rank > 0)
    // 1. Filtre par type d'héritage
    .filter(item => legacyUiState.type === "all" || item.category === legacyUiState.type)
    // 2. Filtre par niveau de maîtrise (avec support du mode "Tout sauf")
    .filter(item => {
      if (legacyUiState.rank === "all") return true;
      const targetRank = Number(legacyUiState.rank);
      return legacyUiState.invertRank ? item.rank !== targetRank : item.rank === targetRank;
    });

  // 3. Tri + inversion de sens
  const dir = legacyUiState.sortDir === "asc" ? 1 : -1;
  entries.sort((a, b) => {
    let cmp = 0;
    if (legacyUiState.sortBy === "rank") {
      cmp = a.rank - b.rank || a.domain.label.localeCompare(b.domain.label, "fr");
    } else if (legacyUiState.sortBy === "type") {
      cmp = a.domain.source.localeCompare(b.domain.source, "fr") || b.rank - a.rank;
    } else {
      cmp = a.domain.label.localeCompare(b.domain.label, "fr");
    }
    return cmp * dir;
  });

  if (!entries.length) {
    return '<p class="empty">Aucun héritage acquis ne correspond à ces filtres.</p>';
  }

  return entries
    .map(({ id, domain, inherited, rank }) => {
      const effect = fmtPassiveValues(inherited.permanent || {});
      const growth = (CLASSES[id] || JOBS[id] || WEAPONS[id] || ELEMENTS[id] || id === "concentration" || id === "manaExpansion")
        ? `<br>Bonus de croissance : +${fmtNumber(rank * 0.5)} XP par gain associé.`
        : "";
      return `<article class="mastery-card">
        <header><strong>${esc(domain.label)}</strong><span class="tag">${esc(domain.source)}</span></header>
        <p>Meilleur rang atteint : <b>${MASTERY_LEVELS[rank]}</b> · par ${esc(inherited.lastCharacter || "Personnage historique")}</p>
        <small class="muted">Effets : ${effect}${growth}</small>
      </article>`;
    })
    .join("");
}

export function legacyMarkup() {
  const rankOptions = MASTERY_LEVELS
    .map((label, idx) => idx > 0 ? `<option value="${idx}" ${String(legacyUiState.rank) === String(idx) ? "selected" : ""}>${esc(label)}</option>` : "")
    .join("");

  return `
    <div class="panel">
      <h2>Héritage évolutif</h2>
      <p class="muted">Chaque domaine conserve le meilleur rang atteint au cours des vies précédentes. Les effets affichés correspondent à ce meilleur rang.</p>

      <div class="legacy-controls" style="display:flex; flex-wrap:wrap; gap:0.6rem; align-items:center; margin:0.75rem 0 1rem;">
        <label>Type :
          <select data-legacy-filter="type">
            <option value="all" ${legacyUiState.type === "all" ? "selected" : ""}>Tous les types</option>
            <option value="technique" ${legacyUiState.type === "technique" ? "selected" : ""}>Techniques</option>
            <option value="affinity" ${legacyUiState.type === "affinity" ? "selected" : ""}>Affinités</option>
            <option value="weapon" ${legacyUiState.type === "weapon" ? "selected" : ""}>Armes</option>
            <option value="job" ${legacyUiState.type === "job" ? "selected" : ""}>Métiers</option>
            <option value="class" ${legacyUiState.type === "class" ? "selected" : ""}>Classes</option>
          </select>
        </label>

        <label>Maîtrise :
          <select data-legacy-filter="rank">
            <option value="all" ${legacyUiState.rank === "all" ? "selected" : ""}>Tous les rangs</option>
            ${rankOptions}
          </select>
        </label>

        <label style="display:inline-flex; align-items:center; gap:0.3rem;">
          <input type="checkbox" data-legacy-filter="invertRank" ${legacyUiState.invertRank ? "checked" : ""} ${legacyUiState.rank === "all" ? "disabled" : ""}>
          <span>Tout sauf ce rang</span>
        </label>

        <label>Trier par :
          <select data-legacy-filter="sortBy">
            <option value="rank" ${legacyUiState.sortBy === "rank" ? "selected" : ""}>Niveau de maîtrise</option>
            <option value="type" ${legacyUiState.sortBy === "type" ? "selected" : ""}>Type d'héritage</option>
            <option value="name" ${legacyUiState.sortBy === "name" ? "selected" : ""}>Nom (A-Z)</option>
          </select>
        </label>

        <button type="button" class="mini-button" data-legacy-toggle-dir title="Inverser l'ordre de tri">
          ${legacyUiState.sortDir === "desc" ? "↓ Décroissant" : "↑ Croissant"}
        </button>

        <button type="button" class="mini-button" data-legacy-reset>Réinitialiser</button>
      </div>

      <div class="item-grid">${masteryRows()}</div>
    </div>
    <div class="panel">
      <h2>Historique</h2>
      <p class="muted">${save.legacy.deaths} mort(s), ${save.legacy.abandoned} vie(s) abandonnée(s), record : ${save.legacy.bestAge} ans.</p>
      ${characterHistoryMarkup()}
    </div>
  `;
}

export function characterHistoryMarkup() {
  const characters = save.legacy.characters || [];
  if (!characters.length) return '<p class="empty">Les personnages terminés apparaîtront ici.</p>';
  return `<table><thead><tr><th>Personnage</th><th>Statistiques principales</th><th>Classe / métier</th><th>Fin</th></tr></thead><tbody>${characters.map(c => `<tr><td>${esc(c.name)}</td><td>${STATS.map(([id, name]) => `${name} ${fmtNumber(c.stats?.[id] || 0)}`).join("<br>")}</td><td>Classe : ${CLASSES[c.classId].name} (${c.classLevel})<br>Métier : ${JOBS[c.jobId].name} (${c.jobLevel})</td><td>${c.age} ans${c.causeCategory ? `<br><span class="muted">${esc(c.causeCategory)}</span>` : ""}</td></tr>`).join("")}</tbody></table>`;
}

export const TAB_VIEWS = {
  summary: summaryMarkup,
  actions: actionsMarkup,
  classjob: classJobMarkup,
  market: marketMarkup,
  inventory: equipmentInventoryMarkup,
  combat: combatMarkup,
  stats: statsMarkup,
  legacy: legacyMarkup
};

export function deathSummaryMarkup(summary) {
  if (!summary) return "";
  const recentLogs = (summary.log || []).slice(0, 8).map(entry => `<li>${esc(entry)}</li>`).join("");

  return `<div class="hero-card death">
      <p class="eyebrow">Fin d'une génération · ${esc(summary.causeCategory)}</p>
      <h2>${esc(summary.name)} <span class="muted">· ${fmtNumber(summary.age)} ans</span></h2>
      <p><b>Cause de la mort (${esc(summary.causeCategory)}) :</b> ${esc(summary.reason)}</p>
      <div class="summary-list">
        <div>Classe finale : <b>${CLASSES[summary.classId]?.name || "Sans classe"}</b> (${esc(summary.classLevel)})</div>
        <div>Métier final : <b>${JOBS[summary.jobId]?.name || "Sans métier"}</b> (${esc(summary.jobLevel)})</div>
        <div>Bilan : <b>${fmtNumber(summary.actions)}</b> action(s) · <b>${fmtNumber(summary.discoveredZonesCount || 0)}</b> zone(s) découverte(s) · <b>${fmtNumber(summary.discoveries || 0)}</b> objet(s) trouvé(s)</div>
        <div>Fortune : <b>${fmtNumber(summary.gold || 0)} po</b> en poche · <b>${fmtNumber(summary.goldSpent || 0)} po</b> dépensées ou perdues</div>
      </div>
      <div class="stat-grid">
        ${STATS.map(([id, name]) => `<div class="stat"><span>${name}</span><strong>${fmtNumber(summary.stats?.[id] || 0)}</strong></div>`).join("")}
      </div>
      <div class="inline-actions">
        <button id="continue-next-life" class="primary-button" type="button">Passer à la vie suivante</button>
      </div>
    </div>
    ${recentLogs ? `<div class="panel"><h3>Derniers événements de cette vie</h3><ul>${recentLogs}</ul></div>` : ""}`;
}

export function renderDeath() {
  const deathScreen = document.querySelector("#death-screen");
  if (!lastDeathSummary || !deathScreen) {
    return renderCreate();
  }
  document.querySelector("#create-screen").classList.add("hidden");
  document.querySelector("#game-screen").classList.add("hidden");
  document.querySelector("#new-life")?.classList.add("hidden");
  deathScreen.classList.remove("hidden");
  deathScreen.innerHTML = deathSummaryMarkup(lastDeathSummary);
}

export function renderGame() {
  unlockChecks();
  ensureSaveShape();
  Object.entries(save.legacy.heritageDomains).forEach(([id, domain]) => {
    if (domain.lastLevel > 0) domain.permanent = heritageAcquired(id, domain.lastLevel);
  });
  const newLifeBtn = document.querySelector("#new-life") || document.querySelector("#abandon-life");
  if (newLifeBtn) {
    newLifeBtn.classList.remove("hidden");
    newLifeBtn.disabled = Boolean(combat);
  }

  if (combat) {
    document.querySelector("#tabs").innerHTML = TABS.map(([id, name]) =>
      `<button class="tab ${id === "combat" ? "active" : ""}" data-tab="${id}" ${id !== "combat" ? "disabled" : ""}>${name}</button>`
    ).join("");
    document.querySelector("#tab-content").innerHTML = combatMarkupActive();
    document.querySelector("#event-log").innerHTML = save.run.log.map(x => `<li>${esc(x)}</li>`).join("");
    document.querySelector(".log-card").classList.remove("hidden");
    return;
  }

  document.querySelector("#tabs").innerHTML = TABS.map(([id, name]) =>
    `<button class="tab ${activeTab === id ? "active" : ""}" data-tab="${id}">${name}</button>`
  ).join("");
  document.querySelector("#tab-content").innerHTML = (TAB_VIEWS[activeTab] || actionsMarkup)();
  document.querySelector("#event-log").innerHTML = save.run.log.map(x => `<li>${esc(x)}</li>`).join("");
  document.querySelector(".log-card").classList.toggle("hidden", activeTab === "summary");
}