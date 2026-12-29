import { save, combat, ensureSaveShape, persist, setLastDeathSummary, togglePinnedAction } from "./src/state.js";
import { renderCreate, renderGame, legacyUiState, resetLegacyUiState, uiState } from "./src/ui.js";
import {
  abandonLife, acceptQuest, buy, buyAndEquip, buyCompanion, chooseClass, chooseJob, claimQuest, doAction, dropQuest, equip, equipAttackToSlot, exploreZone,
  removeAttackFromSlot, sell, setAttack, startLife, toggleCompanion, toggleElemental, unlockElemental, useItem
} from "./src/actions.js";
import { autoTurn, chooseAttack, selectTarget, setFullAuto, startCombat, requestDuoFight, duelAttack, duelUseItem, toggleAllyAuto, useCombatItem } from "./src/combat.js";
import { acceptGuestAnswer, createHostSession, disconnectCoop, joinHostSession } from "./src/coop.js";
import { notify, warn } from "./src/feedback.js";
import { repeatAction } from "./src/repeat.js";
import { downloadSave } from "./src/storage.js";
import { IMPORT_BLOCKED_MESSAGE, importSaveFile } from "./src/save-import.js";

const $ = selector => document.querySelector(selector);
const fieldValue = selector => $(selector)?.value || "";

/** Modifie l'affichage de la partie, sans toucher aux règles du jeu. */
function updateUi(changes) {
  Object.assign(uiState, changes);
  renderGame();
}

const togglePanel = id => updateUi({ panel: uiState.panel === id ? null : id });
const focusGoal = id => updateUi({ goal: uiState.goal === id ? null : id });

/** Joue une action le nombre de fois demandé et explique un arrêt anticipé dans la barre du bas. */
function play(kind, id, perform) {
  uiState.last = { kind, id };
  uiState.stop = "";
  const { done, reason, died } = repeatAction(perform, uiState.repeat);
  if (died) return;
  if (reason) {
    const wanted = uiState.repeat === Infinity ? "" : ` sur ${uiState.repeat}`;
    uiState.stop = `Arrêté après ${done} fois${wanted} : ${reason}.`;
  }
  renderGame();
}

const playAction = id => play("action", id, () => doAction(id));
const explore = id => play("explore", id, () => exploreZone(id));

function fight(id) {
  uiState.last = { kind: "fight", id };
  uiState.stop = "";
  startCombat(id);
}

function playAgain() {
  const { kind, id } = uiState.last || {};
  ({ action: playAction, explore, fight })[kind]?.(id);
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
  attack: id => (combat.isDuel ? duelAttack(id) : chooseAttack(id)),
  combatUse: id => (combat.isDuel ? duelUseItem(id) : useCombatItem(id)),
  selectTarget,
  toggleAllyAuto,
  autoTurn: () => autoTurn(),
  fullAuto: mode => setFullAuto(mode === "on")
};

const GAME_CLICKS = {
  panel: togglePanel,
  closePanel: () => updateUi({ panel: null, goal: null }),
  list: id => updateUi({ panel: "list", list: id }),
  slot: id => updateUi({ slot: id }),
  goal: focusGoal,
  repeat: value => updateUi({ repeat: Number(value) }),
  codexShelf: id => updateUi({ codexShelf: id, codexEntry: null }),
  codexEntry: id => updateUi({ codexEntry: id }),
  journalKind: kind => updateUi({ journalKind: kind }),
  pin: id => {
    togglePinnedAction(id);
    renderGame();
  },
  again: playAgain,
  cure: () => playAction("rest:cure"),
  endLife: () => abandonLife(),
  action: playAction,
  actionMax: id => doAction(id, { max: true }),
  buy,
  buyEquip: buyAndEquip,
  buyCompanion,
  unlockElemental,
  sell: (id, button) => sell(id, button.dataset.sellQty || 1),
  use: useItem,
  equip,
  exploreZone: explore,
  combatZone: fight,
  questAccept: acceptQuest,
  questClaim: claimQuest,
  questDrop: dropQuest,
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
  coopCombat: id => requestDuoFight("boss", id),
  coopDuel: () => requestDuoFight("duel")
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

/** Affiche dans la barre du bas le détail de la tuile survolée ou atteinte au clavier. */
function showTip({ target }) {
  const tile = target.closest?.("[data-tip]");
  const tip = $("#tip");
  if (!tile || !tip || uiState.stop) return;
  tip.textContent = tile.dataset.tip;
}

/** Touche normalisée, telle que les boutons la déclarent dans `data-key`. Les chiffres ignorent la disposition du clavier. */
function pressedKey(event) {
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1];
  if (digit) return event.shiftKey ? `shift+${digit}` : digit;
  return event.key === " " ? "space" : event.key.toLowerCase();
}

function handleKeydown(event) {
  if (event.ctrlKey || event.metaKey || event.altKey || event.repeat || $("#confirm-dialog").open) return;
  const { target } = event;
  const key = pressedKey(event);
  if (target.matches?.("input, select, textarea") && key !== "escape") return;
  // Espace et Entrée gardent leur rôle habituel sur le bouton qui a le focus.
  if (key === "space" && target.closest?.("button, summary, a")) return;
  if (!save.run) return;
  const button = document.querySelector(`#game-screen [data-key="${CSS.escape(key)}"]:not(:disabled)`);
  if (!button) return;
  event.preventDefault();
  button.click();
}

function handleInput({ target }) {
  if (target.matches?.("[data-journal-search]")) updateUi({ journalSearch: target.value });
}

async function handleChange({ target }) {
  if (target.matches?.("[data-journal-life]")) return updateUi({ journalLife: target.value });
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
    Object.assign(uiState, { panel: null, goal: null, stop: "", journalLife: "current" });
    startLife({ name: data.get("name"), classId: data.get("class"), jobId: data.get("job") });
    event.target.reset();
  });
  $("#death-screen").addEventListener("click", event => {
    if (!event.target.closest("#continue-next-life")) return;
    setLastDeathSummary(null);
    persist();
    renderCreate();
  });
  document.addEventListener("click", dispatchClick);
  document.addEventListener("change", handleChange);
  document.addEventListener("input", handleInput);
  document.addEventListener("keydown", handleKeydown);
  document.addEventListener("mouseover", showTip);
  document.addEventListener("focusin", showTip);
  setupAttackDragAndDrop($("#game-screen"));
}

ensureSaveShape();
setupEventListeners();
persist();
renderCreate();
