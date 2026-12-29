import { CLASSES, JOBS } from "./game-data.js";
import { save, combat, ensureSaveShape, lastDeathSummary } from "./state.js";
import { refreshHeritageBonuses } from "./formulas.js";
import { zoneById } from "./catalog.js";
import { unlockChecks } from "./gains.js";
import { registerRenderers } from "./render.js";
import { preserveUiState } from "./ui-dom.js";
import { optionMarkup } from "./ui-shared.js";
import { MENUS, repeatBarMarkup, statsBarMarkup, statusBarMarkup } from "./ui-status.js";
import { characterPanelMarkup, deathSummaryMarkup } from "./ui-summary.js";
import { FAMILY_NAMES, boardMarkup, listPanelMarkup } from "./ui-board.js";
import { crewMarkup, groupPanelMarkup } from "./ui-group.js";
import { bagPaneMarkup, equipmentPanelMarkup, marketPaneMarkup } from "./ui-inventory.js";
import { battleLogMarkup, combatMarkup } from "./ui-combat.js";
import { questPaneMarkup } from "./ui-quests.js";
import { coopPanelMarkup } from "./ui-coop.js";
import { duelMarkup } from "./ui-duel.js";
import { journalPanelMarkup, miniJournalMarkup } from "./ui-journal.js";
import { codexPanelMarkup } from "./ui-codex.js";
import { helpPanelMarkup } from "./ui-help.js";
import { legacyMarkup } from "./ui-legacy.js";
import { familyEntries } from "./ui-actions.js";
import { uiState } from "./ui-state.js";

export { legacyUiState, resetLegacyUiState } from "./ui-legacy.js";
export { resetUiState, uiState } from "./ui-state.js";

const gamePanelMarkup = () => `<div class="section">
    <p class="muted">La partie est enregistrée automatiquement dans ce navigateur.</p>
    <button type="button" class="secondary-button" data-export-save>Exporter</button>
    <button type="button" class="secondary-button" data-import-save>Importer</button>
    <button type="button" class="danger-button" data-end-life>Terminer sa vie</button>
  </div>`;

const PANELS = {
  bag: bagPaneMarkup,
  market: marketPaneMarkup,
  quests: questPaneMarkup,
  group: groupPanelMarkup,
  equipment: equipmentPanelMarkup,
  character: characterPanelMarkup,
  journal: journalPanelMarkup,
  codex: codexPanelMarkup,
  duo: coopPanelMarkup,
  legacy: legacyMarkup,
  help: helpPanelMarkup,
  game: gamePanelMarkup,
  list: listPanelMarkup
};
const PANEL_TITLES = { ...Object.fromEntries(MENUS), group: "Groupe complet", character: "Personnage", duo: "Duo 2J" };

const $ = selector => document.querySelector(selector);

function showScreen(name) {
  ["create", "game", "death"].forEach(screen => {
    $(`#${screen}-screen`).classList.toggle("hidden", screen !== name);
  });
  $("#topbar").classList.toggle("hidden", name === "game");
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

/** Colonne de droite : journal du combat, panneau ouvert, ou groupe et journal condensé. */
function sideMarkup() {
  if (combat) return `<section class="side-block grow">${battleLogMarkup()}</section>`;
  const panel = uiState.panel;
  if (PANELS[panel]) {
    const title = panel === "list" ? FAMILY_NAMES[uiState.list] : PANEL_TITLES[panel];
    return `<section class="side-block grow open" id="side-panel" aria-label="${title}">
      <header><h2>${title}</h2><button type="button" data-close-panel data-key="escape">Fermer <kbd>Échap</kbd></button></header>
      <div class="scroll" data-keep-scroll="panel-${panel}-${uiState.list}">${PANELS[panel]()}</div>
    </section>`;
  }
  return `<section class="side-block crew">${crewMarkup()}</section>
    <section class="side-block grow journal"><header><h2>Journal</h2><button type="button" data-panel="journal">Tout relire</button></header>
      <ul id="event-log" class="log scroll" data-keep-scroll="journal" tabindex="0">${miniJournalMarkup()}</ul></section>`;
}

function lastActionLabel() {
  const { kind, id } = uiState.last || {};
  if (kind === "action") return ["study", "train", "work", "rest"].flatMap(familyEntries).find(entry => entry.action === id)?.name;
  const zone = zoneById(id);
  if (!zone) return "";
  return kind === "explore" ? `explorer ${zone.name}` : `combat, ${zone.name}`;
}

/** Barre du bas : refaire la dernière action, puis le détail de la tuile survolée ou la raison d'un arrêt. */
function footMarkup() {
  const label = lastActionLabel();
  const times = uiState.last?.kind === "fight" || uiState.repeat === 1 ? "" : uiState.repeat === Infinity ? " (Max)" : ` ×${uiState.repeat}`;
  return `<button type="button" class="again" data-again data-key="space"${label ? "" : " disabled"}><kbd>Espace</kbd> ${label ? `Refaire : ${label}${times}` : "Refaire la dernière action"}</button>
    <p id="tip" class="tip${uiState.stop ? " halted" : ""}" role="status">${uiState.stop || "Survolez une tuile pour lire son effet."}</p>`;
}

export function renderGame() {
  if (!save.run) return renderCreate();
  showScreen("game");
  unlockChecks();
  ensureSaveShape();
  refreshHeritageBonuses();

  const inCombat = Boolean(combat);
  const screen = $("#game-screen");
  screen.classList.toggle("in-combat", inCombat);
  screen.classList.toggle("has-panel", !inCombat && Boolean(uiState.panel));
  preserveUiState(screen, () => {
    $("#status-bar").innerHTML = statusBarMarkup(inCombat);
    $("#stats-bar").innerHTML = statsBarMarkup();
    $("#repeat-bar").innerHTML = repeatBarMarkup();
    $("#tab-content").innerHTML = inCombat ? (combat.isDuel ? duelMarkup() : combatMarkup()) : boardMarkup();
    $("#side").innerHTML = sideMarkup();
    $("#foot").innerHTML = inCombat ? "" : footMarkup();
  });
}

registerRenderers({ game: renderGame, create: renderCreate, death: renderDeath });
