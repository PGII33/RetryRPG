import { save, combat, ensureSaveShape, persist, setActiveActionTab, setActiveTab, setLastDeathSummary } from "./src/state.js";
import { renderCreate, renderGame, legacyUiState, resetLegacyUiState } from "./src/ui.js";
import {
  abandonLife, buy, buyCompanion, chooseClass, chooseJob, doAction, equip, equipAttackToSlot, exploreZone,
  removeAttackFromSlot, sell, setAttack, startLife, toggleCompanion, toggleElemental, unlockElemental, useItem
} from "./src/actions.js";
import { autoTurn, chooseAttack, selectTarget, startCombat, startCoopCombat, toggleAllyAuto } from "./src/combat.js";
import { acceptGuestAnswer, createHostSession, disconnectCoop, joinHostSession } from "./src/coop.js";
import { notify, warn } from "./src/feedback.js";
import { downloadSave } from "./src/storage.js";
import { IMPORT_BLOCKED_MESSAGE, importSaveFile } from "./src/save-import.js";

const $ = selector => document.querySelector(selector);
const fieldValue = selector => $(selector)?.value || "";

function openTab(id) {
  setActiveTab(id);
  renderGame();
}

function openActionTab(id) {
  setActiveActionTab(id);
  openTab("actions");
}

function copyCoopCode() {
  const code = fieldValue("#coop-local-code");
  if (!code) return;
  navigator.clipboard?.writeText(code)
    .then(() => notify("Code Coop copié.", "success"))
    .catch(() => warn("Copie impossible : sélectionnez le code et copiez-le manuellement."));
}

/** Chaque clé correspond à un attribut `data-*` (en camelCase) porté par un bouton. */
const COMBAT_CLICKS = {
  attack: id => chooseAttack(id),
  selectTarget,
  toggleAllyAuto,
  autoTurn: () => autoTurn()
};

const GAME_CLICKS = {
  tab: openTab,
  actionTab: openActionTab,
  action: id => doAction(id),
  actionMax: id => doAction(id, { max: true }),
  buy,
  buyCompanion,
  unlockElemental,
  sell: (id, button) => sell(id, button.dataset.sellQty || 1),
  use: useItem,
  equip,
  exploreZone,
  combatZone: startCombat,
  toggleCompanion,
  toggleElemental,
  toggleAllyAuto,
  setAttack,
  removeAttackSlot: slot => removeAttackFromSlot(Number(slot)),
  selectClass: id => chooseClass(id),
  selectJob: chooseJob,
  coopCreate: () => createHostSession(),
  coopCopy: copyCoopCode,
  coopAccept: () => acceptGuestAnswer(fieldValue("#coop-answer-input")).catch(err => warn(err?.message || "Code réponse invalide.")),
  coopJoin: () => joinHostSession(fieldValue("#coop-offer-input")).catch(err => warn(err?.message || "Code d'offre invalide.")),
  coopDisconnect: () => disconnectCoop(),
  coopCombat: startCoopCombat
};

const LEGACY_CLICKS = {
  legacyToggleDir() {
    legacyUiState.sortDir = legacyUiState.sortDir === "desc" ? "asc" : "desc";
    renderCreate();
  },
  legacyReset() {
    resetLegacyUiState();
    renderCreate();
  }
};

const SAVE_CLICKS = {
  exportSave() {
    downloadSave(save);
    notify("Sauvegarde exportée.", "success");
  },
  importSave() {
    if (combat) return warn(IMPORT_BLOCKED_MESSAGE);
    $("[data-import-save-input]").click();
  }
};

function dispatchClick(event) {
  const button = event.target.closest?.("button");
  if (!button) return;
  const handlers = { ...SAVE_CLICKS, ...LEGACY_CLICKS, ...(combat ? COMBAT_CLICKS : GAME_CLICKS) };
  const key = Object.keys(button.dataset).find(name => Object.hasOwn(handlers, name));
  if (key) handlers[key](button.dataset[key], button);
}

function updateLegacyFilter(input) {
  const key = input.dataset.legacyFilter;
  legacyUiState[key] = input.type === "checkbox" ? input.checked : input.value;
  if (legacyUiState.rank === "all") legacyUiState.invertRank = false;
  renderCreate();
}

async function handleChange({ target }) {
  if (target.dataset?.legacyFilter) return updateLegacyFilter(target);
  if (target.matches?.("[data-import-save-input]")) {
    const [file] = target.files;
    await importSaveFile(file);
    target.value = "";
  }
}

function setupAttackDragAndDrop(gameScreen) {
  gameScreen.addEventListener("dragstart", e => {
    const attack = e.target.closest("[data-drag-attack]");
    if (!attack) return;
    e.dataTransfer.effectAllowed = "move";
    e.dataTransfer.setData("text/plain", attack.dataset.dragAttack);
  });
  gameScreen.addEventListener("dragover", e => {
    if (e.target.closest("[data-attack-slot]")) e.preventDefault();
  });
  gameScreen.addEventListener("drop", e => {
    const slot = e.target.closest("[data-attack-slot]");
    if (!slot) return;
    e.preventDefault();
    equipAttackToSlot(e.dataTransfer.getData("text/plain"), Number(slot.dataset.attackSlot));
  });
}

function setupEventListeners() {
  $("#create-form").addEventListener("submit", event => {
    event.preventDefault();
    const data = new FormData(event.target);
    startLife({ name: data.get("name"), classId: data.get("class"), jobId: data.get("job") });
    event.target.reset();
  });
  $("#new-life").addEventListener("click", abandonLife);
  $("#death-screen").addEventListener("click", event => {
    if (!event.target.closest("#continue-next-life")) return;
    setLastDeathSummary(null);
    persist();
    renderCreate();
  });
  document.addEventListener("click", dispatchClick);
  document.addEventListener("change", handleChange);
  setupAttackDragAndDrop($("#game-screen"));
}

ensureSaveShape();
setupEventListeners();
persist();
renderCreate();
