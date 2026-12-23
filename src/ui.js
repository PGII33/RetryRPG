import { CLASSES, JOBS } from "./game-data.js";
import { save, activeTab, combat, ensureSaveShape, lastDeathSummary } from "./state.js";
import { refreshHeritageBonuses } from "./formulas.js";
import { unlockChecks } from "./gains.js";
import { registerRenderers } from "./render.js";
import { preserveUiState } from "./ui-dom.js";
import { optionMarkup } from "./ui-shared.js";
import { deathSummaryMarkup, eventLogMarkup, statusBarMarkup, summaryMarkup } from "./ui-summary.js";
import { actionsMarkup, classJobMarkup } from "./ui-actions.js";
import { marketMarkup, equipmentInventoryMarkup } from "./ui-inventory.js";
import { combatMarkup, combatMarkupActive } from "./ui-combat.js";
import { statsMarkup } from "./ui-stats.js";
import { legacyMarkup } from "./ui-legacy.js";

export { legacyUiState, resetLegacyUiState } from "./ui-legacy.js";

/** Onglets regroupés par usage : `[identifiant, libellé, icône, rendu]`. */
const TAB_GROUPS = [
  ["Personnage", [
    ["summary", "Résumé", "👤", summaryMarkup],
    ["classjob", "Classes / métiers", "🎓", classJobMarkup],
    ["stats", "Stats combat", "📊", statsMarkup]
  ]],
  ["Agir", [
    ["actions", "Actions", "⏳", actionsMarkup],
    ["combat", "Combat", "⚔️", combatMarkup]
  ]],
  ["Possessions", [
    ["inventory", "Équipement & Inventaire", "🎒", equipmentInventoryMarkup],
    ["market", "Commerce", "🪙", marketMarkup]
  ]],
  ["Lignée", [
    ["legacy", "Héritage", "🏛️", legacyMarkup]
  ]]
];

const TAB_VIEWS = Object.fromEntries(
  TAB_GROUPS.flatMap(([, tabs]) => tabs.map(([id, , , view]) => [id, view]))
);

const $ = selector => document.querySelector(selector);

function showScreen(name) {
  ["create", "game", "death"].forEach(screen => {
    $(`#${screen}-screen`).classList.toggle("hidden", screen !== name);
  });
  $("#new-life").classList.toggle("hidden", name !== "game");
}

function tabsMarkup(current, locked) {
  return TAB_GROUPS.map(([title, tabs]) => `<div class="tab-group" role="group" aria-label="${title}">
    <span class="tab-group-title" aria-hidden="true">${title}</span>
    ${tabs.map(([id, label, icon]) => {
      const active = id === current;
      return `<button class="tab ${active ? "active" : ""}" type="button" data-tab="${id}"${active ? ' aria-current="page"' : ""}${locked && !active ? " disabled" : ""}><span class="tab-icon" aria-hidden="true">${icon}</span>${label}</button>`;
    }).join("")}
  </div>`).join("");
}

export function renderCreate() {
  if (save.run) return renderGame();
  if (lastDeathSummary) return renderDeath();
  // Un simple rafraîchissement (filtres d'héritage…) ne doit pas effacer les choix en cours.
  const isRefresh = !$("#create-screen").classList.contains("hidden");
  const selected = group => (isRefresh && $(`#create-form input[name="${group}"]:checked`)?.value) || "none";
  const [classId, jobId] = [selected("class"), selected("job")];
  showScreen("create");
  ensureSaveShape();
  refreshHeritageBonuses();
  $("#class-options").innerHTML = optionMarkup(CLASSES, save.legacy.unlockedClasses, "class", classId);
  $("#job-options").innerHTML = optionMarkup(JOBS, save.legacy.unlockedJobs, "job", jobId);
  const preview = $("#legacy-preview");
  preserveUiState(preview, () => {
    preview.innerHTML = legacyMarkup();
  });
}

export function renderDeath() {
  if (!lastDeathSummary) return renderCreate();
  showScreen("death");
  $("#death-screen").innerHTML = deathSummaryMarkup(lastDeathSummary);
}

export function renderGame() {
  if (!save.run) return renderCreate();
  showScreen("game");
  unlockChecks();
  ensureSaveShape();
  refreshHeritageBonuses();

  const inCombat = Boolean(combat);
  const tab = inCombat ? "combat" : activeTab;
  $("#new-life").disabled = inCombat;
  preserveUiState($("#game-screen"), () => {
    $("#status-bar").innerHTML = statusBarMarkup();
    $("#tabs").innerHTML = tabsMarkup(tab, inCombat);
    $("#tab-content").innerHTML = inCombat ? combatMarkupActive() : (TAB_VIEWS[tab] || actionsMarkup)();
    $("#event-log").innerHTML = eventLogMarkup();
  });
  $(".log-card").classList.toggle("hidden", tab === "summary");
}

registerRenderers({ game: renderGame, create: renderCreate, death: renderDeath });
