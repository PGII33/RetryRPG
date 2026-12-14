import { CLASSES, JOBS, STATS } from "./game-data.js";
import { esc, fmtGold, fmtNumber } from "./game-helpers.js";
import { save, activeTab, combat, equippedBonuses, ensureSaveShape, lastDeathSummary } from "./state.js";
import { totals, lifeExpectancy, masteryText, heritageAcquired } from "./formulas.js";
import { unlockChecks } from "./actions.js";
import { optionMarkup } from "./ui-shared.js";
import { actionsMarkup, classJobMarkup } from "./ui-actions.js";
import { marketMarkup, equipmentInventoryMarkup } from "./ui-inventory.js";
import { combatMarkup, combatMarkupActive, statsMarkup } from "./ui-combat.js";
import { legacyMarkup } from "./ui-legacy.js";

export * from "./ui-shared.js";
export * from "./ui-actions.js";
export * from "./ui-inventory.js";
export * from "./ui-combat.js";
export * from "./ui-legacy.js";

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
  return `<div class="dashboard"><div class="panel"><p class="eyebrow">Run actuelle</p><h2>${esc(r.name)} <span class="muted">· ${r.age} ans</span></h2><p>Classe : <b>${CLASSES[r.classId].name}</b> · ${masteryText({ xp: r.classXP })}<br>Métier : <b>${JOBS[r.jobId].name}</b> · ${masteryText({ xp: r.jobXP })}</p><p class="muted">Espérance de vie : ${fmtNumber(lifeExpectancy())} ans · Or en poche : <b>${fmtGold(r.gold || 0)}</b> · Or dépensé/perdu : ${fmtGold(r.goldSpent || 0)}</p><p>Maladies : <b>${diseases}</b></p><div class="stat-grid">${STATS.map(([id, name]) => `<div class="stat"><span>${name}</span> <strong>${fmtNumber(s[id])} (${fmtNumber(equipment[id] || 0)})</strong></div>`).join("")}</div><p class="hp">PV ${fmtNumber(r.hp)} / ${fmtNumber(r.maxHp)}</p><div class="bar"><i style="width:${Math.max(0, Math.min(100, r.hp / r.maxHp * 100))}%"></i></div><p class="mana">Mana ${fmtNumber(r.mana)} / ${fmtNumber(s.maxMana)}</p><div class="bar"><i style="width:${Math.max(0, Math.min(100, r.mana / s.maxMana * 100))}%"></i></div></div><div class="panel"><h2>Journal de vie</h2><ul id="summary-event-log">${journal}</ul></div></div>`;
}

export const TAB_VIEWS = { summary: summaryMarkup, actions: actionsMarkup, classjob: classJobMarkup, market: marketMarkup, inventory: equipmentInventoryMarkup, combat: combatMarkup, stats: statsMarkup, legacy: legacyMarkup };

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
      <div>Fortune : <b>${fmtGold(summary.gold || 0)}</b> en poche · <b>${fmtGold(summary.goldSpent || 0)}</b> dépensées ou perdues</div>
    </div>
    <div class="stat-grid">
      ${STATS.map(([id, name]) => {
        const eqBonus = summary.equippedBonuses?.[id] || 0;
        const totalStat = summary.totalStats?.[id] ?? ((summary.stats?.[id] || 0) + eqBonus);
        return `<div class="stat"><span>${name}</span> <strong>${fmtNumber(totalStat)} (${fmtNumber(eqBonus)})</strong></div>`;
      }).join("")}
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